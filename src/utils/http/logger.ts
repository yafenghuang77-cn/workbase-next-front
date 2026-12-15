/**
 * 日志工具
 * 开发环境输出请求/响应日志，生产环境关闭
 */

import type { RequestMonitor } from '@/models/http';

/**
 * 判断是否为开发环境
 */
export function isDevelopment(): boolean {
  return process.env.NODE_ENV === 'development';
}

/**
 * 日志颜色
 */
const LogColors = {
  request: '#1890ff',
  success: '#52c41a',
  error: '#ff4d4f',
  warning: '#faad14',
  info: '#13c2c2',
} as const;

/**
 * 格式化日志样式
 */
function getLogStyle(color: string): string {
  return `color: ${color}; font-weight: bold;`;
}

/**
 * 记录请求日志
 */
export function logRequest(monitor: RequestMonitor, headers?: Record<string, string>): void {
  if (!isDevelopment()) {
    return;
  }

  console.group(`%c[Request] ${monitor.method} ${monitor.url}`, getLogStyle(LogColors.request));
  console.log('Request ID:', monitor.requestId);
  console.log('Start Time:', new Date(monitor.startTime).toISOString());
  if (headers) {
    console.log('Headers:', headers);
  }
  console.groupEnd();
}

/**
 * 记录响应日志
 */
export function logResponse(monitor: RequestMonitor, status: number, data?: unknown): void {
  if (!isDevelopment()) {
    return;
  }

  const isSuccess = status >= 200 && status < 300;
  const color = isSuccess ? LogColors.success : LogColors.error;
  const duration = monitor.duration ?? 0;

  console.group(
    `%c[Response] ${monitor.method} ${monitor.url} ${status} (${duration}ms)`,
    getLogStyle(color),
  );
  console.log('Request ID:', monitor.requestId);
  console.log('Duration:', `${duration}ms`);
  console.log('Status:', status);
  if (data !== undefined) {
    console.log('Data:', data);
  }
  console.groupEnd();
}

/**
 * 记录错误日志
 */
export function logError(monitor: RequestMonitor, error: Error): void {
  if (!isDevelopment()) {
    return;
  }

  const duration = monitor.duration ?? Date.now() - monitor.startTime;

  console.group(
    `%c[Error] ${monitor.method} ${monitor.url} (${duration}ms)`,
    getLogStyle(LogColors.error),
  );
  console.log('Request ID:', monitor.requestId);
  console.log('Duration:', `${duration}ms`);
  console.error('Error:', error);
  console.groupEnd();
}

/**
 * 记录警告日志
 */
export function logWarning(message: string, data?: unknown): void {
  if (!isDevelopment()) {
    return;
  }

  console.warn(`%c[Warning] ${message}`, getLogStyle(LogColors.warning), data);
}

/**
 * 记录信息日志
 */
export function logInfo(message: string, data?: unknown): void {
  if (!isDevelopment()) {
    return;
  }

  console.info(`%c[Info] ${message}`, getLogStyle(LogColors.info), data);
}
