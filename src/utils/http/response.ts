/**
 * 响应处理工具
 * 校验 API 响应结构并判断业务是否成功
 */

import type { ApiResponse, RequestConfig } from '@/models/http';
import { HttpError } from '@/models/http';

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
  status: number;
}

/**
 * 根据配置返回 data 或完整响应
 * 业务失败时抛出 HttpError，skipErrorNotify 记在错误对象上
 */
export function resolveApiResponse<T>(
  apiResponse: ApiResponse<T>,
  options: ResolveResponseOptions,
): T | ApiResponse<T> {
  const { config, url, requestId, status } = options;
  const isSuccess = config?.isSuccess ?? defaultIsSuccess;

  if (!isSuccess(apiResponse)) {
    const errorOptions: {
      kind: 'business';
      code: number;
      status: number;
      url: string;
      requestId?: string;
      skipErrorNotify?: boolean;
    } = {
      kind: 'business',
      code: apiResponse.code,
      status,
      url,
    };

    if (requestId !== undefined) {
      errorOptions.requestId = requestId;
    }

    if (config?.skipErrorNotify !== undefined) {
      errorOptions.skipErrorNotify = config.skipErrorNotify;
    }

    const error = new HttpError(apiResponse.message || '请求失败', errorOptions);

    throw error;
  }

  // 返回完整响应或仅返回 data
  if (config?.fullResponse) {
    return apiResponse;
  }

  return apiResponse.data;
}

// 只读取接口约定的字段。HTML、非 JSON 和无法解析的错误体保留 HTTP 状态。
export async function readErrorDetails(
  response: Response,
): Promise<{ code?: number; message?: string }> {
  const type = response.headers?.get('content-type')?.split(';')[0]?.trim();
  if (!type || !/[/+]json$/i.test(type)) return {};
  try {
    const body: unknown = await response.json();
    if (!body || typeof body !== 'object') return {};
    return {
      ...('code' in body && typeof body.code === 'number' && { code: body.code }),
      ...('message' in body &&
        typeof body.message === 'string' &&
        body.message.trim() &&
        body.message.length <= 256 &&
        !/[<>\r\n]/.test(body.message) && { message: body.message.trim() }),
    };
  } catch {
    return {};
  }
}
