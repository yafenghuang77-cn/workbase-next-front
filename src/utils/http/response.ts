/**
 * 响应处理工具
 * 处理 API 响应数据的解析和转换
 */

import type { ApiResponse, RequestConfig } from '@/models/http';

/**
 * 默认成功判断函数
 */
export const defaultIsSuccess = (response: ApiResponse): boolean => {
  return response.code === 0;
};

/**
 * 处理响应数据
 * 根据配置返回 data 或完整响应
 */
export function handleResponse<T>(
  _response: Response,
  apiResponse: ApiResponse<T>,
  config?: RequestConfig,
): T | ApiResponse<T> {
  // 检查响应成功
  const isSuccess = config?.isSuccess ?? defaultIsSuccess;
  if (!isSuccess(apiResponse)) {
    throw new Error(apiResponse.message || '请求失败');
  }

  // 返回完整响应或仅返回 data
  if (config?.fullResponse) {
    return apiResponse;
  }

  return apiResponse.data;
}

/**
 * 检查响应是否成功
 */
export function isResponseSuccess(response: ApiResponse): boolean {
  return defaultIsSuccess(response);
}
