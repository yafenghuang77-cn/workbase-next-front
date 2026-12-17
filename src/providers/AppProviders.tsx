'use client';

import type { ReactNode } from 'react';

import { ConfigProvider } from 'antd';
import zhCN from 'antd/locale/zh_CN';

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
  return (
    <QueryProvider>
      <ConfigProvider locale={zhCN} theme={theme}>
        <HttpFeedback loginPath={loginPath} />
        {children}
      </ConfigProvider>
    </QueryProvider>
  );
}
