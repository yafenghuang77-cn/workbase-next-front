'use client';

import { useEffect } from 'react';

import { message } from 'antd';

import { subscribeSessionChanges } from '@/api/session';
import { useAuthRedirect } from '@/hooks/useAuthRedirect';
import { HttpError } from '@/models/http';
import { isCancelError } from '@/utils/http/error';
import { httpEvents } from '@/utils/http/events';
import { tokenManager } from '@/utils/http/token';

export default function HttpFeedback({ loginPath }: { loginPath: string | undefined }) {
  const [api, holder] = message.useMessage();
  useAuthRedirect({ loginPath });
  useEffect(() => {
    const unsubscribeToken = tokenManager.subscribeStorage();
    const unsubscribeSession = subscribeSessionChanges();
    const unauthorized = () => {
      if (!loginPath || window.location.pathname === loginPath)
        api.error({ key: 'http-session', content: '登录已过期，请重新登录' });
    };
    const showError = (error: Error) => {
      if (isCancelError(error)) return;
      if (error instanceof HttpError && (error.status === 401 || error.skipErrorNotify)) return;
      const content =
        error instanceof HttpError && error.status === 403
          ? '无权执行此操作'
          : error instanceof HttpError && error.kind === 'timeout'
            ? '请求超时，请重试'
            : error instanceof HttpError && error.kind === 'network'
              ? '网络连接失败，请检查网络'
              : '请求失败，请重试';
      api.error({ key: 'http-error', content });
    };
    httpEvents.onUnauthorized(unauthorized);
    httpEvents.onError(showError);
    return () => {
      unsubscribeToken();
      unsubscribeSession();
      httpEvents.offUnauthorized(unauthorized);
      httpEvents.offError(showError);
    };
  }, [api, loginPath]);
  return holder;
}
