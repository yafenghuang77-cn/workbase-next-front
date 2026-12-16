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
        kind: 'http',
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
  const controller = new AbortController();
  const signal = config.signal
    ? AbortSignal.any([config.signal, controller.signal])
    : controller.signal;
  const timer = setTimeout(() => controller.abort(new TimeoutError()), config.timeout ?? 30000);
  try {
    return await run(signal);
  } finally {
    clearTimeout(timer);
  }
}
