/**
 * 日志工具
 * 使用 pino 实现高性能结构化日志
 */

import pino from 'pino';

import type { RequestMonitor } from '@/models/http';

import { maskHeaders, maskSensitiveData } from './security';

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
 * 请求头和请求体先脱敏再输出，避免 Token、Cookie、密码写入日志
 */
export function logRequest(
  monitor: RequestMonitor,
  headers?: Record<string, string>,
  data?: unknown,
): void {
  if (!isDevelopment()) {
    return;
  }

  logger.info(
    {
      requestId: monitor.requestId,
      method: monitor.method,
      url: monitor.url,
      startTime: new Date(monitor.startTime).toISOString(),
      headers: headers ? maskHeaders(headers) : undefined,
      body: data === undefined ? undefined : maskSensitiveData(data),
    },
    `[Request] ${monitor.method} ${monitor.url}`,
  );
}

/**
 * 记录响应日志
 * 不记录响应体：响应数据可能包含个人信息，按字段名脱敏无法覆盖
 */
export function logResponse(monitor: RequestMonitor, status: number): void {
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
    },
    `[Response] ${monitor.method} ${monitor.url} ${status} (${duration}ms)`,
  );
}

/**
 * 记录错误日志
 * 生产环境记录错误以便排查问题，但只记录错误名称和消息，不记录完整堆栈
 */
export function logError(monitor: RequestMonitor, error: Error): void {
  const duration = monitor.duration ?? Date.now() - monitor.startTime;

  const logData = {
    requestId: monitor.requestId,
    method: monitor.method,
    url: monitor.url,
    duration,
    error: {
      name: error.name,
      message: error.message,
      // 生产环境记录堆栈前3行以便定位，开发环境记录完整堆栈
      stack: isDevelopment() ? error.stack : error.stack?.split('\n').slice(0, 3).join('\n'),
    },
  };

  logger.error(logData, `[Error] ${monitor.method} ${monitor.url} (${duration}ms)`);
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
