/**
 * HTTP 客户端（单例模式）
 * 基于 fetch 封装的企业级 HTTP 请求客户端
 */

import type {
  ApiResponse,
  FullOptions,
  JsonOptions,
  RawOptions,
  RawResponses,
  RequestConfig,
  RequestMonitor,
} from '@/models/http';
import { HttpError } from '@/models/http';

import { circuitBreakerManager, CircuitOpenError } from './circuit-breaker';
import { addCsrfToken } from './csrf';
import {
  isCancelError,
  isNetworkError,
  isTimeoutError,
  isTransientError,
  toRequestError,
} from './error';
import { httpEvents } from './events';
import { getGlobalHeaders, mergeHeaders } from './headers';
import { emitHttpLog } from './logger';
import { createRequestMonitor, finishRequestMonitor } from './monitor';
import { enqueueRequest } from './queue';
import { isApiResponse, readErrorDetails, resolveApiResponse } from './response';
import { getRequestScope } from './scope';
import { tokenManager } from './token';
import { prepareRequest, requestErrorContext, withDeadline } from './transport';

/**
 * 单次请求的可选配置（不含 url 和 method）
 */
export type RequestOptions = Omit<RequestConfig, 'url' | 'method'>;

export type GetOptions = Omit<RequestOptions, 'data'> & { data?: never };
type Input = RequestConfig &
  (
    | { method?: 'GET'; data?: never }
    | { method: Exclude<RequestConfig['method'], 'GET' | undefined> }
  );

/**
 * HTTP 客户端类
 */
export class HttpClient {
  private static instance: HttpClient | undefined;
  private readonly baseURL: string;
  private readonly trustedOrigins: string[];

  private constructor() {
    const browser = typeof window !== 'undefined';
    const base = browser ? process.env['NEXT_PUBLIC_API_BASE_URL'] : process.env['API_BASE_URL'];
    this.baseURL = base ?? '';
    const origins = browser
      ? process.env['NEXT_PUBLIC_TRUSTED_API_ORIGINS']
      : process.env['TRUSTED_API_ORIGINS'];
    this.trustedOrigins = (origins ?? '').split(',').flatMap((item) => {
      const url = URL.parse(item.trim());
      // 只接受完整的源，避免把带路径或凭据的地址扩大为整站授权。
      return url && url.href === `${url.origin}/` ? [url.origin] : [];
    });
  }

  /**
   * 获取单例实例
   */
  public static getInstance(): HttpClient {
    HttpClient.instance ??= new HttpClient();
    return HttpClient.instance;
  }

  /**
   * 构建完整 URL
   */
  private buildURL(url: string, params?: Record<string, string | number | boolean>): string {
    let fullUrl: string;

    if (/^https?:\/\//i.test(url)) {
      fullUrl = url;
    } else {
      if (!this.baseURL && typeof window === 'undefined') {
        throw new Error('服务端请求必须配置 API_BASE_URL 或使用绝对 URL');
      }
      fullUrl =
        this.baseURL && url && !url.startsWith('?') && !url.startsWith('#')
          ? `${this.baseURL.replace(/\/+$/, '')}/${url.replace(/^\/+/, '')}`
          : `${this.baseURL}${url}`;
    }

    // 拼接查询参数
    if (params && Object.keys(params).length > 0) {
      const urlObj = new URL(
        fullUrl,
        typeof window !== 'undefined' ? window.location.href : 'http://localhost',
      );
      Object.entries(params).forEach(([key, value]) => {
        urlObj.searchParams.set(key, String(value));
      });
      fullUrl = urlObj.toString();
    }

    return fullUrl;
  }

  /**
   * 判断目标源是否可信
   * 可信源会自动注入 Token、全局头和 CSRF 头
   * 可信范围：当前站点源、配置的 API 地址的源、TRUSTED_API_ORIGINS
   */
  private isTrustedOrigin(targetUrl: string): boolean {
    try {
      const target = new URL(
        targetUrl,
        typeof window !== 'undefined' ? window.location.href : 'http://localhost',
      );
      // 非 HTTP(S) 地址不能携带全局凭据。
      if (target.protocol !== 'https:' && target.protocol !== 'http:') return false;
      const targetOrigin = target.origin;

      // 当前站点源（浏览器环境）
      if (typeof window !== 'undefined' && targetOrigin === window.location.origin) {
        return true;
      }

      // 配置的 API 地址的源
      if (this.baseURL) {
        const baseOrigin = new URL(this.baseURL).origin;
        if (targetOrigin === baseOrigin) {
          return true;
        }
      }

      // 配置的可信源列表
      return this.trustedOrigins.includes(targetOrigin);
    } catch {
      return false;
    }
  }

