'use client';

/**
 * TanStack Query Provider
 * 提供全局数据缓存和请求状态管理
 */

import { useState } from 'react';

import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';

import { HttpError } from '@/models/http';
import { isCancelError } from '@/utils/http/error';
import { httpEvents } from '@/utils/http/events';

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
            // 智能重试：只重试网络错误、超时、5xx
            retry: (failureCount, error) => {
              if (error instanceof HttpError) {
                // 业务错误、解析错误、4xx、熔断拒绝不重试
                if (
                  error.kind === 'business' ||
                  error.kind === 'parse' ||
                  error.kind === 'circuit'
                ) {
                  return false;
                }
                if (error.status !== undefined && error.status >= 400 && error.status < 500) {
                  return false;
                }
              }
              // 取消的请求不重试
              if (error instanceof Error && isCancelError(error)) {
                return false;
              }
              // 最多重试 2 次
              return failureCount < 2;
            },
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

  return (
    <QueryClientProvider client={queryClient}>
      {children}
      {/* 仅在开发环境显示 DevTools */}
      {process.env.NODE_ENV === 'development' && <ReactQueryDevtools initialIsOpen={false} />}
    </QueryClientProvider>
  );
}
