/**
 * 熔断器（Circuit Breaker）
 * 接口连续失败达到阈值后自动熔断，防止雪崩
 */

/**
 * 熔断器状态
 */
export enum CircuitState {
  CLOSED = 'CLOSED', // 正常状态
  OPEN = 'OPEN', // 熔断状态
  HALF_OPEN = 'HALF_OPEN', // 半开状态（尝试恢复）
}

/**
 * 熔断器配置
 */
interface CircuitBreakerConfig {
  /** 失败阈值 */
  failureThreshold: number;
  /** 成功阈值（半开状态下） */
  successThreshold: number;
  /** 熔断持续时间（毫秒） */
  resetTimeout: number;
  /** 判断错误是否计入失败，默认全部计入 */
  isFailure?: (error: unknown) => boolean;
}

/**
 * 熔断器打开时抛出的错误
 * 调用方可以据此区分"熔断快速失败"和"请求本身失败"
 */
export class CircuitOpenError extends Error {
  constructor() {
    super('Circuit breaker is OPEN');
    this.name = 'CircuitOpenError';
    Object.setPrototypeOf(this, CircuitOpenError.prototype);
  }
}

/**
 * 默认配置
 */
const DEFAULT_CONFIG: CircuitBreakerConfig = {
  failureThreshold: 5,
  successThreshold: 2,
  resetTimeout: 60000,
};

/**
 * 熔断器类
 */
class CircuitBreaker {
  private state: CircuitState;
  private failureCount: number;
  private successCount: number;
  private nextAttemptTime: number;
  private probeInFlight: boolean;
  private generation = 0;
  private config: CircuitBreakerConfig;

  constructor(config?: Partial<CircuitBreakerConfig>) {
    this.state = CircuitState.CLOSED;
    this.failureCount = 0;
    this.successCount = 0;
    this.nextAttemptTime = 0;
    this.probeInFlight = false;
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * 执行请求
   */
  public async execute<T>(fn: () => Promise<T>): Promise<T> {
    if (this.state === CircuitState.OPEN) {
      if (Date.now() < this.nextAttemptTime) {
        throw new CircuitOpenError();
      }
      // 熔断时间已过，进入半开状态
      this.state = CircuitState.HALF_OPEN;
      this.successCount = 0;
    }

    // 半开状态只放行一个探测请求，其余请求继续快速失败
    if (this.state === CircuitState.HALF_OPEN) {
      if (this.probeInFlight) {
        throw new CircuitOpenError();
      }
      this.probeInFlight = true;
    }

    // 熔断前已经发出的请求仍返回给调用方，但不影响下一轮探测。
    const generation = this.generation;
    try {
      const result = await fn();
      if (generation === this.generation) this.onSuccess();
      return result;
    } catch (error) {
      if (generation === this.generation && (this.config.isFailure?.(error) ?? true)) {
        this.onFailure();
      }
      throw error;
    } finally {
      if (generation === this.generation) this.probeInFlight = false;
    }
  }

  /**
   * 请求成功
   */
  private onSuccess(): void {
    this.failureCount = 0;

    if (this.state === CircuitState.HALF_OPEN) {
      this.successCount++;
      if (this.successCount >= this.config.successThreshold) {
        this.state = CircuitState.CLOSED;
        this.successCount = 0;
      }
    }
  }

  /**
   * 请求失败
   */
  private onFailure(): void {
    this.successCount = 0;

    // 半开状态下探测失败，立即重新熔断
    if (this.state === CircuitState.HALF_OPEN) {
      this.open();
      return;
    }

    this.failureCount++;
    if (this.failureCount >= this.config.failureThreshold) {
      this.open();
    }
  }

  /**
   * 进入熔断状态
   */
  private open(): void {
    this.generation++;
    this.probeInFlight = false;
    this.state = CircuitState.OPEN;
    this.nextAttemptTime = Date.now() + this.config.resetTimeout;
  }

  /**
   * 获取当前状态
   */
  public getState(): CircuitState {
    return this.state;
  }

  /**
   * 获取统计信息
   */
  public getStats(): {
    state: CircuitState;
    failureCount: number;
    successCount: number;
  } {
    return {
      state: this.state,
      failureCount: this.failureCount,
      successCount: this.successCount,
    };
  }

  /**
   * 重置熔断器
   */
  public reset(): void {
    this.generation++;
    this.state = CircuitState.CLOSED;
    this.failureCount = 0;
    this.successCount = 0;
    this.nextAttemptTime = 0;
    this.probeInFlight = false;
  }
}

/**
 * 熔断器管理器
 */
class CircuitBreakerManager {
  private static instance: CircuitBreakerManager | undefined;
  private breakers: Map<string, CircuitBreaker>;
  private readonly maxBreakers = 100;

  private constructor() {
    this.breakers = new Map();
  }

  public static getInstance(): CircuitBreakerManager {
    CircuitBreakerManager.instance ??= new CircuitBreakerManager();
    return CircuitBreakerManager.instance;
  }

  /**
   * LRU 淘汰：删除最早未使用的熔断器
   */
  private evictOldest(): void {
    // Map 迭代顺序为插入顺序，第一个即为最早的
    const firstKey = this.breakers.keys().next().value;
    if (firstKey !== undefined) {
      this.breakers.delete(firstKey);
    }
  }

  /**
   * 获取或创建熔断器
   * 达到容量上限时淘汰最早的熔断器
   */
  public getBreaker(key: string, config?: Partial<CircuitBreakerConfig>): CircuitBreaker {
    // 已存在时移到末尾（LRU 更新）
    if (this.breakers.has(key)) {
      const breaker = this.breakers.get(key);
      if (breaker) {
        this.breakers.delete(key);
        this.breakers.set(key, breaker);
        return breaker;
      }
    }

    // 容量检查
    if (this.breakers.size >= this.maxBreakers) {
      this.evictOldest();
    }

    const breaker = new CircuitBreaker(config);
    this.breakers.set(key, breaker);
    return breaker;
  }

  /**
   * 移除熔断器
   */
  public removeBreaker(key: string): void {
    this.breakers.delete(key);
  }

  /**
   * 清空所有熔断器
   */
  public clear(): void {
    this.breakers.clear();
  }

  /**
   * 重置单例（仅用于测试）
   */
  public static resetInstance(): void {
    if (CircuitBreakerManager.instance) {
      CircuitBreakerManager.instance.clear();
    }
    CircuitBreakerManager.instance = undefined;
  }
}

/**
 * 导出单例实例
 */
export const circuitBreakerManager = CircuitBreakerManager.getInstance();