  /**
   * 构建请求头
   */
  private buildHeaders(url: string, config?: RequestConfig): Headers {
    const headers: Record<string, string> = {};
    const isTrusted = this.isTrustedOrigin(url);

    // 仅对可信源自动注入环境、版本、语言
    if (isTrusted) {
      if (typeof process !== 'undefined' && process.env.NODE_ENV) {
        headers['X-Environment'] = process.env.NODE_ENV;
      }

      if (typeof process !== 'undefined' && process.env['npm_package_version']) {
        headers['X-App-Version'] = process.env['npm_package_version'];
      }

      if (typeof window !== 'undefined' && document.documentElement.lang) {
        headers['Accept-Language'] = document.documentElement.lang;
      }

      // 添加 Token（服务端不从单例取）
      if (!config?.skipAuth) {
        if (typeof window !== 'undefined' && tokenManager.hasToken()) {
          const authHeader = tokenManager.getAuthHeader();
          const headerName = tokenManager.getHeaderName();
          if (authHeader) {
            headers[headerName] = authHeader;
          }
        }
      }

      addCsrfToken(headers, config?.method ?? 'GET');
    }
    const global = isTrusted && typeof window !== 'undefined' ? getGlobalHeaders() : undefined;
    return new Headers(mergeHeaders(headers, global, config?.headers));
  }

  private async handleResponse(
    response: Response,
    config: RequestConfig,
    monitor: RequestMonitor,
    onBody: (body: unknown) => void,
  ): Promise<unknown> {
    const responseType = config.responseType ?? 'json';

    // 检查 HTTP 状态
    if (!response.ok) {
      const details = await readErrorDetails(response);
      finishRequestMonitor(monitor, response.status, false);

      const error = new HttpError(
        details.message ?? `HTTP ${response.status}: ${response.statusText}`,
        {
          kind: 'http',
          ...(details.code !== undefined && { code: details.code }),
          ...requestErrorContext(config, monitor),
          status: response.status,
        },
      );
      if (response.status === 401) {
        httpEvents.emit('unauthorized', undefined);
      } else if (response.status === 403) {
        httpEvents.emit('forbidden', undefined);
      }

      throw error;
    }

    // 204 无内容
    if (response.status === 204 || responseType === 'none') {
      onBody(undefined);
      finishRequestMonitor(monitor, response.status, true);
      return undefined;
    }

    // 按 responseType 解析正文
    let body: unknown;
    try {
      switch (responseType) {
        case 'text':
          body = await response.text();
          break;
        case 'blob':
          body = await response.blob();
          break;
        case 'arrayBuffer':
          body = await response.arrayBuffer();
          break;
        case 'json':
          body = await response.json();
      }
    } catch (error) {
      finishRequestMonitor(monitor, response.status, false);
      if (
        error instanceof Error &&
        (isCancelError(error) ||
          isTimeoutError(error) ||
          (!(error instanceof SyntaxError) && isNetworkError(error)))
      ) {
        throw error;
      }
      throw new HttpError('响应内容解析失败', {
        kind: 'parse',
        ...requestErrorContext(config, monitor),
        status: response.status,
        ...(error instanceof Error && { cause: error }),
      });
    }
    onBody(body);
    try {
      if (responseType === 'json') {
        if (!isApiResponse(body))
          throw new HttpError('响应结构不符合约定', {
            kind: 'parse',
            ...requestErrorContext(config, monitor),
            status: response.status,
          });
        body = resolveApiResponse(body, {
          config,
          url: monitor.url,
          requestId: monitor.requestId,
          status: response.status,
        });
      }
      finishRequestMonitor(monitor, response.status, true);
      return body;
    } catch (error) {
      finishRequestMonitor(monitor, response.status, false);
      throw error;
    }
  }

