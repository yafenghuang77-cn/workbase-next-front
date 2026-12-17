import { Suspense } from 'react';

import { AntdRegistry } from '@ant-design/nextjs-registry';
import type { Metadata } from 'next';
import { Geist, Geist_Mono } from 'next/font/google';
import { NextIntlClientProvider } from 'next-intl';

import { getAppLocale } from '@/i18n/messages';
import AppProviders from '@/providers/AppProviders';

import './globals.css';

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
});

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
});

export const metadata: Metadata = {
  title: 'Workbase',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html
      lang={getAppLocale()}
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col">
        <Suspense fallback={null}>
          <AntdRegistry>
            <NextIntlClientProvider>
              <AppProviders loginPath={process.env['LOGIN_PATH'] || undefined}>
                {children}
              </AppProviders>
            </NextIntlClientProvider>
          </AntdRegistry>
        </Suspense>
      </body>
    </html>
  );
}
