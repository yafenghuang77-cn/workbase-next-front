'use client';

/**
 * TanStack Query Provider
 * 提供全局数据缓存和请求状态管理
 */

import { useEffect, useState } from 'react';

import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';

import { HttpError } from '@/models/http';
import { isTransientError } from '@/utils/http/error';
import { httpEvents } from '@/utils/http/events';
import { getRequestScope, subscribeRequestScope } from '@/utils/http/scope';

/**
 * Query Provider Props
 */
interface QueryProviderProps {
  children: React.ReactNode;
}

/**
 * Query Provider
 * 为应用提供 TanStack Query 上下文
 */
export function QueryProvider({ children }: QueryProviderProps) {
  // 在组件内创建 QueryClient 确保每个请求都有独立实例
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            // 数据过期时间（5 分钟）
            staleTime: 5 * 60 * 1000,
            // 缓存时间（10 分钟）
            gcTime: 10 * 60 * 1000,
            retry: (failureCount, error) => failureCount < 2 && isTransientError(error),
            // 重试延迟（指数退避）
            retryDelay: (attemptIndex) => Math.min(1000 * 2 ** attemptIndex, 30000),
            // 窗口聚焦时重新获取
            refetchOnWindowFocus: false,
            // 网络重连时重新获取
            refetchOnReconnect: true,
            // 组件挂载时重新获取
            refetchOnMount: true,
          },
          mutations: {
            // 失败重试次数
            retry: 0,
          },
        },
        queryCache: new QueryCache({
          onError: (error) => {
            // 错误通知的统一出口：重试耗尽后只触发一次
            // 标记了 skipErrorNotify 的请求不提示
            if (error instanceof HttpError && error.skipErrorNotify === true) {
              return;
            }
            httpEvents.emit('error', error);
          },
        }),
        mutationCache: new MutationCache({
          onError: (error) => {
            if (error instanceof HttpError && error.skipErrorNotify === true) {
              return;
            }
            httpEvents.emit('error', error);
          },
        }),
      }),
  );

  useEffect(
    () =>
      subscribeRequestScope(() => {
        // removeQueries 会同时取消仍在执行的请求，仅清除由 HTTP Hook 管理的旧查询。
        queryClient.removeQueries({
          predicate: (query) => {
            const scope = query.meta?.['httpRequestScope'];
            return typeof scope === 'number' && scope !== getRequestScope();
          },
        });
      }),
    [queryClient],
  );

  return (
    <QueryClientProvider client={queryClient}>
      {children}
      {/* 仅在开发环境显示 DevTools */}
      {process.env.NODE_ENV === 'development' && <ReactQueryDevtools initialIsOpen={false} />}
    </QueryClientProvider>
  );
}
