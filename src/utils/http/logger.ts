/**
 * HTTP 日志工具
 * 每个请求一条结构化记录，在正文读完后输出一次
 */

import pino from 'pino';

import type { HttpError, RequestMonitor } from '@/models/http';

import { maskHeaders, maskParams, maskSensitiveData, maskUrl } from './security';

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
 * HTTP 日志记录
 */
export interface HttpLogRecord {
  /** 请求 ID */
  requestId: string;
  /** 请求方法 */
  method: string;
  /** 请求 URL */
  url: string;
  /** 开始时间戳（ISO 8601） */
  startedAt: string;
  /** 耗时（毫秒） */
  duration: number;
  /** 结果：success | business_error | http_error | network_error | timeout | parse_error | circuit_open */
  outcome: string;
  /** HTTP 状态码 */
  status?: number;
  /** 业务错误码 */
  code?: number;
  /** 请求信息 */
  request: {
    headers: Record<string, string>;
    params?: Record<string, string | number | boolean> | undefined;
    body?: unknown;
  };
  /** 响应信息 */
  response?: {
    headers?: Record<string, string>;
    body?: unknown;
  };
  /** 错误信息（仅失败时） */
  error?: {
    name: string;
    kind: string;
  };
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
 * 概括请求体或响应体
 * FormData、Blob、二进制只记字段名、文件名和大小，不记内容
 */
function summarizeBody(body: unknown): unknown {
  if (typeof FormData !== 'undefined' && body instanceof FormData) {
    const fields: Record<string, unknown> = {};
    body.forEach((value, key) => {
      fields[key] =
        typeof File !== 'undefined' && value instanceof File
          ? { name: value.name, size: value.size, type: value.type }
          : value;
    });
    return maskSensitiveData(fields);
  }

  if (typeof Blob !== 'undefined' && body instanceof Blob) {
    return { size: body.size, type: body.type };
  }

  if (body instanceof ArrayBuffer) {
    return { size: body.byteLength };
  }

  if (typeof URLSearchParams !== 'undefined' && body instanceof URLSearchParams) {
    return maskSensitiveData(Object.fromEntries(body.entries()));
  }

  return maskSensitiveData(body);
}

/**
 * 输出 HTTP 日志
 * 生产与开发都输出；响应体脱敏不保证覆盖所有个人信息，全量记录前需确认合规
 */
export function emitHttpLog(
  monitor: RequestMonitor,
  options: {
    requestHeaders: Record<string, string>;
    requestParams?: Record<string, string | number | boolean> | undefined;
    requestBody?: unknown;
    responseStatus?: number;
    responseHeaders?: Record<string, string>;
    responseBody?: unknown;
    error?: HttpError;
    cancelled?: boolean;
  },
): void {
  const duration = monitor.duration ?? Date.now() - monitor.startTime;

  let outcome: string;
  if (options.cancelled) {
    outcome = 'cancelled';
  } else if (options.error) {
    outcome =
      options.error.kind === 'business'
        ? 'business_error'
        : options.error.kind === 'network'
          ? 'network_error'
          : options.error.kind === 'timeout'
            ? 'timeout'
            : options.error.kind === 'parse'
              ? 'parse_error'
              : options.error.kind === 'circuit'
                ? 'circuit_open'
                : 'http_error';
  } else {
    outcome = 'success';
  }

  const record: HttpLogRecord = {
    requestId: monitor.requestId,
    method: monitor.method,
    url: maskUrl(monitor.url),
    startedAt: new Date(monitor.startTime).toISOString(),
    duration,
    outcome,
    request: {
      headers: maskHeaders(options.requestHeaders),
      body: options.requestBody !== undefined ? summarizeBody(options.requestBody) : undefined,
    },
  };

  if (options.requestParams !== undefined) {
    record.request.params = maskParams(options.requestParams);
  }

  if (options.responseStatus !== undefined) {
    record.status = options.responseStatus;
  }

  if (options.error?.code !== undefined) {
    record.code = options.error.code;
  }

  if (options.responseHeaders || options.responseBody !== undefined) {
    record.response = {};

    if (options.responseHeaders) {
      record.response.headers = maskHeaders(options.responseHeaders);
    }

    if (options.responseBody !== undefined) {
      record.response.body = summarizeBody(options.responseBody);
    }
  }

  if (options.error) {
    record.error = {
      name: options.error.name,
      kind: options.error.kind,
    };
  }

  const logMessage = `[HTTP] ${monitor.method} ${record.url} ${outcome} (${duration}ms)`;

  if (outcome === 'success') {
    logger.info(record, logMessage);
  } else {
    logger.error(record, logMessage);
  }
}

/**
 * 导出 logger 实例供高级用户使用
 */
export { logger };
