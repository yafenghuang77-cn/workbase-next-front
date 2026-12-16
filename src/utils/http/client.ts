/**
 * HTTP 客户端（单例模式）
 * 基于 fetch 封装的企业级 HTTP 请求客户端
 */

import { env } from '@/config/env';
import type { ApiResponse, RequestConfig, RequestMonitor } from '@/models/http';
import { HttpError } from '@/models/http';

import { circuitBreakerManager, CircuitOpenError } from './circuit-breaker';
import { addCsrfToken } from './csrf';
import { isCancelError, isTimeoutError, toRequestError } from './error';
import { httpEvents } from './events';
import { getGlobalHeaders } from './headers';
import { emitHttpLog } from './logger';
import { createRequestMonitor, finishRequestMonitor } from './monitor';
import { requestQueue } from './queue';
import { isApiResponse, resolveApiResponse } from './response';
import { tokenManager } from './token';

/**
 * 单次请求的可选配置（不含 url 和 method）
 */
export type RequestOptions = Omit<RequestConfig, 'url' | 'method'>;

/**
 * 判断错误是否计入熔断统计
 *
 * 只统计传输层故障：网络错误、超时、5xx。
 * 取消、4xx 和业务错误是调用方或数据本身的问题，不应触发熔断。
 */
function isCircuitFailure(error: unknown): boolean {
  if (error instanceof Error && isCancelError(error)) {
    return false;
  }
  if (error instanceof HttpError) {
    if (error.kind === 'business' || error.kind === 'parse' || error.kind === 'circuit') {
      return false;
    }
    if (error.status !== undefined && error.status >= 400 && error.status < 500) {
      return false;
    }
    return true;
  }
  return true;
}

/**
 * HTTP 客户端类
 */
export class HttpClient {
  private static instance: HttpClient | undefined;
  private baseURL: string;
  private defaultHeaders: Record<string, string>;

  private constructor() {
    // 浏览器用 NEXT_PUBLIC_API_BASE_URL，服务端用 API_BASE_URL
    this.baseURL =
      typeof window !== 'undefined'
        ? process.env['NEXT_PUBLIC_API_BASE_URL'] || ''
        : env.API_BASE_URL || '';

    this.defaultHeaders = {
      'Content-Type': 'application/json',
    };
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

    if (url.startsWith('http://') || url.startsWith('https://')) {
      fullUrl = url;
    } else {
      if (!this.baseURL && typeof window === 'undefined') {
        throw new Error('服务端请求必须配置 API_BASE_URL 或使用绝对 URL');
      }
      fullUrl = `${this.baseURL}${url}`;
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
      const trustedOrigins = env.TRUSTED_API_ORIGINS ?? [];
      return trustedOrigins.includes(targetOrigin);
    } catch {
      return false;
    }
  }

  /**
   * 构建请求头
   */
  private buildHeaders(url: string, config?: RequestConfig): Record<string, string> {
    const headers: Record<string, string> = { ...this.defaultHeaders };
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

      // 合并全局请求头（服务端不使用模块级全局头，避免跨请求共享）
      if (typeof window !== 'undefined') {
        const globalHeaders = getGlobalHeaders();
        Object.assign(headers, globalHeaders);
      }

      // 写操作自动携带 CSRF Token
      addCsrfToken(headers, config?.method ?? 'GET');
    }

    // 调用方显式传的 headers 保留（可信与不可信源都生效）
    if (config?.headers) {
      Object.assign(headers, config.headers);
    }

