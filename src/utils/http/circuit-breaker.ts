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
  /** 超时时间（毫秒） */
  timeout: number;
  /** 熔断持续时间（毫秒） */
  resetTimeout: number;
}

/**
 * 默认配置
 */
const DEFAULT_CONFIG: CircuitBreakerConfig = {
  failureThreshold: 5,
  successThreshold: 2,
  timeout: 30000,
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
  private config: CircuitBreakerConfig;

  constructor(config?: Partial<CircuitBreakerConfig>) {
    this.state = CircuitState.CLOSED;
    this.failureCount = 0;
    this.successCount = 0;
    this.nextAttemptTime = 0;
    this.config = { ...DEFAULT_CONFIG, ...config };
  }

  /**
   * 执行请求
   */
  public async execute<T>(fn: () => Promise<T>): Promise<T> {
    if (this.state === CircuitState.OPEN) {
      if (Date.now() < this.nextAttemptTime) {
        throw new Error('Circuit breaker is OPEN');
      }
      // 尝试恢复
      this.state = CircuitState.HALF_OPEN;
      this.successCount = 0;
    }

    try {
      const result = await fn();
      this.onSuccess();
      return result;
    } catch (error) {
      this.onFailure();
      throw error;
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
    this.failureCount++;
    this.successCount = 0;

    if (this.failureCount >= this.config.failureThreshold) {
      this.state = CircuitState.OPEN;
      this.nextAttemptTime = Date.now() + this.config.resetTimeout;
    }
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
    this.state = CircuitState.CLOSED;
    this.failureCount = 0;
    this.successCount = 0;
    this.nextAttemptTime = 0;
  }
}

/**
 * 熔断器管理器
 */
class CircuitBreakerManager {
  private static instance: CircuitBreakerManager;
  private breakers: Map<string, CircuitBreaker>;

  private constructor() {
    this.breakers = new Map();
  }

  public static getInstance(): CircuitBreakerManager {
    if (!CircuitBreakerManager.instance) {
      CircuitBreakerManager.instance = new CircuitBreakerManager();
    }
    return CircuitBreakerManager.instance;
  }

  /**
   * 获取或创建熔断器
   */
  public getBreaker(key: string, config?: Partial<CircuitBreakerConfig>): CircuitBreaker {
    if (!this.breakers.has(key)) {
      this.breakers.set(key, new CircuitBreaker(config));
    }
    const breaker = this.breakers.get(key);
    if (!breaker) {
      throw new Error(`Failed to create circuit breaker for ${key}`);
    }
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
    // eslint-disable-next-line @typescript-eslint/no-explicit-any, @typescript-eslint/no-unsafe-assignment
    CircuitBreakerManager.instance = null as any;
  }
}

/**
 * 导出单例实例
 */
export const circuitBreakerManager = CircuitBreakerManager.getInstance();
