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
  const t = useTranslations('Http');
  useAuthRedirect({ loginPath });
  useEffect(() => {
    const unsubscribeToken = tokenManager.subscribeStorage();
    const unsubscribeSession = subscribeSessionChanges();
    const unauthorized = () => {
      if (!loginPath || window.location.pathname === loginPath)
        api.error({ key: 'http-session', content: t('expired') });
    };
    const showError = (error: Error) => {
      if (isCancelError(error)) return;
      if (error instanceof HttpError && (error.status === 401 || error.skipErrorNotify)) return;
      const key =
        error instanceof HttpError && error.status === 403
          ? 'forbidden'
          : error instanceof HttpError && (error.kind === 'timeout' || error.kind === 'network')
            ? error.kind
            : 'failed';
      api.error({ key: 'http-error', content: t(key) });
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
