/**
 * TanStack Query Hooks
 * 封装常用的查询和变更操作
 */

import type { UseMutationOptions, UseQueryOptions } from '@tanstack/react-query';
import { useMutation, useQuery } from '@tanstack/react-query';

import type { ApiResponse, RequestConfig } from '@/models/http';
import { del, get, patch, post, put } from '@/utils/http/client';

/**
 * GET 请求 Hook
 *
 * queryKey 自动包含 url，确保 URL 变化时重新请求
 * 如果 config.data 存在，也会包含在 queryKey 中
 */
export function useGetQuery<T = unknown>(
  queryKey: unknown[],
  url: string,
  config?: RequestConfig,
  options?: Omit<UseQueryOptions<T | ApiResponse<T>>, 'queryKey' | 'queryFn'>,
) {
  // 自动将 url 和 config.data 加入 queryKey
  const fullQueryKey = config?.data ? [...queryKey, url, config.data] : [...queryKey, url];

  // eslint-disable-next-line @tanstack/query/exhaustive-deps
  return useQuery<T | ApiResponse<T>>({
    queryKey: fullQueryKey,
    queryFn: () => get<T>(url, config),
    ...options,
  });
}

/**
 * POST 变更 Hook
 */
export function usePostMutation<T = unknown, TVariables = unknown>(
  url: string,
  config?: Omit<RequestConfig, 'data'>,
  options?: UseMutationOptions<T | ApiResponse<T>, Error, TVariables>,
) {
  return useMutation<T | ApiResponse<T>, Error, TVariables>({
    mutationFn: (data: TVariables) => post<T>(url, data, config),
    ...options,
  });
}

/**
 * PUT 变更 Hook
 */
export function usePutMutation<T = unknown, TVariables = unknown>(
  url: string,
  config?: Omit<RequestConfig, 'data'>,
  options?: UseMutationOptions<T | ApiResponse<T>, Error, TVariables>,
) {
  return useMutation<T | ApiResponse<T>, Error, TVariables>({
    mutationFn: (data: TVariables) => put<T>(url, data, config),
    ...options,
  });
}

/**
 * PATCH 变更 Hook
 */
export function usePatchMutation<T = unknown, TVariables = unknown>(
  url: string,
  config?: Omit<RequestConfig, 'data'>,
  options?: UseMutationOptions<T | ApiResponse<T>, Error, TVariables>,
) {
  return useMutation<T | ApiResponse<T>, Error, TVariables>({
    mutationFn: (data: TVariables) => patch<T>(url, data, config),
    ...options,
  });
}

/**
 * DELETE 变更 Hook
 */
export function useDeleteMutation<T = unknown, TVariables = void>(
  url: string,
  config?: RequestConfig,
  options?: UseMutationOptions<T | ApiResponse<T>, Error, TVariables>,
) {
  return useMutation<T | ApiResponse<T>, Error, TVariables>({
    mutationFn: () => del<T>(url, config),
    ...options,
  });
}
