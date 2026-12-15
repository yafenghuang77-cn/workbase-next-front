/**
 * 请求队列与限流
 * 控制并发请求数量，超出限制的请求进入队列
 */

/**
 * 队列任务
 */
interface QueueTask<T> {
  execute: () => Promise<T>;
  resolve: (value: T) => void;
  reject: (error: unknown) => void;
  priority: number;
}

/**
 * 请求队列管理器
 */
class RequestQueue {
  private static instance: RequestQueue;
  private queue: Array<QueueTask<unknown>>;
  private running: number;
  private maxConcurrent: number;

  private constructor(maxConcurrent: number = 6) {
    this.queue = [];
    this.running = 0;
    this.maxConcurrent = maxConcurrent;
  }

  public static getInstance(maxConcurrent?: number): RequestQueue {
    if (!RequestQueue.instance) {
      RequestQueue.instance = new RequestQueue(maxConcurrent);
    }
    return RequestQueue.instance;
  }

  /**
   * 设置最大并发数
   */
  public setMaxConcurrent(max: number): void {
    this.maxConcurrent = max;
    this.processQueue().catch((error) => {
      console.error('Failed to process queue:', error);
    });
  }

  /**
   * 添加任务到队列并返回 Promise
   */
  public enqueue<T>(task: () => Promise<T>, priority: number = 0): Promise<T> {
    const queueTask = new Promise<T>((resolve, reject) => {
      this.queue.push({
        execute: task as () => Promise<unknown>,
        resolve: resolve as (value: unknown) => void,
        reject,
        priority,
      });

      // 按优先级排序（优先级高的在前）
      this.queue.sort((a, b) => b.priority - a.priority);
    });

    // 立即触发处理（同步）
    this.scheduleProcess();

    return queueTask;
  }

  /**
   * 安排队列处理
   */
  private scheduleProcess(): void {
    // 使用 queueMicrotask 安排处理
    queueMicrotask(() => {
      this.processQueue().catch((error) => {
        console.error('Queue processing error:', error);
      });
    });
  }

  /**
   * 处理队列
   */
  private async processQueue(): Promise<void> {
    while (this.running < this.maxConcurrent && this.queue.length > 0) {
      const task = this.queue.shift();
      if (!task) {
        break;
      }

      this.running++;

      task
        .execute()
        .then((result) => {
          task.resolve(result);
        })
        .catch((error) => {
          task.reject(error);
        })
        .finally(() => {
          this.running--;
          this.processQueue().catch(() => {
            // Ignore errors in queue processing
          });
        });
    }
  }

  /**
   * 获取队列状态
   */
  public getStatus(): {
    running: number;
    queued: number;
    maxConcurrent: number;
  } {
    return {
      running: this.running,
      queued: this.queue.length,
      maxConcurrent: this.maxConcurrent,
    };
  }

  /**
   * 清空队列
   */
  public clear(): void {
    this.queue.forEach((task) => {
      task.reject(new Error('Queue cleared'));
    });
    this.queue = [];
  }

  /**
   * 重置单例（仅用于测试）
   */
  public static resetInstance(): void {
    if (RequestQueue.instance) {
      RequestQueue.instance.clear();
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any, @typescript-eslint/no-unsafe-assignment
    RequestQueue.instance = null as any;
  }
}

/**
 * 导出单例实例
 */
export const requestQueue = RequestQueue.getInstance();
