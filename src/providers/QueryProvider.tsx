'use client';

/**
 * TanStack Query Provider
 * 提供全局数据缓存和请求状态管理
 */

import { useState } from 'react';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';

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
            // 失败重试次数
            retry: 1,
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
