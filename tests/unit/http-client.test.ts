import { afterEach, expect, test, vi } from 'vitest';

import type { RequestMonitor } from '@/models/http';
import { HttpError } from '@/models/http';

const loggerMocks = vi.hoisted(() => ({
  logRequest: vi.fn<(monitor: RequestMonitor, headers?: Record<string, string>) => void>(),
  logResponse: vi.fn<(monitor: RequestMonitor, status: number) => void>(),
  logError: vi.fn<(monitor: RequestMonitor, error: Error) => void>(),
}));

vi.mock('@/utils/http/logger', () => loggerMocks);

import { HttpClient } from '@/utils/http/client';
import { deduplicationManager } from '@/utils/http/deduplication';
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

test('请求超时触发 timeout 事件，不触发 cancel 事件', async () => {
  vi.useFakeTimers();
  const { fetchMock } = createFetchMock();
  vi.stubGlobal('fetch', fetchMock);

  const onTimeout = listen(
    (callback) => httpEvents.onTimeout(callback),
    (callback) => httpEvents.offTimeout(callback),
  );
  const onCancel = listen(
    (callback) => httpEvents.onCancel(callback),
    (callback) => httpEvents.offCancel(callback),
  );
  const onError = listen(
    (callback) => httpEvents.onError(callback),
    (callback) => httpEvents.offError(callback),
  );
  disposers.push(onTimeout.dispose, onCancel.dispose, onError.dispose);

  const settled = settle(client.get('/api/slow', { deduplicate: false }));
  await vi.advanceTimersByTimeAsync(30000);

  expect(await settled).toBeInstanceOf(HttpError);
  expect(onTimeout.callback).toHaveBeenCalledTimes(1);
  expect(onCancel.callback).not.toHaveBeenCalled();
  expect(onError.callback).toHaveBeenCalledTimes(1);
  expect(onError.callback.mock.calls[0]?.[0]).toMatchObject({ message: '请求超时' });
});

test('超时错误路径同样记录请求耗时', async () => {
  vi.useFakeTimers();
  const { fetchMock } = createFetchMock();
  vi.stubGlobal('fetch', fetchMock);

  const settled = settle(client.get('/api/slow', { deduplicate: false }));
  await vi.advanceTimersByTimeAsync(30000);
  expect(await settled).toBeInstanceOf(HttpError);

  const monitor = loggerMocks.logError.mock.calls[0]?.[0];
  expect(monitor).toMatchObject({ method: 'GET', url: '/api/slow' });
  expect(typeof monitor?.duration).toBe('number');
  expect(monitor?.success).toBe(false);
});

test('用户主动取消触发 cancel 事件，不触发 timeout 事件', async () => {
  const { fetchMock } = createFetchMock();
  vi.stubGlobal('fetch', fetchMock);

  const onTimeout = listen(
    (callback) => httpEvents.onTimeout(callback),
    (callback) => httpEvents.offTimeout(callback),
  );
  const onCancel = listen(
    (callback) => httpEvents.onCancel(callback),
    (callback) => httpEvents.offCancel(callback),
  );
  disposers.push(onTimeout.dispose, onCancel.dispose);

  const controller = new AbortController();
  const settled = settle(
    client.get('/api/slow', { deduplicate: false, signal: controller.signal }),
  );
  controller.abort();

  expect(await settled).toMatchObject({ name: 'AbortError' });
  expect(onCancel.callback).toHaveBeenCalledTimes(1);
  expect(onTimeout.callback).not.toHaveBeenCalled();
});

test('成功响应记录真实的请求耗时', async () => {
  const { fetchMock, pending } = createFetchMock();
  vi.stubGlobal('fetch', fetchMock);

  const promise = client.get<{ id: number }>('/api/ok', { deduplicate: false });
  pending[0]?.resolve(jsonResponse({ code: 0, data: { id: 1 }, message: '' }));

  await expect(promise).resolves.toEqual({ id: 1 });

  expect(loggerMocks.logRequest).toHaveBeenCalledTimes(1);
  const [monitor, status] = loggerMocks.logResponse.mock.calls[0] ?? [];
  expect(status).toBe(200);
  expect(typeof monitor?.duration).toBe('number');
  expect(monitor?.success).toBe(true);
});

test('401 响应触发 unauthorized 事件并抛出带状态码的错误', async () => {
  const { fetchMock, pending } = createFetchMock();
  vi.stubGlobal('fetch', fetchMock);

  const onUnauthorized = listen(
    (callback) => httpEvents.onUnauthorized(callback),
    (callback) => httpEvents.offUnauthorized(callback),
  );
  disposers.push(onUnauthorized.dispose);

  const settled = settle(client.get('/api/private', { deduplicate: false }));
  pending[0]?.resolve(jsonResponse({}, 401));

  expect(await settled).toMatchObject({ status: 401 });
  expect(onUnauthorized.callback).toHaveBeenCalledTimes(1);
});

