import { useQueryClient } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';

import { useGetQuery, usePatchMutation } from '@/hooks/useQuery';
import { QueryProvider } from '@/providers/QueryProvider';
import { clearGlobalHeaders, setGlobalHeaders } from '@/utils/http/headers';
import { tokenManager } from '@/utils/http/token';

vi.mock('@/utils/http/logger', () => ({ emitHttpLog: vi.fn<() => void>() }));
afterEach(() => {
  vi.unstubAllGlobals();
  clearGlobalHeaders();
  tokenManager.clearToken();
});

test('切换租户和登录身份时查询自动更新', async () => {
  const send = vi.fn<typeof fetch>().mockImplementation(async (_, init) => {
    const headers = new Headers(init?.headers);
    return Response.json({
      code: 0,
      message: '',
      data: [headers.get('X-Tenant-ID'), headers.get('Authorization')],
    });
  });
  vi.stubGlobal('fetch', send);
  setGlobalHeaders({ 'X-Tenant-ID': 'one' });
  const { result, unmount } = renderHook(() => useGetQuery(['me'], '/me'), {
    wrapper: QueryProvider,
  });
  await waitFor(() => expect(result.current.data).toEqual(['one', null]));
  act(() => setGlobalHeaders({ 'x-tenant-id': 'two' }));
  await waitFor(() => expect(result.current.data).toEqual(['two', null]));
  act(() => tokenManager.setToken('next'));
  await waitFor(() => expect(result.current.data).toEqual(['two', 'Bearer next']));
  unmount();
});

test('查询空响应以 null 成功结算', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 204 })));
  const { result } = renderHook(() => useGetQuery(['empty'], '/empty'), { wrapper: QueryProvider });
  await waitFor(() => expect(result.current.data).toBeNull());
});

test('显式认证头变化不能命中旧身份缓存', async () => {
  const send = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json({ code: 0, message: '', data: 1 }))
    .mockResolvedValueOnce(Response.json({ code: 0, message: '', data: 2 }));
  vi.stubGlobal('fetch', send);
  const { result, rerender } = renderHook(
    (value: string) => useGetQuery(['profile'], '/profile', { headers: { Authorization: value } }),
    { wrapper: QueryProvider, initialProps: 'one' },
  );
  await waitFor(() => expect(result.current.data).toBe(1));
  rerender('two');
  await waitFor(() => expect(result.current.data).toBe(2));
});

test('变更 Hook 保留动态地址、请求体与完整响应', async () => {
  const send = vi
    .fn<typeof fetch>()
    .mockResolvedValue(Response.json({ code: 0, message: '', data: 2 }));
  vi.stubGlobal('fetch', send);
  const { result } = renderHook(
    () =>
      usePatchMutation<number, { id: number }>((item) => `/items/${item.id}`, {
        fullResponse: true,
      }),
    { wrapper: QueryProvider },
  );
  await act(async () => {
    const full = await result.current.mutateAsync({ id: 2 });
    expect(full?.data).toBe(2);
  });
  expect(send).toHaveBeenCalledWith(
    '/items/2',
    expect.objectContaining({ method: 'PATCH', body: '{"id":2}' }),
  );
});

test('保留上一页数据时切换身份也不显示旧用户内容', async () => {
  const send = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json({ code: 0, message: '', data: 1 }))
    .mockImplementationOnce(
      (_, init) =>
        new Promise((_, reject) => {
          init?.signal?.addEventListener('abort', () => reject(init.signal?.reason));
        }),
    );
  vi.stubGlobal('fetch', send);
  const { result, unmount } = renderHook(
    () =>
      useGetQuery<number>(['private'], '/private', {}, { placeholderData: (previous) => previous }),
    { wrapper: QueryProvider },
  );
  await waitFor(() => expect(result.current.data).toBe(1));
  act(() => tokenManager.setToken('changed'));
  try {
    expect(result.current.data).toBeUndefined();
  } finally {
    unmount();
  }
});

