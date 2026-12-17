'use client';

/**
 * 认证跳转 Hook
 * 监听 401 事件并处理跳转逻辑
 */

import { useEffect, useRef } from 'react';

import type { Route } from 'next';
import { useRouter } from 'next/navigation';

import { httpEvents } from '@/utils/http/events';
import { changeRequestScope, getRequestScope } from '@/utils/http/scope';
import { tokenManager } from '@/utils/http/token';
import { isSitePath } from '@/utils/urls';

/**
 * 认证跳转配置
 */
export interface AuthRedirectConfig {
  /** 登录页路径 */
  loginPath?: string | undefined;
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
  const expiredScope = useRef<number | null>(null);
  const loginPath = config?.loginPath;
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
        const current = getRequestScope();
        tokenManager.clearToken();
        // 仅 Cookie 会话没有内存 Token，也要清除私有缓存。防止连续 401 循环刷新。
        if (current === getRequestScope() && expiredScope.current !== current) changeRequestScope();
        expiredScope.current = getRequestScope();
      }

      // 跳转到登录页
      if (isSitePath(loginPath) && window.location.pathname !== loginPath)
        router.replace(loginPath as Route);
    };

    httpEvents.onUnauthorized(handleUnauthorized);

    return () => {
      httpEvents.offUnauthorized(handleUnauthorized);
    };
  }, [router, loginPath, clearToken, onUnauthorized]);
}
