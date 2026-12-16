/**
 * TanStack Query Hooks
 * 封装常用的查询和变更操作
 */

import type {
  UseMutationOptions,
  UseMutationResult,
  UseQueryOptions,
  UseQueryResult,
} from '@tanstack/react-query';
import { useMutation, useQuery } from '@tanstack/react-query';

import type { ApiResponse, RequestConfig } from '@/models/http';
import { del, get, patch, post, put } from '@/utils/http/client';

/**
 * 查询请求配置
 * 不需要传 signal：TanStack Query 会在 queryFn 上下文中提供，
 * 查询被取消或卸载时自动中止请求
 */
type QueryRequestOptions = Omit<RequestConfig, 'url' | 'method' | 'signal'>;

/**
 * 变更请求配置
 */
type MutationRequestOptions = Omit<RequestConfig, 'url' | 'method' | 'data' | 'signal'>;

/**
 * 变更请求的地址：固定字符串，或根据提交变量生成的函数
 */
type MutationUrl<TVariables> = string | ((variables: TVariables) => string);

/**
 * 解析变更请求地址
 */
function resolveUrl<TVariables>(url: MutationUrl<TVariables>, variables: TVariables): string {
  return typeof url === 'function' ? url(variables) : url;
}

function fetchQuery<T>(
  url: string,
  config: QueryRequestOptions & { fullResponse: true },
  signal: AbortSignal,
): Promise<ApiResponse<T>>;
function fetchQuery<T>(
  url: string,
  config: QueryRequestOptions | undefined,
  signal: AbortSignal,
): Promise<T>;
function fetchQuery<T>(
  url: string,
  config: QueryRequestOptions | undefined,
  signal: AbortSignal,
): Promise<T | ApiResponse<T>> {
  return get<T>(url, { ...config, signal });
}

function postWithConfig<T>(
  url: string,
  variables: unknown,
  config: MutationRequestOptions & { fullResponse: true },
): Promise<ApiResponse<T>>;
function postWithConfig<T>(
  url: string,
  variables: unknown,
  config?: MutationRequestOptions,
): Promise<T>;
function postWithConfig<T>(
  url: string,
  variables: unknown,
  config?: MutationRequestOptions,
): Promise<T | ApiResponse<T>> {
  return post<T>(url, variables, config);
}

function putWithConfig<T>(
  url: string,
  variables: unknown,
  config: MutationRequestOptions & { fullResponse: true },
): Promise<ApiResponse<T>>;
function putWithConfig<T>(
  url: string,
  variables: unknown,
  config?: MutationRequestOptions,
): Promise<T>;
function putWithConfig<T>(
  url: string,
  variables: unknown,
  config?: MutationRequestOptions,
): Promise<T | ApiResponse<T>> {
  return put<T>(url, variables, config);
}

function patchWithConfig<T>(
  url: string,
  variables: unknown,
  config: MutationRequestOptions & { fullResponse: true },
): Promise<ApiResponse<T>>;
function patchWithConfig<T>(
  url: string,
  variables: unknown,
  config?: MutationRequestOptions,
): Promise<T>;
function patchWithConfig<T>(
  url: string,
  variables: unknown,
  config?: MutationRequestOptions,
): Promise<T | ApiResponse<T>> {
  return patch<T>(url, variables, config);
}

function deleteWithConfig<T>(
  url: string,
  config: MutationRequestOptions & { fullResponse: true },
): Promise<ApiResponse<T>>;
function deleteWithConfig<T>(url: string, config?: MutationRequestOptions): Promise<T>;
function deleteWithConfig<T>(
  url: string,
  config?: MutationRequestOptions,
): Promise<T | ApiResponse<T>> {
  return del<T>(url, config);
}

/**
 * GET 请求 Hook
 *
 * - queryKey 自动包含 url 和 config，URL 或配置变化时重新请求
 * - 配置 fullResponse: true 时 data 为完整响应，否则为 data 字段
 * - 组件卸载或查询被取消时自动中止请求
 */
export function useGetQuery<T = unknown>(
  queryKey: unknown[],
  url: string,
  config: QueryRequestOptions & { fullResponse: true },
  options?: Omit<UseQueryOptions<ApiResponse<T>>, 'queryKey' | 'queryFn'>,
): UseQueryResult<ApiResponse<T>>;
export function useGetQuery<T = unknown>(
  queryKey: unknown[],
  url: string,
  config?: QueryRequestOptions,
  options?: Omit<UseQueryOptions<T>, 'queryKey' | 'queryFn'>,
): UseQueryResult<T>;
export function useGetQuery<T = unknown>(
  queryKey: unknown[],
  url: string,
  config?: QueryRequestOptions,
  options?: Omit<UseQueryOptions<T | ApiResponse<T>>, 'queryKey' | 'queryFn'>,
): UseQueryResult<T | ApiResponse<T>> {
  const fullQueryKey = [...queryKey, url, config];

  return useQuery<T | ApiResponse<T>>({
    queryKey: fullQueryKey,
    queryFn: ({ signal }) => fetchQuery<T>(url, config, signal),
    ...options,
  });
}

