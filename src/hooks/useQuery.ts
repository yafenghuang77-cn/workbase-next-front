import { useId, useState, useSyncExternalStore } from 'react';

import type {
  Query,
  UseMutationOptions,
  UseMutationResult,
  UseQueryOptions,
  UseQueryResult,
} from '@tanstack/react-query';
import { useMutation, useQuery } from '@tanstack/react-query';
import { nanoid } from 'nanoid';

import type {
  ApiResponse,
  FullOptions,
  JsonOptions,
  RawOptions,
  RawResponses,
  RequestConfig,
} from '@/models/http';
import { requestForQuery } from '@/utils/http/client';
import { getRequestScope, subscribeRequestScope } from '@/utils/http/scope';
import { isSensitiveKey, maskParams, maskUrl } from '@/utils/http/security';

type Options = Omit<
  RequestConfig,
  'method' | 'url' | 'signal' | 'data' | 'responseType' | 'fullResponse'
> & { data?: never };
// 回调不可序列化，要求自定义成功规则提供稳定的业务标识。
type ReadOptions = Omit<Options, 'isSuccess'> &
  (
    | { isSuccess?: never; successKey?: never }
    | { isSuccess: NonNullable<RequestConfig['isSuccess']>; successKey: string }
  );
type Format = RawOptions<keyof RawResponses> | { responseType?: 'json'; fullResponse?: boolean };
type QueryOptions<T> = Omit<UseQueryOptions<T | null>, 'queryFn' | 'queryKey'>;
type QueryBody<R extends keyof RawResponses> = R extends 'none' ? null : RawResponses[R];
type QueryResult<T> = UseQueryResult<T | null>;
type MutationUrl<V> = string | ((variables: V) => string);
type MutationOptions<T, V> = Omit<UseMutationOptions<T | undefined, Error, V>, 'mutationFn'>;
type MutationResult<T, V> = UseMutationResult<T | undefined, Error, V>;

// 同一个冻结对象可由多个组件安全复用。弱引用不延长认证头的生命周期。
const sharedHeaders = new WeakMap<Record<string, string>, string>();
function headerId(headers: Record<string, string>) {
  let id = sharedHeaders.get(headers);
  if (!id) {
    id = nanoid();
    sharedHeaders.set(headers, id);
  }
  return id;
}

function useHeaderScope(headers: Record<string, string> | undefined, privateParams: string) {
  const id = useId();
  const visible: Record<string, string> = {};
  const credentials: string[][] = [];
  for (const [name, value] of new Headers(headers)) {
    if (isSensitiveKey(name)) credentials.push([name, value]);
    else visible[name] = value;
  }
  const signature = JSON.stringify([credentials, privateParams]);
  // 内联创建的冻结对象可能每次渲染都变化，相同凭据沿用首次分配的标识。
  function snapshot(revision: number) {
    const privateScope = privateParams
      ? [id, revision]
      : !credentials.length
        ? null
        : headers && Object.isFrozen(headers)
          ? headerId(headers)
          : [id, revision];
    return { signature, revision, privateScope };
  }
  const [previous, setPrevious] = useState(() => snapshot(0));
  const current = previous.signature === signature ? previous : snapshot(previous.revision + 1);
  if (current !== previous) setPrevious(current);
  return { visible, privateScope: current.privateScope };
}

function isPlaceholderFunction(
  value: unknown,
): value is (data: unknown, previous: Query | undefined) => unknown {
  return typeof value === 'function';
}

