/**
 * 错误处理工具
 * 统一处理和格式化 HTTP 错误
 */

import type { HttpErrorKind } from '@/models/http';
import { HttpError, TimeoutError } from '@/models/http';

const connectionCodes = new Set([
  'ECONNRESET',
  'ECONNREFUSED',
  'EPIPE',
  'ETIMEDOUT',
  'ENETUNREACH',
  'EAI_AGAIN',
  'ENOTFOUND',
  'UND_ERR_SOCKET',
  'UND_ERR_CONNECT_TIMEOUT',
  'UND_ERR_BODY_TIMEOUT',
]);

/**
 * 判断是否为网络错误
 */
export function isNetworkError(error: Error): boolean {
  if (error.name === 'NetworkError') return true;
  for (const detail of [error, error.cause]) {
    if (
      detail &&
      typeof detail === 'object' &&
      'code' in detail &&
      typeof detail.code === 'string' &&
      connectionCodes.has(detail.code)
    )
      return true;
  }
  const message = error.message.toLowerCase();
  return (
    message.includes('networkerror') ||
    message.includes('network error') ||
    message === 'failed to fetch' ||
    message === 'fetch failed' ||
    message === 'load failed'
  );
}

/**
 * 判断是否为超时错误
 */
export function isTimeoutError(error: Error): boolean {
  return (
    error instanceof TimeoutError ||
    error.name === 'TimeoutError' ||
    (error.name === 'AbortError' && error.message.toLowerCase().includes('timeout'))
  );
}

/**
 * 判断是否为取消错误
 */
export function isCancelError(error: Error): boolean {
  return error.name === 'AbortError' && !isTimeoutError(error);
}

/**
 * 创建 HTTP 错误对象
 */
export function createHttpError(
  message: string,
  options: {
    kind: HttpErrorKind;
    status?: number;
    code?: number;
    url?: string;
    method?: string;
    requestId?: string;
    skipErrorNotify?: boolean;
    cause?: Error;
  },
): HttpError {
  return new HttpError(message, options);
}

/**
 * 请求错误上下文
 */
export interface RequestErrorContext {
  /** 请求 URL */
  url: string;
  /** 超时计时器是否已触发 */
  isTimedOut?: boolean;
  requestId?: string;
  method?: string;
  /** 是否跳过全局错误提示 */
  skipErrorNotify?: boolean | undefined;
}

/**
 * 把请求过程中抛出的错误统一转换为请求错误，并判定 kind
 *
 * - 超时：kind = timeout
 * - 取消：保留原始 AbortError 供调用方识别
 * - 网络错误：kind = network
 * - 其他错误：kind = http，包装为 HttpError
 *
 * 已经是 HttpError 的错误直接返回：它在产生处已经设置好 kind
 * 转换阶段不触发事件，直接请求或 Query 在最终失败时通知
 */
export function toRequestError(error: unknown, context: RequestErrorContext): Error {
  if (error instanceof HttpError) return error;
  if (error instanceof DOMException && error.name === 'AbortError') return error;
  const { isTimedOut, skipErrorNotify, ...details } = context;
  const options = { ...details, ...(skipErrorNotify !== undefined && { skipErrorNotify }) };
  if (!(error instanceof Error)) return new HttpError('请求失败', { ...options, kind: 'http' });
  if (isTimedOut || isTimeoutError(error))
    return new HttpError('请求超时', { ...options, kind: 'timeout', cause: error });
  if (isCancelError(error)) return error;
  if (isNetworkError(error))
    return new HttpError('网络连接失败', { ...options, kind: 'network', cause: error });
  return new HttpError(error.message || '请求失败', { ...options, kind: 'http', cause: error });
}

/**
 * 格式化错误消息
 * 提示用户可以采取的下一步
 */
export function formatErrorMessage(error: HttpError): string {
  if (error.status === 401) {
    return '登录已过期，请重新登录';
  }
  if (error.status === 403) {
    return '无权限访问';
  }
  if (error.status === 404) {
    return '请求的资源不存在';
  }
  if (error.status === 500) {
    return '服务器错误，请稍后重试';
  }
  if (error.status === 503) {
    return '服务暂时不可用，请稍后重试';
  }
  if (error.kind === 'network') {
    return '网络连接失败，请检查网络';
  }
  return error.message || '请求失败';
}

// 仅传输故障参与重试和熔断，避免调用方配置错误影响同接口的其他请求。
export function isTransientError(error: unknown): boolean {
  if (!(error instanceof HttpError)) return false;
  return (
    error.kind === 'network' ||
    error.kind === 'timeout' ||
    (error.kind === 'http' && [500, 502, 503, 504].includes(error.status ?? 0))
  );
}
