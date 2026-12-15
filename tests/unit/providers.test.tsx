import { render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { expect, test } from 'vitest';

import Home from '@/app/page';
import { messages } from '@/i18n/messages';
import AppProviders from '@/providers/AppProviders';

test.each([
  ['zh-CN', '首页'],
  ['en-US', 'Home'],
] as const)('首页使用 %s 语言资源', (locale, title) => {
  render(
    <NextIntlClientProvider locale={locale} messages={messages[locale]} timeZone="UTC">
      <AppProviders>
        <Home />
      </AppProviders>
    </NextIntlClientProvider>,
  );
  expect(screen.getByRole('heading', { name: title })).toBeDefined();
});
