'use client';

import type { ReactNode } from 'react';

import { ConfigProvider } from 'antd';
import enUS from 'antd/locale/en_US';
import zhCN from 'antd/locale/zh_CN';
import { useLocale } from 'next-intl';

import HttpFeedback from './HttpFeedback';
import { QueryProvider } from './QueryProvider';
import { theme } from './theme';

export default function AppProviders({
  children,
  loginPath,
}: {
  children: ReactNode;
  loginPath?: string | undefined;
}) {
  const locale = useLocale();
  return (
    <QueryProvider>
      <ConfigProvider locale={locale === 'en-US' ? enUS : zhCN} theme={theme}>
        <HttpFeedback loginPath={loginPath} />
        {children}
      </ConfigProvider>
    </QueryProvider>
  );
}
