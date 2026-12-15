/**
 * 日志工具
 * 使用 pino 实现高性能结构化日志
 */

import pino from 'pino';

import type { RequestMonitor } from '@/models/http';

/**
 * 判断是否为开发环境
 */
export function isDevelopment(): boolean {
  return process.env.NODE_ENV === 'development';
}

/**
 * 判断是否为浏览器环境
 */
function isBrowser(): boolean {
  return typeof window !== 'undefined';
}

/**
 * 创建 pino logger 实例
 */
const createLogger = () => {
  const baseOptions: pino.LoggerOptions = {
    level: isDevelopment() ? 'debug' : 'info',
  };

  if (isBrowser()) {
    return pino({
      ...baseOptions,
      browser: {
        asObject: true,
        serialize: true,
      },
    });
  }

  if (isDevelopment()) {
    return pino({
      ...baseOptions,
      transport: {
        target: 'pino-pretty',
        options: {
          colorize: true,
          translateTime: 'SYS:standard',
          ignore: 'pid,hostname',
        },
      },
    });
  }

  return pino(baseOptions);
};

const logger = createLogger();

/**
 * 记录请求日志
 */
export function logRequest(monitor: RequestMonitor, headers?: Record<string, string>): void {
  if (!isDevelopment()) {
    return;
  }

  logger.info(
    {
      requestId: monitor.requestId,
      method: monitor.method,
      url: monitor.url,
      startTime: new Date(monitor.startTime).toISOString(),
      headers,
    },
    `[Request] ${monitor.method} ${monitor.url}`,
  );
}

/**
 * 记录响应日志
 */
export function logResponse(monitor: RequestMonitor, status: number, data?: unknown): void {
  if (!isDevelopment()) {
    return;
  }

  const duration = monitor.duration ?? 0;
  const isSuccess = status >= 200 && status < 300;

  const logFn = isSuccess ? logger.info : logger.error;

  logFn(
    {
      requestId: monitor.requestId,
      method: monitor.method,
      url: monitor.url,
      status,
      duration,
      success: isSuccess,
      data: isDevelopment() ? data : undefined,
    },
    `[Response] ${monitor.method} ${monitor.url} ${status} (${duration}ms)`,
  );
}

/**
 * 记录错误日志
 */
export function logError(monitor: RequestMonitor, error: Error): void {
  if (!isDevelopment()) {
    return;
  }

  const duration = monitor.duration ?? Date.now() - monitor.startTime;

  logger.error(
    {
      requestId: monitor.requestId,
      method: monitor.method,
      url: monitor.url,
      duration,
      error: {
        name: error.name,
        message: error.message,
        stack: error.stack,
      },
    },
    `[Error] ${monitor.method} ${monitor.url} (${duration}ms)`,
  );
}

/**
 * 记录警告日志
 */
export function logWarning(message: string, data?: unknown): void {
  if (!isDevelopment()) {
    return;
  }

  logger.warn({ data }, `[Warning] ${message}`);
}

/**
 * 记录信息日志
 */
export function logInfo(message: string, data?: unknown): void {
  if (!isDevelopment()) {
    return;
  }

  logger.info({ data }, `[Info] ${message}`);
}

/**
 * 导出 logger 实例供高级用户使用
 */
export { logger };