test('认证状态不同的并发请求不会互相取消', async () => {
  const { fetchMock, pending } = createFetchMock();
  vi.stubGlobal('fetch', fetchMock);

  const withAuth = client.get('/api/shared', { skipAuth: false });
  const withoutAuth = client.get('/api/shared', { skipAuth: true });

  pending[0]?.resolve(jsonResponse({ code: 0, data: 'first', message: '' }));
  pending[1]?.resolve(jsonResponse({ code: 0, data: 'second', message: '' }));

  await expect(withAuth).resolves.toBe('first');
  await expect(withoutAuth).resolves.toBe('second');
});

test('完全相同的并发请求会取消前一个', async () => {
  const { fetchMock, pending } = createFetchMock();
  vi.stubGlobal('fetch', fetchMock);

  const onCancel = listen(
    (callback) => httpEvents.onCancel(callback),
    (callback) => httpEvents.offCancel(callback),
  );
  disposers.push(onCancel.dispose);

  const firstSettled = settle(client.get('/api/same'));
  const second = client.get('/api/same');

  expect(await firstSettled).toMatchObject({ name: 'AbortError' });
  pending[1]?.resolve(jsonResponse({ code: 0, data: 'second', message: '' }));
  await expect(second).resolves.toBe('second');

  expect(onCancel.callback).toHaveBeenCalledTimes(1);
});

test('被取消的旧请求不会清除新请求的去重记录', async () => {
  const { fetchMock, pending } = createFetchMock();
  vi.stubGlobal('fetch', fetchMock);

  // A 发起后被 B 取消，B 的记录必须保留
  const firstSettled = settle(client.get('/api/same'));
  const secondSettled = settle(client.get('/api/same'));
  expect(await firstSettled).toMatchObject({ name: 'AbortError' });
  expect(deduplicationManager.getPendingCount()).toBe(1);

  // C 应取消 B，说明 B 的记录仍在
  const third = client.get('/api/same');
  expect(await secondSettled).toMatchObject({ name: 'AbortError' });

  pending[2]?.resolve(jsonResponse({ code: 0, data: 'third', message: '' }));
  await expect(third).resolves.toBe('third');
  expect(deduplicationManager.getPendingCount()).toBe(0);
});

test('响应体缺少 data 字段时报错', async () => {
  const { fetchMock, pending } = createFetchMock();
  vi.stubGlobal('fetch', fetchMock);

  const onError = listen(
    (callback) => httpEvents.onError(callback),
    (callback) => httpEvents.offError(callback),
  );
  disposers.push(onError.dispose);

  const settled = settle(client.get('/api/invalid', { deduplicate: false }));
  pending[0]?.resolve(jsonResponse({ code: 0 }));

  const error = await settled;
  expect(error).toMatchObject({ message: '响应结构不符合约定' });
  expect(onError.callback).toHaveBeenCalled();
});

test('响应体缺少 message 字段时报错', async () => {
  const { fetchMock, pending } = createFetchMock();
  vi.stubGlobal('fetch', fetchMock);

  const settled = settle(client.get('/api/invalid', { deduplicate: false }));
  pending[0]?.resolve(jsonResponse({ code: 0, data: 'test' }));

  const error = await settled;
  expect(error).toMatchObject({ message: '响应结构不符合约定' });
});

test('请求数据包含循环引用时序列化失败', async () => {
  const { fetchMock } = createFetchMock();
  vi.stubGlobal('fetch', fetchMock);

  const onError = listen(
    (callback) => httpEvents.onError(callback),
    (callback) => httpEvents.offError(callback),
  );
  disposers.push(onError.dispose);

  const circular: { self?: unknown } = {};
  circular.self = circular;

  const settled = settle(client.post('/api/test', circular, { deduplicate: false }));
  const error = await settled;

  expect(error).toMatchObject({ message: '请求数据序列化失败' });
  expect(onError.callback).toHaveBeenCalled();
});

test('GET 和 POST 同一 URL 不会互相取消', async () => {
  const { fetchMock, pending } = createFetchMock();
  vi.stubGlobal('fetch', fetchMock);

  const getRequest = client.get('/api/resource');
  const postRequest = client.post('/api/resource', { name: 'test' });

  pending[0]?.resolve(jsonResponse({ code: 0, data: 'get-result', message: '' }));
  pending[1]?.resolve(jsonResponse({ code: 0, data: 'post-result', message: '' }));

  await expect(getRequest).resolves.toBe('get-result');
  await expect(postRequest).resolves.toBe('post-result');
});
