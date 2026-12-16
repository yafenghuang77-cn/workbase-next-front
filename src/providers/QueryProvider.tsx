'use client';

/**
 * TanStack Query Provider
 * 提供全局数据缓存和请求状态管理
 */

import { useState } from 'react';

import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';

import { HttpError } from '@/models/http';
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
            // 智能重试：4xx 不重试，5xx 和网络错误重试
            retry: (failureCount, error) => {
              // 客户端错误不重试
              if (error instanceof HttpError && error.status) {
                if (error.status >= 400 && error.status < 500) {
                  return false;
                }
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
            // HTTP 错误已经在 client 中触发过 error 事件，避免重复
            // 这里只处理非 HTTP 错误（如本地验证失败等）
            if (!(error instanceof HttpError)) {
              httpEvents.emit('error', error);
            }
          },
        }),
        mutationCache: new MutationCache({
          onError: (error) => {
            // 变更请求的错误同样已经由 client 触发过 error 事件
            // 这里只处理绕过 client 的非 HTTP 错误（如本地校验失败）
            if (!(error instanceof HttpError)) {
              httpEvents.emit('error', error);
            }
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