  /**
   * 标准化熔断键：方法 + 源 + 路径，只替换整段为纯数字或 UUID 的路径段
   * GET https://api.example.com/users/123 → GET https://api.example.com/users/:id
   * GET /reports/7days → GET /reports/7days
   */
  private normalizeBreakerKey(url: string, method: string): string {
    try {
      const parsed = new URL(url, typeof window === 'undefined' ? undefined : window.location.href);
      const origin = parsed.origin;
      const path = parsed.pathname;

      // 替换整段为纯数字或 UUID 的路径段
      const normalized = path.replace(
        /\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|\d+)(?=\/|$)/gi,
        '/:id',
      );

      return `${method} ${origin}${normalized}`;
    } catch {
      return `${method} ${url}`;
    }
  }

  /**
   * 发送请求：熔断保护
   */
  private async send(
    url: string,
    fetchOptions: RequestInit,
    headers: Record<string, string>,
    config: RequestConfig,
    monitor: RequestMonitor,
  ): Promise<unknown> {
    // 熔断器按标准化接口维度统计
    const enableCircuitBreaker = config.circuitBreaker !== false;
    if (enableCircuitBreaker) {
      const breakerKey = this.normalizeBreakerKey(url, fetchOptions.method ?? 'GET');
      const breaker = circuitBreakerManager.getBreaker(breakerKey, {
        isFailure: isTransientError,
      });

      try {
        return await breaker.execute(() =>
          this.fetchWithLog(url, fetchOptions, headers, config, monitor),
        );
      } catch (error) {
        if (error instanceof CircuitOpenError) {
          const circuitError = new HttpError('服务暂时不可用，请稍后重试', {
            kind: 'circuit',
            ...requestErrorContext(config, monitor),
          });
          finishRequestMonitor(monitor, 0, false);
          throw circuitError;
        }
        throw error;
      }
    } else {
      return this.fetchWithLog(url, fetchOptions, headers, config, monitor);
    }
  }

  /**
   * 执行单次请求并输出日志
   */
  private async fetchWithLog(
    url: string,
    fetchOptions: RequestInit,
    headers: Record<string, string>,
    config: RequestConfig,
    monitor: RequestMonitor,
  ): Promise<unknown> {
    let response: Response | undefined;
    let responseBody: unknown;
    let error: HttpError | undefined;
    let isCancelled = false;

    try {
      response = await fetch(url, fetchOptions);
      const result = await this.handleResponse(response, config, monitor, (body) => {
        responseBody = body;
      });

      return result;
    } catch (err) {
      // 正文读取器可能丢弃超时原因，只抛出通用 AbortError。
      const signal = fetchOptions.signal;
      const interrupted = signal?.aborted && (!(err instanceof HttpError) || err.kind === 'parse');
      const failure: unknown = interrupted ? signal.reason : err;
      const converted = toRequestError(failure, requestErrorContext(config, monitor));
      if (converted instanceof HttpError) {
        error = converted;
      } else {
        isCancelled = true;
      }

      throw converted;
    } finally {
      // 统一输出日志
      try {
        emitHttpLog(monitor, {
          requestHeaders: headers,
          requestBody: config.data,
          requestParams: config.params,
          ...(response && { responseStatus: response.status }),
          ...(response?.headers && { responseHeaders: Object.fromEntries(response.headers) }),
          responseBody,
          ...(error && { error }),
          cancelled: isCancelled,
        });
      } catch {
        // 日志系统故障不能覆盖原始响应或请求错误。
      }
    }
  }

  /**
   * 通用请求方法
   *
   * 配置 fullResponse: true 时返回完整响应，否则只返回 data
   */
  public request<R extends keyof RawResponses>(
    config: Input & RawOptions<R>,
  ): Promise<RawResponses[R] | undefined>;
  public request<T = unknown>(config: Input & FullOptions): Promise<ApiResponse<T> | undefined>;
  public request<T = unknown>(config: Input & JsonOptions): Promise<T | undefined>;
  public request<T = unknown>(
    config: Input & { responseType?: 'json' },
  ): Promise<T | ApiResponse<T> | undefined>;
  public request(
    config: Input & (RawOptions<keyof RawResponses> | { responseType?: 'json' }),
  ): Promise<unknown>;
  public request(config: Input): Promise<unknown> {
    return this.execute(config);
  }

  // QueryProvider 在重试结束后统一通知，单次尝试不提前发出提示。
  public requestForQuery(config: Input): Promise<unknown> {
    return this.execute(config, false);
  }

  private async execute(config: RequestConfig, notify = true): Promise<unknown> {
    const method = config.method ?? 'GET';
    const monitor = createRequestMonitor(config.url ?? '', method);
    const scope = getRequestScope();
    let prepared = false;
    try {
      if (method === 'GET' && config.data !== undefined)
        throw new Error('GET 请求不能使用 data，请改用 params');
      const url = this.buildURL(config.url ?? '', config.params);
      const target = new URL(url, typeof window === 'undefined' ? undefined : window.location.href);
      if (!['https:', 'http:'].includes(target.protocol) || target.username || target.password)
        throw new Error('请求地址无效');
      monitor.url = url;
      const headers = this.buildHeaders(url, config);
      headers.set('X-Request-ID', monitor.requestId);
      return await withDeadline(config, (signal) => {
        const init = prepareRequest(config, monitor, headers, signal);
        prepared = true;
        const run = () => {
          // 排队期间身份可能切换，不能使用新 Cookie 发送旧操作。
          if (typeof window !== 'undefined' && scope !== getRequestScope()) {
            throw new DOMException('身份已切换', 'AbortError');
          }
          return this.send(url, init, Object.fromEntries(headers), config, monitor);
        };
        return config.queue === false
          ? run()
          : enqueueRequest(url, run, config.queuePriority ?? 0, signal);
      });
    } catch (error) {
      finishRequestMonitor(monitor, 0, false);
      const context = requestErrorContext(config, monitor);
      const invalid =
        !prepared &&
        !(error instanceof HttpError) &&
        !(error instanceof Error && (isCancelError(error) || isTimeoutError(error)));
      const failure = invalid
        ? new HttpError('请求配置无效', {
            kind: 'config',
            ...context,
            ...(error instanceof Error && { cause: error }),
          })
        : toRequestError(error, context);
      if (notify && !config.skipErrorNotify && !isCancelError(failure))
        httpEvents.emit('error', failure);
      throw failure;
    }
  }

  public readonly get = createReadMethod<GetOptions>((config) =>
    this.execute({ ...config, method: 'GET' }),
  );
  public readonly delete = createReadMethod<RequestOptions>((config) =>
    this.execute({ ...config, method: 'DELETE' }),
  );
  public readonly post = createWriteMethod((config) => this.execute({ ...config, method: 'POST' }));
  public readonly put = createWriteMethod((config) => this.execute({ ...config, method: 'PUT' }));
  public readonly patch = createWriteMethod((config) =>
    this.execute({ ...config, method: 'PATCH' }),
  );

  /**
   * 重置单例（仅用于测试）
   */
  public static resetInstance(): void {
    HttpClient.instance = undefined;
  }
}

