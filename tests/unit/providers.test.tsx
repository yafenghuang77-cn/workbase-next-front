import { act, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { expect, test, vi } from 'vitest';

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

test('未配置登录地址时 401 清理认证并提示重新登录', async () => {
  const { httpEvents } = await import('@/utils/http/events');
  const { tokenManager } = await import('@/utils/http/token');
  render(
    <NextIntlClientProvider locale="zh-CN" messages={messages['zh-CN']} timeZone="UTC">
      <AppProviders>
        <span>内容</span>
      </AppProviders>
    </NextIntlClientProvider>,
  );
  act(() => {
    tokenManager.setToken('expired');
    httpEvents.emit('unauthorized', undefined);
  });
  expect(tokenManager.hasToken()).toBe(false);
  expect(await screen.findByText('登录已过期，请重新登录')).toBeDefined();
  expect(replace).not.toHaveBeenCalled();
});
test('配置登录地址后跳转，并同步其他标签页变更', async () => {
  const { httpEvents } = await import('@/utils/http/events');
  const { tokenManager } = await import('@/utils/http/token');
  render(
    <NextIntlClientProvider locale="en-US" messages={messages['en-US']} timeZone="UTC">
      <AppProviders loginPath="/sso">
        <span>Content</span>
      </AppProviders>
    </NextIntlClientProvider>,
  );
  act(() => {
    localStorage.setItem('auth_token', 'updated');
    window.dispatchEvent(
      new StorageEvent('storage', {
        storageArea: localStorage,
        key: 'auth_token',
        newValue: 'updated',
      }),
    );
  });
  expect(tokenManager.getToken()).toBe('updated');
  act(() => httpEvents.emit('unauthorized', undefined));
  expect(replace).toHaveBeenCalledWith('/sso');
  act(() => httpEvents.emit('error', new Error('unsafe message')));
  expect(await screen.findByText('Request failed. Try again.')).toBeDefined();
});
const replace = vi.hoisted(() => vi.fn<(path: string) => void>());
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace }) }));
