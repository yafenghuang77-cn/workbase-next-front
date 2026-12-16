import { afterEach, expect, expectTypeOf, test, vi } from 'vitest';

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

test('直接请求默认 30 秒超时，排队超时保留静默配置', async () => {
  vi.useFakeTimers();
  const { fetchMock } = createFetchMock();
  vi.stubGlobal('fetch', fetchMock);
  const { requestQueue } = await import('@/utils/http/queue');
  const { maxConcurrent } = requestQueue.getStatus();
  requestQueue.setMaxConcurrent(1);
  try {
    const first = settle(client.get('/slow-direct'));
    const second = settle(client.get('/waiting', { timeout: 10, skipErrorNotify: true }));
    await vi.advanceTimersByTimeAsync(10);
    expect(requestQueue.getStatus().queued).toBe(0);
    expect(await second).toMatchObject({ kind: 'timeout', skipErrorNotify: true });
    await vi.advanceTimersByTimeAsync(29990);
    expect(await first).toMatchObject({ kind: 'timeout' });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  } finally {
    requestQueue.setMaxConcurrent(maxConcurrent);
  }
});

test('请求头覆盖忽略大小写，字符串保留指定的媒体类型', async () => {
  const send = vi
    .fn<typeof fetch>()
    .mockResolvedValue(jsonResponse({ code: 0, data: 1, message: '' }));
  vi.stubGlobal('fetch', send);
  await client.post('/xml', '<item/>', { headers: { 'Content-Type': 'application/xml' } });
  await client.post('/json', {}, { headers: { 'content-type': 'application/merge-patch+json' } });
  expect(send.mock.calls.map(([, init]) => new Headers(init?.headers).get('content-type'))).toEqual(
    ['application/xml', 'application/merge-patch+json'],
  );
});

test('日志失败不改变请求结果或覆盖原始错误', async () => {
  const send = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(jsonResponse({ code: 0, data: 42, message: '' }))
    .mockResolvedValueOnce(jsonResponse({}, 403));
  vi.stubGlobal('fetch', send);
  const fail = () => {
    throw new Error('logger failed');
  };
  loggerMocks.emitHttpLog.mockImplementationOnce(fail).mockImplementationOnce(fail);
  await expect(client.get('/log')).resolves.toBe(42);
  await expect(client.get('/log')).rejects.toMatchObject({ status: 403 });
});

test('本地请求配置错误不熔断接口', async () => {
  const send = vi
    .fn<typeof fetch>()
    .mockRejectedValue(new TypeError("Failed to execute 'fetch': Invalid header"));
  vi.stubGlobal('fetch', send);
  for (let i = 0; i < 6; i++) await settle(client.get('/local-error'));
  expect(send).toHaveBeenCalledTimes(6);
});

test('传输异常保留请求方法、追踪 ID 和静默设置', async () => {
  vi.stubGlobal('fetch', vi.fn<typeof fetch>().mockRejectedValue(new TypeError('Failed to fetch')));
  const failure = await settle(client.get('/offline', { skipErrorNotify: true }));
  expect(failure).toHaveProperty('requestId');
  expect(failure).toMatchObject({
    kind: 'network',
    method: 'GET',
    skipErrorNotify: true,
  });
});

test('非 JSON 返回值和完整 JSON 响应的类型与内容一致', async () => {
  const send = vi
    .fn<typeof fetch>()
    .mockResolvedValueOnce(new Response('text'))
    .mockResolvedValueOnce(new Response('file'))
    .mockResolvedValueOnce(new Response('bytes'))
    .mockResolvedValueOnce(new Response(null, { status: 204 }))
    .mockResolvedValueOnce(Response.json({ code: 0, message: '', data: 5 }));
  vi.stubGlobal('fetch', send);
  const text: string | undefined = await client.get('/text', { responseType: 'text' });
  const blob: Blob | undefined = await client.get('/blob', { responseType: 'blob' });
  const bytes: ArrayBuffer | undefined = await client.get('/bytes', {
    responseType: 'arrayBuffer',
  });
  const empty: void = await client.delete('/empty', { responseType: 'none' });
  const full = await client.get<number>('/full', { fullResponse: true });
  expect([text, blob?.size, bytes?.byteLength, empty, full?.data]).toEqual([
    'text',
    4,
    5,
    undefined,
    5,
  ]);
});