function createReadMethod<O extends RequestOptions>(
  run: (config: RequestConfig) => Promise<unknown>,
) {
  function call<R extends keyof RawResponses>(
    url: string,
    config: O & RawOptions<R>,
  ): Promise<RawResponses[R] | undefined>;
  function call<T = unknown>(
    url: string,
    config: O & FullOptions,
  ): Promise<ApiResponse<T> | undefined>;
  function call<T = unknown>(url: string, config?: O & JsonOptions): Promise<T | undefined>;
  function call<T = unknown>(
    url: string,
    config: O & { responseType?: 'json' },
  ): Promise<T | ApiResponse<T> | undefined>;
  function call(url: string, config?: O): Promise<unknown> {
    return run({ ...config, url });
  }
  return call;
}

function createWriteMethod(run: (config: RequestConfig) => Promise<unknown>) {
  function call<R extends keyof RawResponses>(
    url: string,
    data: unknown,
    config: RequestOptions & RawOptions<R>,
  ): Promise<RawResponses[R] | undefined>;
  function call<T = unknown>(
    url: string,
    data: unknown,
    config: RequestOptions & FullOptions,
  ): Promise<ApiResponse<T> | undefined>;
  function call<T = unknown>(
    url: string,
    data?: unknown,
    config?: RequestOptions & JsonOptions,
  ): Promise<T | undefined>;
  function call<T = unknown>(
    url: string,
    data: unknown,
    config: RequestOptions & { responseType?: 'json' },
  ): Promise<T | ApiResponse<T> | undefined>;
  function call(url: string, data?: unknown, config?: RequestOptions): Promise<unknown> {
    return run({ ...config, url, data });
  }
  return call;
}

const client = HttpClient.getInstance();
export const request = client.request.bind(client);
export const requestForQuery = client.requestForQuery.bind(client);
export const { get, post, put, patch, delete: del } = client;
