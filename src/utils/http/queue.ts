/**
 * 请求队列与限流
 * 控制并发请求数量，超出限制的请求进入队列
 */

/**
 * 队列任务
 */
interface QueueTask {
  execute: () => Promise<unknown>;
  resolve: (value: unknown) => void;
  reject: (error: unknown) => void;
  priority: number;
  detach?: () => void;
}

/**
 * 队列被清空时，等待中的任务以该错误拒绝
 * 调用方可以据此区分"被清空"和"请求本身失败"
 */
export class QueueClearedError extends Error {
  constructor() {
    super('Queue cleared');
    this.name = 'QueueClearedError';
    Object.setPrototypeOf(this, QueueClearedError.prototype);
  }
}

/**
 * 请求队列管理器
 */
class RequestQueue {
  private static instance: RequestQueue | undefined;
  private queue: QueueTask[];
  private running: number;
  private maxConcurrent: number;

  constructor(maxConcurrent: number = 6) {
    this.queue = [];
    this.running = 0;
    this.maxConcurrent = maxConcurrent;
  }

  public static getInstance(maxConcurrent?: number): RequestQueue {
    RequestQueue.instance ??= new RequestQueue(maxConcurrent);
    return RequestQueue.instance;
  }

  /**
   * 设置最大并发数
   */
  public setMaxConcurrent(max: number): void {
    if (!Number.isSafeInteger(max) || max < 1) throw new RangeError('并发额度必须为正整数');
    this.maxConcurrent = max;
    this.processQueue();
  }

  /**
   * 添加任务到队列并返回 Promise
   * 有空闲并发额度时同步派发，调用返回时任务已经开始执行
   * 等待中的任务被 signal 取消时立即拒绝、移出队列、不发请求
   */
  public enqueue<T>(
    task: () => Promise<T>,
    priority: number = 0,
    signal?: AbortSignal,
  ): Promise<T> {
    return new Promise<T>((resolve, reject) => {
      // 入队前已取消的请求直接拒绝
      if (signal?.aborted) {
        reject(signal.reason ?? new DOMException('The operation was aborted', 'AbortError'));
        return;
      }

      const queueTask: QueueTask = {
        execute: task,
        resolve: resolve as (value: unknown) => void,
        reject,
        priority,
      };

      // 监听取消信号
      if (signal) {
        const onAbort = () => {
          const index = this.queue.indexOf(queueTask);
          if (index !== -1) {
            queueTask.detach?.();
            this.queue.splice(index, 1);
            reject(signal.reason ?? new DOMException('The operation was aborted', 'AbortError'));
          }
        };
        signal.addEventListener('abort', onAbort);
        queueTask.detach = () => signal.removeEventListener('abort', onAbort);
      }

      // 二分查找插入位置：优先级高的在前，同优先级保持先后顺序
      let left = 0;
      let right = this.queue.length;
      while (left < right) {
        const mid = (left + right) >>> 1;
        const midTask = this.queue[mid];
        if (midTask && midTask.priority >= priority) {
          left = mid + 1;
        } else {
          right = mid;
        }
      }
      this.queue.splice(left, 0, queueTask);

      this.processQueue();
    });
  }

  /**
   * 处理队列
   * 同步启动任务直到并发额度用完；任务完成后在回调中继续处理
   */
  private processQueue(): void {
    while (this.running < this.maxConcurrent && this.queue.length > 0) {
      const task = this.queue.shift();
      if (!task) {
        break;
      }

      task.detach?.();
      this.running++;

      let execution: Promise<unknown>;
      try {
        execution = task.execute();
      } catch (error) {
        // 任务同步抛错时也要归还并发额度
        this.running--;
        task.reject(error);
        continue;
      }

      const finish = () => {
        this.running--;
        this.processQueue();
      };

      execution.then(
        (result) => {
          task.resolve(result);
          finish();
        },
        (error: unknown) => {
          task.reject(error);
          finish();
        },
      );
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
   * 等待中的任务以错误拒绝，已在执行的任务不受影响
   */
  public clear(): void {
    const pending = this.queue;
    this.queue = [];
    pending.forEach((task) => {
      task.detach?.();
      task.reject(new QueueClearedError());
    });
  }

  /**
   * 重置单例（仅用于测试）
   */
  public static resetInstance(): void {
    RequestQueue.instance?.clear();
    RequestQueue.instance = undefined;
  }
}

/**
 * 导出单例实例
 */
export const requestQueue = RequestQueue.getInstance();

// 服务端按上游源独立限流，空闲时释放，不为历史地址长期保留队列。
const upstreamQueues = new Map<string, RequestQueue>();
export async function enqueueRequest<T>(
  url: string,
  run: () => Promise<T>,
  priority: number,
  signal: AbortSignal,
) {
  if (typeof window !== 'undefined') return requestQueue.enqueue(run, priority, signal);
  const origin = new URL(url).origin;
  let queue = upstreamQueues.get(origin);
  if (!queue) {
    queue = new RequestQueue(requestQueue.getStatus().maxConcurrent);
    upstreamQueues.set(origin, queue);
  }
  try {
    return await queue.enqueue(run, priority, signal);
  } finally {
    const { running, queued } = queue.getStatus();
    if (!running && !queued && upstreamQueues.get(origin) === queue) upstreamQueues.delete(origin);
  }
}