    return headers;
  }

  /**
   * 创建响应内容无效的错误
   */
  private createInvalidResponseError(
    message: string,
    response: Response,
    monitor: RequestMonitor,
    config: RequestConfig,
    cause?: unknown,
  ): HttpError {
    const options: {
      kind: 'parse';
      status: number;
      url: string;
      requestId: string;
      cause?: Error;
      skipErrorNotify?: boolean;
    } = {
      kind: 'parse',
      status: response.status,
      url: response.url,
      requestId: monitor.requestId,
      ...(cause instanceof Error && { cause }),
    };

    if (config.skipErrorNotify !== undefined) {
      options.skipErrorNotify = config.skipErrorNotify;
    }

    return new HttpError(message, options);
  }

  /**
   * 处理响应
   */
  private async handleResponse<T>(
    response: Response,
    config: RequestConfig,
    monitor: RequestMonitor,
    onBody: (body: unknown) => void,
  ): Promise<T | ApiResponse<T>> {
    const responseType = config.responseType ?? 'json';

    // 检查 HTTP 状态
    if (!response.ok) {
      finishRequestMonitor(monitor, response.status, false);

      const errorOptions: {
        kind: 'http';
        status: number;
        url: string;
        requestId: string;
        skipErrorNotify?: boolean;
      } = {
        kind: 'http',
        status: response.status,
        url: response.url,
        requestId: monitor.requestId,
      };

      if (config.skipErrorNotify !== undefined) {
        errorOptions.skipErrorNotify = config.skipErrorNotify;
      }

      const error = new HttpError(`HTTP ${response.status}: ${response.statusText}`, errorOptions);

      // 触发认证事件（错误通知统一由 Query 出口处理）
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
      return undefined as T;
    }

    // 按 responseType 解析正文
    let body: unknown;
    try {
      if (responseType === 'json') {
        body = await response.json();
      } else if (responseType === 'text') {
        body = await response.text();
        onBody(body);
        finishRequestMonitor(monitor, response.status, true);
        return body as T;
      } else if (responseType === 'blob') {
        body = await response.blob();
        onBody(body);
        finishRequestMonitor(monitor, response.status, true);
        return body as T;
      } else if (responseType === 'arrayBuffer') {
        body = await response.arrayBuffer();
        onBody(body);
        finishRequestMonitor(monitor, response.status, true);
        return body as T;
      } else {
        body = await response.json();
      }
      onBody(body);
    } catch (error) {
      // 读取正文时的取消或超时原样抛出，交给 toRequestError 归类
      if (error instanceof Error && (isCancelError(error) || isTimeoutError(error))) {
        finishRequestMonitor(monitor, response.status, false);
        throw error;
      }

      const parseError = this.createInvalidResponseError(
        '响应不是有效的 JSON',
        response,
        monitor,
        config,
        error,
      );
      finishRequestMonitor(monitor, response.status, false);
      throw parseError;
    }

    // 校验 JSON 响应结构
    if (responseType === 'json') {
      if (!isApiResponse<T>(body)) {
        const structError = this.createInvalidResponseError(
          '响应结构不符合约定',
          response,
          monitor,
          config,
        );
        finishRequestMonitor(monitor, response.status, false);
        throw structError;
      }

      // 检查业务状态码并返回数据
      try {
        const result = resolveApiResponse<T>(body, {
          config,
          url: response.url,
          requestId: monitor.requestId,
          status: response.status,
        });
        finishRequestMonitor(monitor, response.status, true);
        return result;
      } catch (error) {
        // 业务失败
        finishRequestMonitor(monitor, response.status, false);
        throw error;
      }
    }

    finishRequestMonitor(monitor, response.status, true);
    return body as T;
  }

  /**
   * 标准化熔断键：方法 + 源 + 路径，只替换整段为纯数字或 UUID 的路径段
   * GET https://api.example.com/users/123 → GET https://api.example.com/users/:id
   * GET /reports/7days → GET /reports/7days
   */
  private normalizeBreakerKey(url: string, method: string): string {
    try {
      const parsed = new URL(url, 'http://placeholder');
      const origin = parsed.origin === 'http://placeholder' ? '' : parsed.origin;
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
  private async send<T>(
    url: string,
    fetchOptions: RequestInit,
    headers: Record<string, string>,
    config: RequestConfig,
    monitor: RequestMonitor,
  ): Promise<T | ApiResponse<T>> {
    // 熔断器按标准化接口维度统计
    const enableCircuitBreaker = config.circuitBreaker !== false;
    if (enableCircuitBreaker) {
      const breakerKey = this.normalizeBreakerKey(url, fetchOptions.method ?? 'GET');
      const breaker = circuitBreakerManager.getBreaker(breakerKey, {
        isFailure: isCircuitFailure,
      });

      try {
        return await breaker.execute(() =>
          this.fetchWithLog<T>(url, fetchOptions, headers, config, monitor),
        );
      } catch (error) {
        if (error instanceof CircuitOpenError) {
          const circuitOptions: {
            kind: 'circuit';
            url: string;
            skipErrorNotify?: boolean;
          } = {
            kind: 'circuit',
            url,
          };

          if (config.skipErrorNotify !== undefined) {
            circuitOptions.skipErrorNotify = config.skipErrorNotify;
          }

          const circuitError = new HttpError('服务暂时不可用，请稍后重试', circuitOptions);
          finishRequestMonitor(monitor, 0, false);
          throw circuitError;
        }
        throw error;
      }
    } else {
      return this.fetchWithLog<T>(url, fetchOptions, headers, config, monitor);
    }
  }

  /**
   * 执行单次请求并输出日志
   */
  private async fetchWithLog<T>(
    url: string,
    fetchOptions: RequestInit,
    headers: Record<string, string>,
    config: RequestConfig,
    monitor: RequestMonitor,
  ): Promise<T | ApiResponse<T>> {
    let response: Response | undefined;
    let responseBody: unknown;
    let hasBody = false;
    let error: HttpError | undefined;
    let isCancelled = false;

    try {
      response = await fetch(url, fetchOptions);
      const result = await this.handleResponse<T>(response, config, monitor, (body) => {
        responseBody = body;
        hasBody = true;
      });

      return result;
    } catch (err) {
      const errorContext: {
        url: string;
        isTimedOut: false;
        skipErrorNotify?: boolean;
      } = {
        url,
        isTimedOut: false,
      };

      if (config.skipErrorNotify !== undefined) {
        errorContext.skipErrorNotify = config.skipErrorNotify;
      }

      const converted = toRequestError(err, errorContext);

      if (converted instanceof HttpError) {
        error = converted;
      } else {
        isCancelled = true;
      }

      throw converted;
    } finally {
      // 统一输出日志
      const logOptions: {
        requestHeaders: Record<string, string>;
        requestBody?: unknown;
        responseHeaders?: Record<string, string>;
        responseBody?: unknown;
        error?: HttpError;
        requestParams?: Record<string, string | number | boolean>;
        responseStatus?: number;
        cancelled?: boolean;
      } = {
        requestHeaders: headers,
      };

      if (config.data !== undefined) {
        logOptions.requestBody = config.data;
      }

      if (response?.status !== undefined) {
        logOptions.responseStatus = response.status;
      }

      if (response?.headers) {
        logOptions.responseHeaders = Object.fromEntries(response.headers.entries());
      }

      if (hasBody) {
        logOptions.responseBody = responseBody;
      }

      if (error !== undefined) {
        logOptions.error = error;
      }

      if (isCancelled) {
        logOptions.cancelled = true;
      }

      if (config.params !== undefined) {
        logOptions.requestParams = config.params;
      }

      emitHttpLog(monitor, logOptions);
    }
  }

  /**
   * 通用请求方法
   *
   * 配置 fullResponse: true 时返回完整响应，否则只返回 data
   */
  public request<T = unknown>(
    config: RequestConfig & { fullResponse: true },
  ): Promise<ApiResponse<T>>;
  public request<T = unknown>(config: RequestConfig): Promise<T>;
  public async request<T = unknown>(config: RequestConfig): Promise<T | ApiResponse<T>> {
    const method = config.method ?? 'GET';

    // GET 不能有 data
    if (method === 'GET' && config.data !== undefined) {
      throw new Error('GET 请求不能使用 data，请改用 params');
    }

    const url = this.buildURL(config.url ?? '', config.params);
    const headers = this.buildHeaders(url, config);

    // 创建监控对象
    const monitor = createRequestMonitor(url, method);

    // 添加 Request ID 到请求头
    headers['X-Request-ID'] = monitor.requestId;

    const fetchOptions: RequestInit = {
      method,
      headers,
    };

    // 透传 RequestInit 字段（白名单）
    if (config.cache !== undefined) fetchOptions.cache = config.cache;
    if (config.credentials !== undefined) fetchOptions.credentials = config.credentials;
    if (config.integrity !== undefined) fetchOptions.integrity = config.integrity;
    if (config.keepalive !== undefined) fetchOptions.keepalive = config.keepalive;
    if (config.mode !== undefined) fetchOptions.mode = config.mode;
    if (config.redirect !== undefined) fetchOptions.redirect = config.redirect;
    if (config.referrer !== undefined) fetchOptions.referrer = config.referrer;
    if (config.referrerPolicy !== undefined) fetchOptions.referrerPolicy = config.referrerPolicy;
    if (config.signal !== undefined) fetchOptions.signal = config.signal;

    // 添加请求体
    if (config.data !== undefined) {
      if (
        config.data instanceof FormData ||
        config.data instanceof Blob ||
        config.data instanceof URLSearchParams ||
        typeof config.data === 'string'
      ) {
        // 原生类型直接使用，删除 Content-Type 让运行时生成
        fetchOptions.body = config.data as BodyInit;
        delete headers['Content-Type'];
      } else {
        // 普通对象和基本类型序列化为 JSON
        try {
          fetchOptions.body = JSON.stringify(config.data);
        } catch (error) {
          const serializationOptions: {
            kind: 'http';
            url: string;
            method: string;
            requestId: string;
            cause?: Error;
            skipErrorNotify?: boolean;
          } = {
            kind: 'http',
            url,
            method,
            requestId: monitor.requestId,
            ...(error instanceof Error && { cause: error }),
          };

          if (config.skipErrorNotify !== undefined) {
            serializationOptions.skipErrorNotify = config.skipErrorNotify;
          }

          const serializationError = new HttpError('请求数据序列化失败', serializationOptions);
          throw serializationError;
        }
      }
    }

    try {
      // 进入队列（并发限流）并发送
      const enableQueue = config.queue !== false;
      if (enableQueue) {
        return await requestQueue.enqueue(
          () => this.send<T>(url, fetchOptions, headers, config, monitor),
          config.queuePriority ?? 0,
          config.signal,
        );
      } else {
        return await this.send<T>(url, fetchOptions, headers, config, monitor);
      }
    } catch (error) {
      // 队列等待中取消或超时的错误同样统一归类
      const converted = toRequestError(error, { url, isTimedOut: false });

      // 更新监控状态为失败（已完成的请求不会被覆盖）
      finishRequestMonitor(monitor, 0, false);
      throw converted;
    }
  }

  /**
   * GET 请求
   */
  public get<T = unknown>(
    url: string,
    config: RequestOptions & { fullResponse: true },
  ): Promise<ApiResponse<T>>;
  public get<T = unknown>(url: string, config?: RequestOptions): Promise<T>;
  public async get<T = unknown>(url: string, config?: RequestOptions): Promise<T | ApiResponse<T>> {
    return this.request<T>({ ...config, method: 'GET', url });
  }

  /**
   * POST 请求
   */
  public post<T = unknown>(
    url: string,
    data: unknown,
    config: RequestOptions & { fullResponse: true },
  ): Promise<ApiResponse<T>>;
  public post<T = unknown>(url: string, data?: unknown, config?: RequestOptions): Promise<T>;
  public async post<T = unknown>(
    url: string,
    data?: unknown,
    config?: RequestOptions,
  ): Promise<T | ApiResponse<T>> {
    return this.request<T>({ ...config, method: 'POST', url, data });
  }

  /**
   * PUT 请求
   */
  public put<T = unknown>(
    url: string,
    data: unknown,
    config: RequestOptions & { fullResponse: true },
  ): Promise<ApiResponse<T>>;
  public put<T = unknown>(url: string, data?: unknown, config?: RequestOptions): Promise<T>;
  public async put<T = unknown>(
    url: string,
    data?: unknown,
    config?: RequestOptions,
  ): Promise<T | ApiResponse<T>> {
    return this.request<T>({ ...config, method: 'PUT', url, data });
  }

  /**
   * PATCH 请求
   */
  public patch<T = unknown>(
    url: string,
    data: unknown,
    config: RequestOptions & { fullResponse: true },
  ): Promise<ApiResponse<T>>;
  public patch<T = unknown>(url: string, data?: unknown, config?: RequestOptions): Promise<T>;
  public async patch<T = unknown>(
    url: string,
    data?: unknown,
    config?: RequestOptions,
  ): Promise<T | ApiResponse<T>> {
    return this.request<T>({ ...config, method: 'PATCH', url, data });
  }

  /**
   * DELETE 请求
   */
  public delete<T = unknown>(
    url: string,
    config: RequestOptions & { fullResponse: true },
  ): Promise<ApiResponse<T>>;
  public delete<T = unknown>(url: string, config?: RequestOptions): Promise<T>;
  public async delete<T = unknown>(
    url: string,
    config?: RequestOptions,
  ): Promise<T | ApiResponse<T>> {
    return this.request<T>({ ...config, method: 'DELETE', url });
  }

  /**
   * 重置单例（仅用于测试）
   */
  public static resetInstance(): void {
    HttpClient.instance = undefined;
  }
}

/**
 * 创建默认客户端实例
 */
const httpClient = HttpClient.getInstance();

/**
 * 导出便捷方法
 */
export function request<T = unknown>(
  config: RequestConfig & { fullResponse: true },
): Promise<ApiResponse<T>>;
export function request<T = unknown>(config: RequestConfig): Promise<T>;
export function request<T = unknown>(config: RequestConfig): Promise<T | ApiResponse<T>> {
  return httpClient.request<T>(config);
}

export function get<T = unknown>(
  url: string,
  config: RequestOptions & { fullResponse: true },
): Promise<ApiResponse<T>>;
export function get<T = unknown>(url: string, config?: RequestOptions): Promise<T>;
export function get<T = unknown>(
  url: string,
  config?: RequestOptions,
): Promise<T | ApiResponse<T>> {
  return httpClient.get<T>(url, config);
}

export function post<T = unknown>(
  url: string,
  data: unknown,
  config: RequestOptions & { fullResponse: true },
): Promise<ApiResponse<T>>;
export function post<T = unknown>(url: string, data?: unknown, config?: RequestOptions): Promise<T>;
export function post<T = unknown>(
  url: string,
  data?: unknown,
  config?: RequestOptions,
): Promise<T | ApiResponse<T>> {
  return httpClient.post<T>(url, data, config);
}

export function put<T = unknown>(
  url: string,
  data: unknown,
  config: RequestOptions & { fullResponse: true },
): Promise<ApiResponse<T>>;
export function put<T = unknown>(url: string, data?: unknown, config?: RequestOptions): Promise<T>;
export function put<T = unknown>(
  url: string,
  data?: unknown,
  config?: RequestOptions,
): Promise<T | ApiResponse<T>> {
  return httpClient.put<T>(url, data, config);
}

export function patch<T = unknown>(
  url: string,
  data: unknown,
  config: RequestOptions & { fullResponse: true },
): Promise<ApiResponse<T>>;
export function patch<T = unknown>(
  url: string,
  data?: unknown,
  config?: RequestOptions,
): Promise<T>;
export function patch<T = unknown>(
  url: string,
  data?: unknown,
  config?: RequestOptions,
): Promise<T | ApiResponse<T>> {
  return httpClient.patch<T>(url, data, config);
}

export function del<T = unknown>(
  url: string,
  config: RequestOptions & { fullResponse: true },
): Promise<ApiResponse<T>>;
export function del<T = unknown>(url: string, config?: RequestOptions): Promise<T>;
export function del<T = unknown>(
  url: string,
  config?: RequestOptions,
): Promise<T | ApiResponse<T>> {
  return httpClient.delete<T>(url, config);
}