/**
 * POST 变更 Hook
 *
 * url 可以是函数：usePostMutation((vars) => `/users/${vars.id}`, ...)
 * 写入成功后请通过 options.onSuccess 失效受影响的查询
 */
export function usePostMutation<T = unknown, TVariables = unknown>(
  url: MutationUrl<TVariables>,
  config: MutationRequestOptions & { fullResponse: true },
  options?: UseMutationOptions<ApiResponse<T>, Error, TVariables>,
): UseMutationResult<ApiResponse<T>, Error, TVariables>;
export function usePostMutation<T = unknown, TVariables = unknown>(
  url: MutationUrl<TVariables>,
  config?: MutationRequestOptions,
  options?: UseMutationOptions<T, Error, TVariables>,
): UseMutationResult<T, Error, TVariables>;
export function usePostMutation<T = unknown, TVariables = unknown>(
  url: MutationUrl<TVariables>,
  config?: MutationRequestOptions,
  options?: UseMutationOptions<T | ApiResponse<T>, Error, TVariables>,
): UseMutationResult<T | ApiResponse<T>, Error, TVariables> {
  return useMutation<T | ApiResponse<T>, Error, TVariables>({
    mutationFn: (variables: TVariables) =>
      postWithConfig<T>(resolveUrl(url, variables), variables, config),
    ...options,
  });
}

/**
 * PUT 变更 Hook
 */
export function usePutMutation<T = unknown, TVariables = unknown>(
  url: MutationUrl<TVariables>,
  config: MutationRequestOptions & { fullResponse: true },
  options?: UseMutationOptions<ApiResponse<T>, Error, TVariables>,
): UseMutationResult<ApiResponse<T>, Error, TVariables>;
export function usePutMutation<T = unknown, TVariables = unknown>(
  url: MutationUrl<TVariables>,
  config?: MutationRequestOptions,
  options?: UseMutationOptions<T, Error, TVariables>,
): UseMutationResult<T, Error, TVariables>;
export function usePutMutation<T = unknown, TVariables = unknown>(
  url: MutationUrl<TVariables>,
  config?: MutationRequestOptions,
  options?: UseMutationOptions<T | ApiResponse<T>, Error, TVariables>,
): UseMutationResult<T | ApiResponse<T>, Error, TVariables> {
  return useMutation<T | ApiResponse<T>, Error, TVariables>({
    mutationFn: (variables: TVariables) =>
      putWithConfig<T>(resolveUrl(url, variables), variables, config),
    ...options,
  });
}

/**
 * PATCH 变更 Hook
 */
export function usePatchMutation<T = unknown, TVariables = unknown>(
  url: MutationUrl<TVariables>,
  config: MutationRequestOptions & { fullResponse: true },
  options?: UseMutationOptions<ApiResponse<T>, Error, TVariables>,
): UseMutationResult<ApiResponse<T>, Error, TVariables>;
export function usePatchMutation<T = unknown, TVariables = unknown>(
  url: MutationUrl<TVariables>,
  config?: MutationRequestOptions,
  options?: UseMutationOptions<T, Error, TVariables>,
): UseMutationResult<T, Error, TVariables>;
export function usePatchMutation<T = unknown, TVariables = unknown>(
  url: MutationUrl<TVariables>,
  config?: MutationRequestOptions,
  options?: UseMutationOptions<T | ApiResponse<T>, Error, TVariables>,
): UseMutationResult<T | ApiResponse<T>, Error, TVariables> {
  return useMutation<T | ApiResponse<T>, Error, TVariables>({
    mutationFn: (variables: TVariables) =>
      patchWithConfig<T>(resolveUrl(url, variables), variables, config),
    ...options,
  });
}

/**
 * DELETE 变更 Hook
 *
 * url 可以是函数：useDeleteMutation((id: string) => `/users/${id}`, ...)
 */
export function useDeleteMutation<T = unknown, TVariables = void>(
  url: MutationUrl<TVariables>,
  config: MutationRequestOptions & { fullResponse: true },
  options?: UseMutationOptions<ApiResponse<T>, Error, TVariables>,
): UseMutationResult<ApiResponse<T>, Error, TVariables>;
export function useDeleteMutation<T = unknown, TVariables = void>(
  url: MutationUrl<TVariables>,
  config?: MutationRequestOptions,
  options?: UseMutationOptions<T, Error, TVariables>,
): UseMutationResult<T, Error, TVariables>;
export function useDeleteMutation<T = unknown, TVariables = void>(
  url: MutationUrl<TVariables>,
  config?: MutationRequestOptions,
  options?: UseMutationOptions<T | ApiResponse<T>, Error, TVariables>,
): UseMutationResult<T | ApiResponse<T>, Error, TVariables> {
  return useMutation<T | ApiResponse<T>, Error, TVariables>({
    mutationFn: (variables: TVariables) => deleteWithConfig<T>(resolveUrl(url, variables), config),
    ...options,
  });
}
