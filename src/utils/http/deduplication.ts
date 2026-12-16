/**
 * 请求去重工具
 * 防止短时间内发送重复请求
 */

/**
 * 生成请求键
 */
export function generateRequestKey(url: string, method: string, data?: unknown): string {
  let dataKey = '';

  if (data) {
    try {
      dataKey = JSON.stringify(data);
    } catch (_error) {
      // 循环引用或无法序列化时使用对象类型作为降级
      dataKey = `[${typeof data}]`;
    }
  }

  return `${method.toUpperCase()}:${url}:${dataKey}`;
}

/**
 * 请求去重管理器
 */
class DeduplicationManager {
  private static instance: DeduplicationManager | undefined;
  private pendingRequests: Map<string, AbortController>;

  private constructor() {
    this.pendingRequests = new Map();
  }

  public static getInstance(): DeduplicationManager {
    DeduplicationManager.instance ??= new DeduplicationManager();
    return DeduplicationManager.instance;
  }

  /**
   * 检查并取消重复请求
   * @returns 新的 AbortController
   */
  public checkAndCancel(key: string): AbortController {
    // 如果存在相同的请求，取消它
    const existing = this.pendingRequests.get(key);
    if (existing) {
      existing.abort();
    }

    // 创建新的控制器
    const controller = new AbortController();
    this.pendingRequests.set(key, controller);

    return controller;
  }

  /**
   * 完成请求，移除记录
   *
   * 只有当前登记的 controller 与传入的一致时才移除：
   * 被新请求取消的旧请求会晚于新请求进入清理，
   * 若只按 key 删除，会把新请求的记录误删，导致后续相同请求不再去重
   */
  public finish(key: string, controller: AbortController): void {
    if (this.pendingRequests.get(key) === controller) {
      this.pendingRequests.delete(key);
    }
  }

  /**
   * 清空所有请求
   */
  public clear(): void {
    this.pendingRequests.forEach((controller) => controller.abort());
    this.pendingRequests.clear();
  }

  /**
   * 获取待处理请求数量
   */
  public getPendingCount(): number {
    return this.pendingRequests.size;
  }

  /**
   * 重置单例（仅用于测试）
   */
  public static resetInstance(): void {
    if (DeduplicationManager.instance) {
      DeduplicationManager.instance.clear();
    }
    DeduplicationManager.instance = undefined;
  }
}

/**
 * 导出单例实例
 */
export const deduplicationManager = DeduplicationManager.getInstance();
