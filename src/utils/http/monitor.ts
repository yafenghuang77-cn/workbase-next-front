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
 *
 * 原地更新 monitor 对象：调用方持有同一个引用，
 * 这样后续日志才能读到真实的 duration。
 * 已完成的 monitor 不会被重复覆盖，避免错误路径把真实状态改写为失败。
 */
export function finishRequestMonitor(
  monitor: RequestMonitor,
  status?: number,
  success?: boolean,
): RequestMonitor {
  if (monitor.endTime !== undefined) {
    return monitor;
  }

  const endTime = Date.now();
  monitor.endTime = endTime;
  monitor.duration = endTime - monitor.startTime;

  if (status !== undefined) {
    monitor.status = status;
  }
  if (success !== undefined) {
    monitor.success = success;
  }

  return monitor;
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
