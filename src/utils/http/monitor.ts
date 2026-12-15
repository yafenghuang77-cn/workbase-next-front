/**
 * 请求监控工具
 * 负责请求追踪、耗时统计和唯一 ID 生成
 */

import type { RequestMonitor } from '@/models/http';

/**
 * 生成请求唯一 ID
 */
export function generateRequestId(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }
  // 降级方案：时间戳 + 随机数
  return `${Date.now()}-${Math.random().toString(36).substring(2, 9)}`;
}

/**
 * 创建请求监控数据
 */
export function createRequestMonitor(url: string, method: string): RequestMonitor {
  return {
    requestId: generateRequestId(),
    url,
    method: method.toUpperCase(),
    startTime: Date.now(),
  };
}

/**
 * 完成请求监控
 */
export function finishRequestMonitor(
  monitor: RequestMonitor,
  status?: number,
  success?: boolean,
): RequestMonitor {
  const endTime = Date.now();
  const result: RequestMonitor = {
    ...monitor,
    endTime,
    duration: endTime - monitor.startTime,
  };

  if (status !== undefined) {
    result.status = status;
  }
  if (success !== undefined) {
    result.success = success;
  }

  return result;
}

/**
 * 获取请求耗时（毫秒）
 */
export function getRequestDuration(monitor: RequestMonitor): number | undefined {
  if (monitor.endTime === undefined) {
    return undefined;
  }
  return monitor.endTime - monitor.startTime;
}
