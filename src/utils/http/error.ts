/**
 * 错误处理工具
 * 统一处理和格式化 HTTP 错误
 */

import { HttpError, TimeoutError } from '@/models/http';

import { httpEvents } from './events';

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
  options?: {
    status?: number;
    code?: number;
    url?: string;
    method?: string;
    requestId?: string;
    cause?: Error;
  },
): HttpError {
  return new HttpError(message, options);
}

/**
 * 处理 HTTP 错误
 * 根据错误类型触发相应事件
 */
export function handleError(error: Error, requestId?: string): never {
  // 请求取消
  if (isCancelError(error)) {
    httpEvents.emit('cancel', undefined);
    throw error;
  }

  const httpError =
    error instanceof HttpError
      ? error
      : createHttpError(error.message, {
          ...(requestId !== undefined && { requestId }),
          cause: error,
        });

  // 网络错误
  if (isNetworkError(error)) {
    httpEvents.emit('network', httpError);
    httpEvents.emit('error', httpError);
    throw httpError;
  }

  // 超时错误
  if (isTimeoutError(error)) {
    httpEvents.emit('timeout', httpError);
    httpEvents.emit('error', httpError);
    throw httpError;
  }

  // HTTP 状态码错误
  if (httpError.status) {
    // 401 未授权
    if (httpError.status === 401) {
      httpEvents.emit('unauthorized', undefined);
    }
    // 403 禁止访问
    else if (httpError.status === 403) {
      httpEvents.emit('forbidden', undefined);
    }
  }

  // 触发通用错误事件
  httpEvents.emit('error', httpError);
  throw httpError;
}

/**
 * 格式化错误消息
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
  if (isNetworkError(error)) {
    return '网络连接失败，请检查网络';
  }
  return error.message || '请求失败';
}