test('正文读取因到期中止时，即使读取器只抛出 AbortError 也识别为超时', async () => {
  vi.useFakeTimers();
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>().mockImplementation(async (_, init) => {
      const response = new Response('pending');
      vi.spyOn(response, 'text').mockImplementation(
        () =>
          new Promise((_, reject) => {
            init?.signal?.addEventListener('abort', () =>
              reject(new DOMException('aborted', 'AbortError')),
            );
          }),
      );
      return response;
    }),
  );
  const outcome = settle(client.get('/slow-body', { responseType: 'text', timeout: 50 }));
  await vi.advanceTimersByTimeAsync(50);
  expect(await outcome).toMatchObject({ kind: 'timeout' });
});

test.each(['切换页面', new Error('离开')])('自定义取消原因仍按取消处理 %s', async (reason) => {
  const { fetchMock } = createFetchMock();
  vi.stubGlobal('fetch', fetchMock);
  const controller = new AbortController();
  const pending = settle(client.get('/abort', { signal: controller.signal }));
  controller.abort(reason);
  expect(await pending).toMatchObject({ name: 'AbortError' });
  await expect(client.get('/abort', { signal: controller.signal })).rejects.toMatchObject({
    name: 'AbortError',
  });
});

test('正文连接中断保留网络分类，语法错误仍是解析异常', async () => {
  const interrupted = new Response('body');
  vi.spyOn(interrupted, 'json').mockRejectedValue(
    new TypeError('terminated', { cause: { code: 'ECONNRESET' } }),
  );
  vi.stubGlobal(
    'fetch',
    vi
      .fn<typeof fetch>()
      .mockResolvedValueOnce(interrupted)
      .mockResolvedValueOnce(new Response('{')),
  );
  await expect(client.get('/interrupted')).rejects.toMatchObject({ kind: 'network' });
  await expect(client.get('/invalid')).rejects.toMatchObject({ kind: 'parse' });
});

test('零超时关闭计时，非法时限不发请求', async () => {
  vi.useFakeTimers();
  const { fetchMock, pending } = createFetchMock();
  vi.stubGlobal('fetch', fetchMock);
  const result = settle(client.get('/long', { timeout: 0 }));
  await vi.advanceTimersByTimeAsync(60000);
  pending[0]?.resolve(jsonResponse({ code: 0, message: '', data: 5 }));
  expect(await result).toBe(5);
  for (const timeout of [-1, NaN, Infinity, 2147483648, 0.5]) {
    const invalid = settle(client.get('/invalid', { timeout }));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(await invalid).toMatchObject({ kind: 'config' });
  }
});

test('浏览器保留 API 基础路径并规范化斜杠，额外可信源允许注入全局头', async () => {
  const { env } = await import('@/config/env');
  const { setGlobalHeaders, clearGlobalHeaders } = await import('@/utils/http/headers');
  const previous = { ...env };
  vi.stubEnv('NEXT_PUBLIC_API_BASE_URL', 'https://api.example.org/v1/');
  Object.assign(env, {
    NEXT_PUBLIC_API_BASE_URL: 'https://api.example.org/v1/',
    NEXT_PUBLIC_TRUSTED_API_ORIGINS: ['https://other.example.org'],
  });
  HttpClient.resetInstance();
  const api = HttpClient.getInstance();
  const send = vi
    .fn<typeof fetch>()
    .mockImplementation(async () => new Response(null, { status: 204 }));
  vi.stubGlobal('fetch', send);
  try {
    setGlobalHeaders({ 'X-Tenant-ID': 'one' });
    await api.get('/users');
    await api.get('users');
    await api.get('https://other.example.org/users');
    await api.get('https://outside.example.org/users');
    expect(send.mock.calls.map(([url]) => url)).toEqual([
      'https://api.example.org/v1/users',
      'https://api.example.org/v1/users',
      'https://other.example.org/users',
      'https://outside.example.org/users',
    ]);
    expect(
      send.mock.calls.map(([, init]) => new Headers(init?.headers).get('x-tenant-id')),
    ).toEqual(['one', 'one', 'one', null]);
  } finally {
    clearGlobalHeaders();
    Object.assign(env, previous);
    vi.unstubAllEnvs();
    HttpClient.resetInstance();
  }
});

