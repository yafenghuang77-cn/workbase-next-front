'use client';

import { useEffect } from 'react';

import { message } from 'antd';
import { useTranslations } from 'next-intl';

import { subscribeSessionChanges } from '@/api/session';
import { useAuthRedirect } from '@/hooks/useAuthRedirect';
import { HttpError } from '@/models/http';
import { isCancelError } from '@/utils/http/error';
import { httpEvents } from '@/utils/http/events';
import { tokenManager } from '@/utils/http/token';

export default function HttpFeedback({ loginPath }: { loginPath: string | undefined }) {
  const [api, holder] = message.useMessage();
  const t = useTranslations('请求提示');
  useAuthRedirect({ loginPath });
  useEffect(() => {
    const unsubscribeToken = tokenManager.subscribeStorage();
    const unsubscribeSession = subscribeSessionChanges();
    const unauthorized = () => {
      if (!loginPath || window.location.pathname === loginPath)
        api.error({ key: 'http-session', content: t('登录已过期，请重新登录') });
    };
    const showError = (error: Error) => {
      if (isCancelError(error)) return;
      if (error instanceof HttpError && (error.status === 401 || error.skipErrorNotify)) return;
      const content =
        error instanceof HttpError && error.status === 403
          ? t('无权执行此操作')
          : error instanceof HttpError && error.kind === 'timeout'
            ? t('请求超时，请重试')
            : error instanceof HttpError && error.kind === 'network'
              ? t('网络连接失败，请检查网络')
              : t('请求失败，请重试');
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
  }, [api, t, loginPath]);
  return holder;
}
