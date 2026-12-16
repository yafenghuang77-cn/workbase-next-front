import { act, fireEvent, render, screen } from '@testing-library/react';
import { NextIntlClientProvider } from 'next-intl';
import { afterEach, expect, test, vi } from 'vitest';

import Home from '@/app/page';
import { env } from '@/config/env';
import { messages } from '@/i18n/messages';

function renderHome() {
  render(
    <NextIntlClientProvider locale="zh-CN" messages={messages['zh-CN']} timeZone="UTC">
      <Home />
    </NextIntlClientProvider>,
  );
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

test('未配置时展示访客与三个站内应用入口', () => {
  renderHome();
  expect(screen.getByText('访客')).toBeDefined();
  for (const name of ['前端发布平台', '问卷设计编排', 'AI 对话'])
    expect(screen.getByRole('heading', { name })).toBeDefined();
  expect(screen.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
    '/deploy',
    '/survey',
    '/chat',
  ]);
});

test('配置的模块可进入，退出失败保留用户并支持重试', async () => {
  const original = { ...env };
  try {
    Object.assign(env, {
      SESSION_PATH: '/api/me',
      LOGOUT_PATH: '/api/logout',
      DEPLOY_URL: 'https://example.com/releases',
    });
    const request = vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(Response.json({ name: '小林' }))
      .mockResolvedValueOnce(new Response(null, { status: 500 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));
    vi.stubGlobal('fetch', request);
    renderHome();
    expect(screen.getByRole('link', { name: /前端发布平台/ }).getAttribute('href')).toBe(
      'https://example.com/releases',
    );
    const logout = await screen.findByRole('button', { name: '退出登录' });
    fireEvent.click(logout);
    await screen.findByRole('alert');
    expect(screen.getByText('小林')).toBeDefined();
    fireEvent.click(logout);
    await screen.findByText('访客');
    expect(request).toHaveBeenLastCalledWith(
      '/api/logout',
      expect.objectContaining({ method: 'POST' }),
    );
    expect(screen.queryByRole('button', { name: '退出登录' })).toBeNull();
  } finally {
    Object.assign(env, original);
  }
});

test('401 后清除过期用户名并恢复访客状态', async () => {
  const { httpEvents } = await import('@/utils/http/events');
  const original = { ...env };
  try {
    Object.assign(env, { SESSION_PATH: '/session', LOGOUT_PATH: '/logout' });
    vi.stubGlobal(
      'fetch',
      vi.fn<typeof fetch>().mockResolvedValue(Response.json({ name: '小林' })),
    );
    renderHome();
    await screen.findByText('小林');
    act(() => httpEvents.emit('unauthorized', undefined));
    expect(screen.queryByText('小林')).toBeNull();
    expect(screen.getByText('访客')).toBeDefined();
  } finally {
    Object.assign(env, original);
  }
});
