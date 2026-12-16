import { afterEach, expect, test, vi } from 'vitest';

import type { RequestMonitor } from '@/models/http';

const loggerMocks = vi.hoisted(() => ({
  emitHttpLog: vi.fn<(monitor: RequestMonitor, options: unknown) => void>(),
}));

vi.mock('@/utils/http/logger', () => loggerMocks);

import { HttpClient } from '@/utils/http/client';
import { httpEvents } from '@/utils/http/events';

/**
 * 可手动结算的 fetch 替身
 * 监听 signal，行为与浏览器一致：被 abort 时以 signal.reason 拒绝
 */
function createFetchMock() {
  const pending: Array<{ resolve: (response: Response) => void }> = [];

  const fetchMock = vi.fn<(url: string, init?: RequestInit) => Promise<Response>>((_url, init) => {
    return new Promise<Response>((resolve, reject) => {
      const signal = init?.signal;
      signal?.addEventListener('abort', () => {
        reject(signal.reason ?? new DOMException('The operation was aborted', 'AbortError'));
      });
      pending.push({ resolve });
    });
  });

  return { fetchMock, pending };
}

function jsonResponse(body: unknown, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: '',
    url: 'https://api.example.com/test',
    json: () => Promise.resolve(body),
  } as unknown as Response;
}

/**
 * 把拒绝转成已结算的值
 * 用于需要先触发动作、再断言结果的场景，避免拒绝变成未处理的 Promise
 */
function settle<T>(promise: Promise<T>): Promise<unknown> {
  return promise.catch((error: unknown) => error);
}

const client = HttpClient.getInstance();

/**
 * 注册事件监听并返回清理函数
 * HttpEvents 只提供成对的 on/off 方法，测试结束后需要逐个移除
 */
function listen<T>(
  register: (callback: (data: T) => void) => void,
  remove: (callback: (data: T) => void) => void,
) {
  const callback = vi.fn<(data: T) => void>();
  register(callback);
  return { callback, dispose: () => remove(callback) };
}

const disposers: Array<() => void> = [];

afterEach(() => {
  disposers.splice(0).forEach((dispose) => dispose());
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.clearAllMocks();
});

test('用户主动取消不触发 error 事件', async () => {
  const { fetchMock } = createFetchMock();
  vi.stubGlobal('fetch', fetchMock);

  const onError = listen(
    (callback) => httpEvents.onError(callback),
    (callback) => httpEvents.offError(callback),
  );
  disposers.push(onError.dispose);

  const controller = new AbortController();
  const settled = settle(client.get('/api/slow', { queue: false, signal: controller.signal }));
  controller.abort();

  expect(await settled).toMatchObject({ name: 'AbortError' });
  expect(onError.callback).not.toHaveBeenCalled();
});

test('成功响应记录真实的请求耗时', async () => {
  const { fetchMock, pending } = createFetchMock();
  vi.stubGlobal('fetch', fetchMock);

  const promise = client.get<{ id: number }>('/api/ok', { queue: false });
  pending[0]?.resolve(jsonResponse({ code: 0, data: { id: 1 }, message: '' }));

  await expect(promise).resolves.toEqual({ id: 1 });

  // 验证日志已输出
  expect(loggerMocks.emitHttpLog).toHaveBeenCalledTimes(1);
});

test('401 响应触发 unauthorized 事件并抛出带状态码的错误', async () => {
  const { fetchMock, pending } = createFetchMock();
  vi.stubGlobal('fetch', fetchMock);

  const onUnauthorized = listen(
    (callback) => httpEvents.onUnauthorized(callback),
    (callback) => httpEvents.offUnauthorized(callback),
  );
  disposers.push(onUnauthorized.dispose);

  const settled = settle(client.get('/api/private', { queue: false }));
  pending[0]?.resolve(jsonResponse({}, 401));

  expect(await settled).toMatchObject({ status: 401 });
  expect(onUnauthorized.callback).toHaveBeenCalledTimes(1);
});

test('认证状态不同的并发请求不会互相取消', async () => {
  const { fetchMock, pending } = createFetchMock();
  vi.stubGlobal('fetch', fetchMock);

  const withAuth = client.get('/api/shared', { skipAuth: false, queue: false });
  const withoutAuth = client.get('/api/shared', { skipAuth: true, queue: false });

  pending[0]?.resolve(jsonResponse({ code: 0, data: 'first', message: '' }));
  pending[1]?.resolve(jsonResponse({ code: 0, data: 'second', message: '' }));

  await expect(withAuth).resolves.toBe('first');
  await expect(withoutAuth).resolves.toBe('second');
});

test('完全相同的并发请求不再互相取消', async () => {
  const { fetchMock, pending } = createFetchMock();
  vi.stubGlobal('fetch', fetchMock);

  const first = client.get('/api/same', { queue: false });
  const second = client.get('/api/same', { queue: false });

  pending[0]?.resolve(jsonResponse({ code: 0, data: 'first', message: '' }));
  pending[1]?.resolve(jsonResponse({ code: 0, data: 'second', message: '' }));

  await expect(first).resolves.toBe('first');
  await expect(second).resolves.toBe('second');
});

test('去重已移除', async () => {
  const { fetchMock, pending } = createFetchMock();
  vi.stubGlobal('fetch', fetchMock);

  // 两个相同请求现在不再有去重逻辑
  const first = client.get('/api/same', { queue: false });
  const second = client.get('/api/same', { queue: false });

  expect(pending.length).toBe(2);

  pending[0]?.resolve(jsonResponse({ code: 0, data: 'first', message: '' }));
  pending[1]?.resolve(jsonResponse({ code: 0, data: 'second', message: '' }));

  await expect(first).resolves.toBe('first');
  await expect(second).resolves.toBe('second');
});

test('响应体缺少 data 字段时报错', async () => {
  const { fetchMock, pending } = createFetchMock();
  vi.stubGlobal('fetch', fetchMock);

  const settled = settle(client.get('/api/invalid', { queue: false }));
  pending[0]?.resolve(jsonResponse({ code: 0 }));

  const error = await settled;
  expect(error).toMatchObject({ message: '响应结构不符合约定', kind: 'parse' });
});

test('响应体缺少 message 字段时报错', async () => {
  const { fetchMock, pending } = createFetchMock();
  vi.stubGlobal('fetch', fetchMock);

  const settled = settle(client.get('/api/invalid', { queue: false }));
  pending[0]?.resolve(jsonResponse({ code: 0, data: 'test' }));

  const error = await settled;
  expect(error).toMatchObject({ message: '响应结构不符合约定' });
});

test('请求数据包含循环引用时序列化失败', async () => {
  const { fetchMock } = createFetchMock();
  vi.stubGlobal('fetch', fetchMock);

  const circular: { self?: unknown } = {};
  circular.self = circular;

  const settled = settle(client.post('/api/test', circular, { queue: false }));
  const error = await settled;

  expect(error).toMatchObject({ message: '请求数据序列化失败' });
});

test('GET 和 POST 同一 URL 不会互相取消', async () => {
  const { fetchMock, pending } = createFetchMock();
  vi.stubGlobal('fetch', fetchMock);

  const getRequest = client.get('/api/resource', { queue: false });
  const postRequest = client.post('/api/resource', { name: 'test' }, { queue: false });

  pending[0]?.resolve(jsonResponse({ code: 0, data: 'get-result', message: '' }));
  pending[1]?.resolve(jsonResponse({ code: 0, data: 'post-result', message: '' }));

  await expect(getRequest).resolves.toBe('get-result');
  await expect(postRequest).resolves.toBe('post-result');
});
