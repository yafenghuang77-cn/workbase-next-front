import type { RequestConfig, RequestMonitor } from '@/models/http';
import { HttpError, TimeoutError } from '@/models/http';

export function requestErrorContext(config: RequestConfig, monitor: RequestMonitor) {
  return {
    url: monitor.url,
    method: monitor.method,
    requestId: monitor.requestId,
    ...(config.skipErrorNotify !== undefined && { skipErrorNotify: config.skipErrorNotify }),
  };
}

export function prepareRequest(
  config: RequestConfig,
  monitor: RequestMonitor,
  headers: Headers,
  signal: AbortSignal,
): RequestInit {
  const {
    data,
    cache,
    credentials,
    integrity,
    keepalive,
    mode,
    priority,
    redirect,
    referrer,
    referrerPolicy,
  } = config;
  const init: RequestInit = {
    method: monitor.method,
    headers,
    signal,
    ...(cache !== undefined && { cache }),
    ...(credentials !== undefined && { credentials }),
    ...(integrity !== undefined && { integrity }),
    ...(keepalive !== undefined && { keepalive }),
    ...(mode !== undefined && { mode }),
    ...(priority !== undefined && { priority }),
    ...(redirect !== undefined && { redirect }),
    ...(referrer !== undefined && { referrer }),
    ...(referrerPolicy !== undefined && { referrerPolicy }),
  };
  if (data === undefined) return init;
  if (data instanceof FormData) {
    // multipart 边界必须与浏览器编码的正文一致。
    headers.delete('content-type');
    init.body = data;
  } else if (data instanceof Blob || data instanceof URLSearchParams || typeof data === 'string') {
    init.body = data;
  } else {
    if (!headers.has('content-type')) headers.set('content-type', 'application/json');
    try {
      init.body = JSON.stringify(data);
    } catch (cause) {
      throw new HttpError('请求数据序列化失败', {
        kind: 'config',
        ...requestErrorContext(config, monitor),
        ...(cause instanceof Error && { cause }),
      });
    }
  }
  return init;
}

export async function withDeadline<T>(
  config: RequestConfig,
  run: (signal: AbortSignal) => Promise<T>,
): Promise<T> {
  const timeout = config.timeout ?? 30000;
  if (!Number.isInteger(timeout) || timeout < 0 || timeout > 2147483647) {
    throw new RangeError('timeout 必须是 0 到 2147483647 之间的整数');
  }
  const controller = new AbortController();
  const external = config.signal;
  // 统一调用方传入的任意取消原因，排队、fetch 和读取正文共享同一信号。
  const cancel = () => {
    const reason: unknown = external?.reason;
    controller.abort(
      reason instanceof Error && (reason.name === 'TimeoutError' || reason.name === 'AbortError')
        ? reason
        : undefined,
    );
  };
  if (external?.aborted) cancel();
  else external?.addEventListener('abort', cancel, { once: true });
  const timer =
    timeout === 0 ? undefined : setTimeout(() => controller.abort(new TimeoutError()), timeout);
  try {
    controller.signal.throwIfAborted();
    return await run(controller.signal);
  } finally {
    clearTimeout(timer);
    external?.removeEventListener('abort', cancel);
  }
}