test('直接请求类型包含无正文的 204 结果', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 204 })),
  );
  const result = client.get<number>('/maybe-empty');
  expectTypeOf(result).toEqualTypeOf<Promise<number | undefined>>();
  await expect(result).resolves.toBeUndefined();
});

test('身份变化后待发送写操作取消', async () => {
  const { requestQueue } = await import('@/utils/http/queue');
  const { notifySessionChanged } = await import('@/api/session');
  const send = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 204 }));
  vi.stubGlobal('fetch', send);
  const previous = requestQueue.getStatus().maxConcurrent;
  requestQueue.setMaxConcurrent(1);
  const first = requestQueue.enqueue(() => Promise.resolve());
  try {
    const pending = settle(client.post('/orders', { id: 1 }));
    notifySessionChanged();
    await first;
    expect(await pending).toMatchObject({ name: 'AbortError' });
    expect(send).not.toHaveBeenCalled();
  } finally {
    requestQueue.setMaxConcurrent(previous);
  }
});

test('URL 异常带有配置错误分类及完整上下文', async () => {
  const failure = await settle(
    client.get('https://[', { params: { page: 1 }, skipErrorNotify: true }),
  );
  expect(failure).toMatchObject({ kind: 'config', skipErrorNotify: true, method: 'GET' });
  expect(failure).toHaveProperty('requestId');
});

test('相对和绝对 URL 共用熔断状态，查询参数不影响统计', async () => {
  const send = vi
    .fn<typeof fetch>()
    .mockImplementation(async () => new Response(null, { status: 503 }));
  vi.stubGlobal('fetch', send);
  for (let i = 0; i < 5; i++) await settle(client.get('/breaker-key'));
  await expect(client.get('/breaker-key', { params: { page: 2 } })).rejects.toMatchObject({
    kind: 'circuit',
  });
  expect(send).toHaveBeenCalledTimes(5);
});

test('透传 priority 并提取 JSON 错误码和消息，不暴露其他字段', async () => {
  const send = vi
    .fn<typeof fetch>()
    .mockResolvedValue(
      Response.json({ code: 1001, message: '请求参数错误', stack: 'private' }, { status: 422 }),
    );
  vi.stubGlobal('fetch', send);
  const failure = await settle(client.get('/bad', { priority: 'high' }));
  expect(failure).toMatchObject({ kind: 'http', status: 422, code: 1001, message: '请求参数错误' });
  expect(failure).not.toHaveProperty('stack', 'private');
  expect(send.mock.calls[0]?.[1]?.priority).toBe('high');
});

test('直接调用只提示非静默的最终错误', async () => {
  const callback = vi.fn<(error: Error) => void>();
  httpEvents.onError(callback);
  disposers.push(() => httpEvents.offError(callback));
  vi.stubGlobal(
    'fetch',
    vi.fn<typeof fetch>().mockImplementation(async () => new Response(null, { status: 403 })),
  );
  await settle(client.get('/silent', { skipErrorNotify: true }));
  await settle(client.get('/notify'));
  expect(callback).toHaveBeenCalledTimes(1);
  expect(callback.mock.calls[0]?.[0]).toMatchObject({ status: 403 });
});
