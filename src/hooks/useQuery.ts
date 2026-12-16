/**
 * TanStack Query Hooks
 * 封装常用的查询和变更操作，提供超时控制
 */

import type {
  UseMutationOptions,
  UseMutationResult,
  UseQueryOptions,
  UseQueryResult,
} from '@tanstack/react-query';
import { useMutation, useQuery } from '@tanstack/react-query';

import type { ApiResponse, RequestConfig } from '@/models/http';
import { TimeoutError } from '@/models/http';
import { del, get, patch, post, put } from '@/utils/http/client';
import { isSensitiveKey } from '@/utils/http/security';
import { tokenManager } from '@/utils/http/token';

/**
 * 默认超时时间（毫秒），每次尝试重新计时
 */
const DEFAULT_TIMEOUT = 30000;

/**
 * 查询请求配置
 * signal 由 TanStack Query 在 queryFn 上下文中提供
 */
type QueryRequestOptions = Omit<RequestConfig, 'url' | 'method' | 'signal'> & {
  /** 超时时间（毫秒），默认 30000 */
  timeout?: number;
};

/**
 * 变更请求配置
 */
type MutationRequestOptions = Omit<RequestConfig, 'url' | 'method' | 'data' | 'signal'> & {
  /** 超时时间（毫秒），默认 30000 */
  timeout?: number;
};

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

/**
 * 执行请求并处理超时
 * 超时以 TimeoutError 取消请求；externalSignal 触发时同样取消
 */
function withTimeout<T>(
  run: (signal: AbortSignal) => Promise<T>,
  timeout: number,
  externalSignal?: AbortSignal,
): Promise<T> {
  const controller = new AbortController();
  const timeoutId = setTimeout(() => {
    controller.abort(new TimeoutError());
  }, timeout);

  const signal = externalSignal
    ? AbortSignal.any([externalSignal, controller.signal])
    : controller.signal;

  const promise = run(signal);

  promise
    .finally(() => clearTimeout(timeoutId))
    .catch(() => {
      // Promise 由调用方处理
    });

  return promise;
}

/**
 * 身份范围：Token 的短指纹，不含原文
 * 切换账号后查询键变化，不会复用上一个账号的缓存
 */
