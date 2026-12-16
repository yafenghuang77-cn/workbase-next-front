'use client';

import type { ReactNode } from 'react';

import { ConfigProvider } from 'antd';
import enUS from 'antd/locale/en_US';
import zhCN from 'antd/locale/zh_CN';
import { useLocale } from 'next-intl';

import { QueryProvider } from './QueryProvider';
import { theme } from './theme';

export default function AppProviders({ children }: { children: ReactNode }) {
  const locale = useLocale();
  return (
    <QueryProvider>
      <ConfigProvider locale={locale === 'en-US' ? enUS : zhCN} theme={theme}>
        {children}
      </ConfigProvider>
    </QueryProvider>
  );
}
