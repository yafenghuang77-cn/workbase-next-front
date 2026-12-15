'use client';

/**
 * 认证跳转 Hook
 * 监听 401 事件并处理跳转逻辑
 */

import { useEffect } from 'react';

import { useRouter } from 'next/navigation';

import { httpEvents } from '@/utils/http/events';
import { tokenManager } from '@/utils/http/token';

/**
 * 认证跳转配置
 */
export interface AuthRedirectConfig {
  /** 登录页路径 */
  loginPath?: string;
  /** 是否自动清除 Token */
  clearToken?: boolean;
  /** 自定义跳转处理 */
  onUnauthorized?: () => void;
}

/**
 * 使用认证跳转
 */
export function useAuthRedirect(config?: AuthRedirectConfig) {
  const router = useRouter();
  const loginPath = config?.loginPath ?? '/login';
  const clearToken = config?.clearToken ?? true;
  const onUnauthorized = config?.onUnauthorized;

  useEffect(() => {
    const handleUnauthorized = () => {
      // 自定义处理
      if (onUnauthorized) {
        onUnauthorized();
        return;
      }

      // 清除 Token
      if (clearToken) {
        tokenManager.clearToken();
      }

      // 跳转到登录页
      router.push(loginPath);
    };

    httpEvents.onUnauthorized(handleUnauthorized);

    return () => {
      httpEvents.offUnauthorized(handleUnauthorized);
    };
  }, [router, loginPath, clearToken, onUnauthorized]);
}
