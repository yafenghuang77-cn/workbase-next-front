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
    expect(full.data).toBe(2);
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
