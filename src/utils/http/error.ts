/**
 * 错误处理工具
 * 统一处理和格式化 HTTP 错误
 */

import type { HttpErrorKind } from '@/models/http';
import { HttpError, TimeoutError } from '@/models/http';

/**
 * 判断是否为网络错误
 */
export function isNetworkError(error: Error): boolean {
  const message = error.message.toLowerCase();
  return (
    message.includes('network') ||
    message.includes('fetch') ||
    message.includes('failed to fetch') ||
    (typeof navigator !== 'undefined' && !navigator.onLine)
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
  isTimedOut: boolean;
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
 * 不触发事件：错误通知统一由 Query 的 onError 出口处理
 */
export function toRequestError(error: unknown, context: RequestErrorContext): Error {
  const { url, isTimedOut, skipErrorNotify } = context;

  if (error instanceof HttpError) {
    return error;
  }

  if (!(error instanceof Error)) {
    const unknownError = new HttpError('请求失败', {
      kind: 'http',
      url,
      ...(skipErrorNotify !== undefined && { skipErrorNotify }),
    });
    return unknownError;
  }

  // 超时错误
  if (isTimedOut || isTimeoutError(error)) {
    const timeoutError = new HttpError('请求超时', {
      kind: 'timeout',
      url,
      cause: error,
      ...(skipErrorNotify !== undefined && { skipErrorNotify }),
    });
    return timeoutError;
  }

  // 请求取消：不包装
  if (isCancelError(error)) {
    return error;
  }

  // 网络错误
  if (isNetworkError(error)) {
    const networkError = new HttpError('网络连接失败', {
      kind: 'network',
      url,
      cause: error,
      ...(skipErrorNotify !== undefined && { skipErrorNotify }),
    });
    return networkError;
  }

  const httpError = new HttpError(error.message || '请求失败', {
    kind: 'http',
    url,
    cause: error,
    ...(skipErrorNotify !== undefined && { skipErrorNotify }),
  });
  return httpError;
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