export function useGetQuery<R extends keyof RawResponses>(
  key: unknown[],
  url: string,
  config: ReadOptions & RawOptions<R>,
  options?: QueryOptions<QueryBody<R>>,
): QueryResult<QueryBody<R>>;
export function useGetQuery<T = unknown>(
  key: unknown[],
  url: string,
  config: ReadOptions & FullOptions,
  options?: QueryOptions<ApiResponse<T>>,
): QueryResult<ApiResponse<T>>;
export function useGetQuery<T = unknown>(
  key: unknown[],
  url: string,
  config?: ReadOptions & JsonOptions,
  options?: QueryOptions<T>,
): QueryResult<T>;
export function useGetQuery<T = unknown>(
  key: unknown[],
  url: string,
  config: ReadOptions & { responseType?: 'json'; fullResponse: boolean },
  options?: QueryOptions<T | ApiResponse<T>>,
): QueryResult<T | ApiResponse<T>>;
export function useGetQuery(
  key: unknown[],
  url: string,
  config?: ReadOptions & Format,
  options?: { meta?: UseQueryOptions['meta']; placeholderData?: unknown },
): unknown {
  const scope = useSyncExternalStore(subscribeRequestScope, getRequestScope, () => 0);
  const safeUrl = maskUrl(url);
  const params = config?.params;
  const hidden = Object.entries(params ?? {}).filter(([name]) => isSensitiveKey(name));
  const privateParams =
    safeUrl === url && !hidden.length ? '' : JSON.stringify([safeUrl === url ? null : url, hidden]);
  const headers = useHeaderScope(config?.headers, privateParams);
  const queryKey = [
    ...key,
    safeUrl,
    params && maskParams(params),
    config?.successKey,
    config?.responseType,
    config?.fullResponse,
    config?.credentials,
    config?.skipAuth,
    headers,
    scope,
  ];
  // 配置可能包含认证信息，缓存键只包含上面提取的请求身份及影响结果的参数。
  const queryFn = async ({ signal }: { signal: AbortSignal }) => {
    if (scope !== getRequestScope()) throw new DOMException('身份已切换', 'AbortError');
    const result = await requestForQuery({ ...config, method: 'GET', url, signal });
    return result === undefined ? null : result;
  };
  // 分页允许保留上次结果，但身份变化时不得把旧用户数据作为占位内容。
  const identity = JSON.stringify([
    scope,
    headers,
    config?.skipAuth,
    config?.credentials,
    config?.successKey,
  ]);
  const placeholder = options?.placeholderData;
  return useQuery<unknown>({
    ...options,
    queryKey,
    meta: { ...options?.meta, httpRequestScope: scope, httpIdentity: identity },
    placeholderData: isPlaceholderFunction(placeholder)
      ? (data: unknown, previous: Query | undefined) => {
          const sameIdentity = previous?.meta?.['httpIdentity'] === identity;
          return placeholder(sameIdentity ? data : undefined, sameIdentity ? previous : undefined);
        }
      : placeholder,
    queryFn,
  });
}

function createUseMutation<DefaultVariables>(method: 'POST' | 'PUT' | 'PATCH' | 'DELETE') {
  function useHttpMutation<R extends keyof RawResponses, V = DefaultVariables>(
    url: MutationUrl<V>,
    config: Options & RawOptions<R>,
    options?: MutationOptions<RawResponses[R], V>,
  ): MutationResult<RawResponses[R], V>;
  function useHttpMutation<T = unknown, V = DefaultVariables>(
    url: MutationUrl<V>,
    config: Options & FullOptions,
    options?: MutationOptions<ApiResponse<T>, V>,
  ): MutationResult<ApiResponse<T>, V>;
  function useHttpMutation<T = unknown, V = DefaultVariables>(
    url: MutationUrl<V>,
    config?: Options & JsonOptions,
    options?: MutationOptions<T, V>,
  ): MutationResult<T, V>;
  function useHttpMutation<T = unknown, V = DefaultVariables>(
    url: MutationUrl<V>,
    config: Options & { responseType?: 'json'; fullResponse: boolean },
    options?: MutationOptions<T | ApiResponse<T>, V>,
  ): MutationResult<T | ApiResponse<T>, V>;
  function useHttpMutation<V>(
    url: MutationUrl<V>,
    config?: Options & Format,
    options?: object,
  ): unknown {
    return useMutation({
      ...options,
      mutationFn: (variables: V) =>
        requestForQuery({
          ...config,
          method,
          url: typeof url === 'function' ? url(variables) : url,
          ...(method !== 'DELETE' && { data: variables }),
        }),
    });
  }
  return useHttpMutation;
}

export const usePostMutation = createUseMutation<unknown>('POST');
export const usePutMutation = createUseMutation<unknown>('PUT');
export const usePatchMutation = createUseMutation<unknown>('PATCH');
export const useDeleteMutation = createUseMutation<void>('DELETE');
