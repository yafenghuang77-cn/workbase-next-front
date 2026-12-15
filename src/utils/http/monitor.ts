/**
 * 请求监控工具
 * 负责请求追踪、耗时统计和唯一 ID 生成
 */

import { nanoid } from 'nanoid';

import type { RequestMonitor } from '@/models/http';

/**
 * 生成请求唯一 ID
 * 使用 nanoid 生成更短、URL 安全的唯一 ID
 */
export function generateRequestId(): string {
  return nanoid();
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
