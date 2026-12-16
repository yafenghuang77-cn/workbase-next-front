/**
 * 响应处理工具
 * 校验 API 响应结构并判断业务是否成功
 */

import type { ApiResponse, RequestConfig } from '@/models/http';
import { HttpError } from '@/models/http';

import { httpEvents } from './events';

/**
 * 默认成功判断函数
 */
export const defaultIsSuccess = (response: ApiResponse): boolean => {
  return response.code === 0;
};

/**
 * 校验响应体是否符合 API 响应结构
 * 响应体来自外部，按 unknown 处理，通过类型守卫后再使用
 */
export function isApiResponse<T = unknown>(body: unknown): body is ApiResponse<T> {
  if (typeof body !== 'object' || body === null) {
    return false;
  }
  const obj = body as { code?: unknown; data?: unknown; message?: unknown };
  return typeof obj.code === 'number' && 'data' in obj && typeof obj.message === 'string';
}

/**
 * 解析响应选项
 */
export interface ResolveResponseOptions {
  config?: RequestConfig | undefined;
  url: string;
  requestId?: string | undefined;
}

/**
 * 根据配置返回 data 或完整响应
 * 业务失败时抛出 HttpError，并按配置决定是否触发 error 事件
 */
export function resolveApiResponse<T>(
  apiResponse: ApiResponse<T>,
  options: ResolveResponseOptions,
): T | ApiResponse<T> {
  const { config, url, requestId } = options;
  const isSuccess = config?.isSuccess ?? defaultIsSuccess;

  if (!isSuccess(apiResponse)) {
    const errorOptions: {
      code: number;
      url: string;
      requestId?: string;
    } = {
      code: apiResponse.code,
      url,
    };

    if (requestId !== undefined) {
      errorOptions.requestId = requestId;
    }

    const error = new HttpError(apiResponse.message || '请求失败', errorOptions);

    if (!config?.skipErrorNotify) {
      httpEvents.emit('error', error);
    }

    throw error;
  }

  // 返回完整响应或仅返回 data
  if (config?.fullResponse) {
    return apiResponse;
  }

  return apiResponse.data;
}