function getAuthScope(skipAuth?: boolean): string {
  const token = skipAuth ? null : tokenManager.getToken();
  if (!token) {
    return 'anonymous';
  }

  // FNV-1a 32 位哈希
  let hash = 0x811c9dc5;
  for (let i = 0; i < token.length; i++) {
    hash ^= token.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return `token:${(hash >>> 0).toString(36)}`;
}

/**
 * 过滤出不影响结果安全性的请求头，用于查询键
 * 敏感头（Authorization、Cookie 等）由身份范围覆盖，不进入查询键
 */
function getKeyHeaders(headers?: Record<string, string>): Record<string, string> | undefined {
  if (!headers) {
    return undefined;
  }
  const result: Record<string, string> = {};
  for (const [key, value] of Object.entries(headers)) {
    if (!isSensitiveKey(key)) {
      result[key] = value;
    }
  }
  return result;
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
  signal: AbortSignal,
): Promise<ApiResponse<T>>;
function postWithConfig<T>(
  url: string,
  variables: unknown,
  config: MutationRequestOptions | undefined,
  signal: AbortSignal,
): Promise<T>;
function postWithConfig<T>(
  url: string,
  variables: unknown,
  config: MutationRequestOptions | undefined,
  signal: AbortSignal,
): Promise<T | ApiResponse<T>> {
  return post<T>(url, variables, { ...config, signal });
}

function putWithConfig<T>(
  url: string,
  variables: unknown,
  config: MutationRequestOptions & { fullResponse: true },
  signal: AbortSignal,
): Promise<ApiResponse<T>>;
function putWithConfig<T>(
  url: string,
  variables: unknown,
  config: MutationRequestOptions | undefined,
  signal: AbortSignal,
): Promise<T>;
function putWithConfig<T>(
  url: string,
  variables: unknown,
  config: MutationRequestOptions | undefined,
  signal: AbortSignal,
): Promise<T | ApiResponse<T>> {
  return put<T>(url, variables, { ...config, signal });
}

function patchWithConfig<T>(
  url: string,
  variables: unknown,
  config: MutationRequestOptions & { fullResponse: true },
  signal: AbortSignal,
): Promise<ApiResponse<T>>;
function patchWithConfig<T>(
  url: string,
  variables: unknown,
  config: MutationRequestOptions | undefined,
  signal: AbortSignal,
): Promise<T>;
function patchWithConfig<T>(
  url: string,
  variables: unknown,
  config: MutationRequestOptions | undefined,
  signal: AbortSignal,
): Promise<T | ApiResponse<T>> {
  return patch<T>(url, variables, { ...config, signal });
}

function deleteWithConfig<T>(
  url: string,
  config: MutationRequestOptions & { fullResponse: true },
  signal: AbortSignal,
): Promise<ApiResponse<T>>;
function deleteWithConfig<T>(
  url: string,
  config: MutationRequestOptions | undefined,
  signal: AbortSignal,
): Promise<T>;
function deleteWithConfig<T>(
  url: string,
  config: MutationRequestOptions | undefined,
  signal: AbortSignal,
): Promise<T | ApiResponse<T>> {
  return del<T>(url, { ...config, signal });
}

/**
 * GET 请求 Hook
 *
 * - queryKey 末尾自动附加 url、params、responseType、fullResponse、非敏感请求头和身份范围
 * - 配置 fullResponse: true 时 data 为完整响应，否则为 data 字段
 * - 组件卸载或查询被取消时自动中止请求
 * - 默认 30 秒超时，每次重试重新计时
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
  const timeout = config?.timeout ?? DEFAULT_TIMEOUT;
  const fullQueryKey = [
    ...queryKey,
    url,
    config?.params,
    config?.responseType,
    config?.fullResponse,
    getKeyHeaders(config?.headers),
    getAuthScope(config?.skipAuth),
  ];

  // oxlint-disable-next-line @tanstack/query/exhaustive-deps -- 查询键只包含影响结果的配置；queuePriority、timeout 等传输参数不影响结果，按规则建议把整个 config 放进键会重新引入问题 17
  return useQuery<T | ApiResponse<T>>({
    queryKey: fullQueryKey,
    queryFn: ({ signal }) =>
      withTimeout((timeoutSignal) => fetchQuery<T>(url, config, timeoutSignal), timeout, signal),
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
  const timeout = config?.timeout ?? DEFAULT_TIMEOUT;

  return useMutation<T | ApiResponse<T>, Error, TVariables>({
    mutationFn: (variables: TVariables) =>
      withTimeout(
        (signal) => postWithConfig<T>(resolveUrl(url, variables), variables, config, signal),
        timeout,
      ),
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
  const timeout = config?.timeout ?? DEFAULT_TIMEOUT;

  return useMutation<T | ApiResponse<T>, Error, TVariables>({
    mutationFn: (variables: TVariables) =>
      withTimeout(
        (signal) => putWithConfig<T>(resolveUrl(url, variables), variables, config, signal),
        timeout,
      ),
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
  const timeout = config?.timeout ?? DEFAULT_TIMEOUT;

  return useMutation<T | ApiResponse<T>, Error, TVariables>({
    mutationFn: (variables: TVariables) =>
      withTimeout(
        (signal) => patchWithConfig<T>(resolveUrl(url, variables), variables, config, signal),
        timeout,
      ),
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
  const timeout = config?.timeout ?? DEFAULT_TIMEOUT;

  return useMutation<T | ApiResponse<T>, Error, TVariables>({
    mutationFn: (variables: TVariables) =>
      withTimeout(
        (signal) => deleteWithConfig<T>(resolveUrl(url, variables), config, signal),
        timeout,
      ),
    ...options,
  });
}