test('追踪头变化保留缓存，退出成功或会话已过期时刷新私有数据', async () => {
  const { logout } = await import('@/api/session');
  let reads = 0;
  const send = vi
    .fn<typeof fetch>()
    .mockImplementation(async (url) =>
      url === '/logout'
        ? new Response(null, { status: 401 })
        : Response.json({ code: 0, message: '', data: ++reads }),
    );
  vi.stubGlobal('fetch', send);
  const { result } = renderHook(() => useGetQuery(['me'], '/me'), { wrapper: QueryProvider });
  await waitFor(() => expect(result.current.data).toBe(1));
  act(() => setGlobalHeaders({ 'X-Trace-ID': 'abc' }));
  expect(reads).toBe(1);
  await act(() => logout('/logout'));
  await waitFor(() => expect(result.current.data).toBe(2));
});

test('Cookie 退出成功后清除旧数据，失败时保留缓存', async () => {
  const { logout } = await import('@/api/session');
  const send = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(Response.json({ code: 0, message: '', data: 1 }))
    .mockResolvedValueOnce(new Response(null, { status: 500 }))
    .mockResolvedValueOnce(new Response(null, { status: 204 }))
    .mockResolvedValueOnce(Response.json({ code: 0, message: '', data: 2 }));
  vi.stubGlobal('fetch', send);
  const { result } = renderHook(() => useGetQuery(['user'], '/user'), { wrapper: QueryProvider });
  await waitFor(() => expect(result.current.data).toBe(1));
  await expect(logout('/logout')).rejects.toThrow('Logout failed');
  expect(result.current.data).toBe(1);
  await act(() => logout('/logout'));
  await waitFor(() => expect(result.current.data).toBe(2));
});

test('显式共用同一个只读认证头时共享查询，不同成功策略分开缓存', async () => {
  const headers = Object.freeze({ Authorization: 'Bearer shared' });
  const send = vi
    .fn<typeof fetch>()
    .mockImplementation(async () => Response.json({ code: 0, message: '', data: 'ok' }));
  vi.stubGlobal('fetch', send);
  const { result } = renderHook(
    () => [
      useGetQuery(['shared'], '/shared', { headers }),
      useGetQuery(['shared'], '/shared', { headers }),
      useGetQuery(['shared'], '/shared', {
        headers,
        isSuccess: (response) => response.code === 200,
        successKey: 'code-200',
      }),
    ],
    { wrapper: QueryProvider },
  );
  await waitFor(() => expect(result.current[0]?.data).toBe('ok'));
  expect(result.current[1]?.data).toBe('ok');
  expect(result.current[2]?.isError).toBe(true);
  expect(send).toHaveBeenCalledTimes(2);
});

test('查询键移除 URL 和参数中的凭据，不同凭据仍分开查询', async () => {
  const send = vi
    .fn<typeof fetch>()
    .mockImplementation(async () => Response.json({ code: 0, message: '', data: 1 }));
  vi.stubGlobal('fetch', send);
  const { result, rerender } = renderHook(
    (token: string) => {
      const client = useQueryClient();
      useGetQuery(['safe'], '/users?access_token=secret-url', { params: { token } });
      return client;
    },
    { initialProps: 'secret-one', wrapper: QueryProvider },
  );
  await waitFor(() => expect(send).toHaveBeenCalledTimes(1));
  rerender('secret-two');
  await waitFor(() => expect(send).toHaveBeenCalledTimes(2));
  const keys = result.current
    .getQueryCache()
    .getAll()
    .map((query) => query.queryKey);
  expect(JSON.stringify(keys)).not.toContain('secret-');
  expect(send.mock.calls[1]?.[0]).toContain('secret-two');
});

test('查询重试到最终失败只触发一次提示', async () => {
  const { httpEvents } = await import('@/utils/http/events');
  const listener = vi.fn<(error: Error) => void>();
  httpEvents.onError(listener);
  const send = vi
    .fn<typeof fetch>()
    .mockImplementation(async () => new Response(null, { status: 503 }));
  vi.stubGlobal('fetch', send);
  try {
    const { result } = renderHook(() => useGetQuery(['retry'], '/retry', {}, { retryDelay: 0 }), {
      wrapper: QueryProvider,
    });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(send).toHaveBeenCalledTimes(3);
    expect(listener).toHaveBeenCalledTimes(1);
  } finally {
    httpEvents.offError(listener);
  }
});
