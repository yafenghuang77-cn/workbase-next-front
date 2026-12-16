/**
 * HTTP 客户端（单例模式）
 * 基于 fetch 封装的企业级 HTTP 请求客户端
 */

import { env } from '@/config/env';
import type { ApiResponse, RequestConfig, RequestMonitor } from '@/models/http';
import { HttpError, TimeoutError } from '@/models/http';

import { circuitBreakerManager, CircuitOpenError } from './circuit-breaker';
import { addCsrfToken } from './csrf';
import { deduplicationManager, generateRequestKey } from './deduplication';
import { isCancelError, toRequestError } from './error';
import { httpEvents } from './events';
import { getGlobalHeaders, mergeHeaders } from './headers';
import { logError, logRequest, logResponse, logWarning } from './logger';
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
 * 业务错误（code !== 0）包含 code 字段，表示响应已经到达业务层，不属于传输层故障。
 */
function isCircuitFailure(error: unknown): boolean {
  if (error instanceof Error && isCancelError(error)) {
    return false;
  }
  if (error instanceof HttpError) {
    if (error.code !== undefined) {
      return false;
    }
    return error.status === undefined || error.status >= 500;
  }
  return true;
}

/**
 * HTTP 客户端类
 */
export class HttpClient {
  private static instance: HttpClient | undefined;
  private baseURL: string;
  private timeout: number;
  private defaultHeaders: Record<string, string>;

  private constructor() {
    this.baseURL = env.API_BASE_URL || '';
    this.timeout = 30000;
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
  private buildURL(url: string): string {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      return url;
    }
    return `${this.baseURL}${url}`;
  }

  /**
   * 构建请求头
   */
  private buildHeaders(config?: RequestConfig): Record<string, string> {
    const headers: Record<string, string> = { ...this.defaultHeaders };

    // 添加环境标识
    if (typeof process !== 'undefined' && process.env.NODE_ENV) {
      headers['X-Environment'] = process.env.NODE_ENV;
    }

    // 添加应用版本（从 package.json）
    if (typeof process !== 'undefined' && process.env['npm_package_version']) {
      headers['X-App-Version'] = process.env['npm_package_version'];
    }

    // 添加语言标识（从 next-intl）
    if (typeof window !== 'undefined' && document.documentElement.lang) {
      headers['Accept-Language'] = document.documentElement.lang;
    }

    // 添加 Token
    if (!config?.skipAuth && tokenManager.hasToken()) {
      const authHeader = tokenManager.getAuthHeader();
      const headerName = tokenManager.getHeaderName();
      if (authHeader) {
        headers[headerName] = authHeader;
      }
    }

    // 合并全局请求头
    const globalHeaders = getGlobalHeaders();
    const mergedHeaders = mergeHeaders(globalHeaders, config?.headers);
    Object.assign(headers, mergedHeaders);

    // 写操作自动携带 CSRF Token
    addCsrfToken(headers, config?.method ?? 'GET');

    return headers;
  }

  /**
   * 创建响应内容无效的错误并触发事件
   */
  private createInvalidResponseError(
    message: string,
    response: Response,
    monitor: RequestMonitor,
    cause?: unknown,
  ): HttpError {
    const error = new HttpError(message, {
      status: response.status,
      url: response.url,
      requestId: monitor.requestId,
      ...(cause instanceof Error && { cause }),
    });
    httpEvents.emit('error', error);
    return error;
  }

  /**
   * 处理响应
   */
  private async handleResponse<T>(
    response: Response,
    config: RequestConfig,
    monitor: RequestMonitor,
  ): Promise<T | ApiResponse<T>> {
    // 更新监控
    finishRequestMonitor(monitor, response.status, response.ok);

    // 检查 HTTP 状态
    if (!response.ok) {
      const error = new HttpError(`HTTP ${response.status}: ${response.statusText}`, {
        status: response.status,
        url: response.url,
        requestId: monitor.requestId,
      });

      // 触发事件
      if (response.status === 401) {
        httpEvents.emit('unauthorized', undefined);
      } else if (response.status === 403) {
        httpEvents.emit('forbidden', undefined);
      }

      httpEvents.emit('error', error);
      throw error;
    }

    // 解析 JSON：响应体来自外部，按 unknown 处理
    let body: unknown;
    try {
      body = await response.json();
    } catch (error) {
      throw this.createInvalidResponseError('响应不是有效的 JSON', response, monitor, error);
    }

    if (!isApiResponse<T>(body)) {
      throw this.createInvalidResponseError('响应结构不符合约定', response, monitor);
    }

    // 检查业务状态码并返回数据
    return resolveApiResponse<T>(body, {
      config,
      url: response.url,
      requestId: monitor.requestId,
    });
  }

  /**
   * 标准化熔断键：将路径参数替换为占位符
   * /api/users/123 → /api/users/:id
   * /api/orders/456/items/789 → /api/orders/:id/items/:id
   */
  private normalizeBreakerKey(url: string, method: string): string {
    // 去掉 query string
    const queryIndex = url.indexOf('?');
    const path = queryIndex === -1 ? url : url.slice(0, queryIndex);

    // 将连续数字、UUID 替换为 :id
    const normalized = path.replace(
      /\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|\/\d+/gi,
      '/:id',
    );

    return `${method} ${normalized}`;
  }

  /**
   * 发送请求：超时控制 + 熔断
   */
  private async send<T>(
    url: string,
    fetchOptions: RequestInit,
    headers: Record<string, string>,
    config: RequestConfig,
    monitor: RequestMonitor,
    controller: AbortController,
  ): Promise<T | ApiResponse<T>> {
    // 熔断器按标准化接口维度统计，路径参数替换为占位符
    const breakerKey = this.normalizeBreakerKey(url, fetchOptions.method ?? 'GET');
    const breaker = circuitBreakerManager.getBreaker(breakerKey, { isFailure: isCircuitFailure });

    try {
      return await breaker.execute(() =>
        this.fetchWithTimeout<T>(url, fetchOptions, headers, config, monitor, controller),
      );
    } catch (error) {
      if (error instanceof CircuitOpenError) {
        // 熔断期间快速失败，不发送请求
        logWarning('熔断器打开，跳过请求', { url, breakerKey });
        const circuitError = new HttpError('服务暂时不可用，请稍后重试', { url });
        httpEvents.emit('error', circuitError);
        throw circuitError;
      }
      throw error;
    }
  }

  /**
   * 带超时的单次请求
   * 超时从请求真正发出时开始计算，排队等待的时间不计入
   */
  private async fetchWithTimeout<T>(
    url: string,
    fetchOptions: RequestInit,
    headers: Record<string, string>,
    config: RequestConfig,
    monitor: RequestMonitor,
    controller: AbortController,
  ): Promise<T | ApiResponse<T>> {
    let isTimedOut = false;
    const timeoutId = setTimeout(() => {
      isTimedOut = true;
      controller.abort(new TimeoutError());
    }, this.timeout);

    try {
      // 记录请求日志
      logRequest(monitor, headers, config.data);

      const response = await fetch(url, fetchOptions);

      const result = await this.handleResponse<T>(response, config, monitor);

      // 记录成功响应日志
      logResponse(monitor, response.status);

      return result;
    } catch (error) {
      // 统一转换为请求错误并触发事件
      throw toRequestError(error, { url, isTimedOut });
    } finally {
      clearTimeout(timeoutId);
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
    const url = this.buildURL(config.url ?? '');
    const headers = this.buildHeaders(config);

    // 创建监控对象
    const monitor = createRequestMonitor(url, method);

    // 添加 Request ID 到请求头
    headers['X-Request-ID'] = monitor.requestId;

    const fetchOptions: RequestInit = {
      method,
      headers,
    };

    // 添加可选属性
    if (config.cache !== undefined) {
      fetchOptions.cache = config.cache;
    }
    if (config.credentials !== undefined) {
      fetchOptions.credentials = config.credentials;
    }

    // 添加请求体
    if (config.data) {
      if (headers['Content-Type'] === 'application/json') {
        try {
          fetchOptions.body = JSON.stringify(config.data);
        } catch (error) {
          const serializationError = new HttpError('请求数据序列化失败', {
            url,
            method,
            requestId: monitor.requestId,
            ...(error instanceof Error && { cause: error }),
          });
          httpEvents.emit('error', serializationError);
          throw serializationError;
        }
      } else {
        fetchOptions.body = config.data as BodyInit;
      }
    }

    // 请求去重：key 包含认证上下文，避免不同认证状态的请求互相取消
    let deduplicationKey: string | undefined;
    let controller: AbortController;

    if (config.deduplicate !== false) {
      const authSuffix = config.skipAuth ? ':noauth' : ':auth';
      deduplicationKey = generateRequestKey(url, method, config.data) + authSuffix;
      controller = deduplicationManager.checkAndCancel(deduplicationKey);
    } else {
      controller = new AbortController();
    }

    // 合并用户提供的 signal：任一 abort 都会取消请求
    const finalSignal = config.signal
      ? AbortSignal.any([controller.signal, config.signal])
      : controller.signal;
    fetchOptions.signal = finalSignal;

    try {
      // 进入队列（并发限流）并发送
      return await requestQueue.enqueue(
        () => this.send<T>(url, fetchOptions, headers, config, monitor, controller),
        config.queuePriority ?? 0,
      );
    } catch (error) {
      // 记录错误日志
      if (error instanceof Error) {
        logError(monitor, error);
      }

      // 更新监控状态为失败（已完成的请求不会被覆盖）
      finishRequestMonitor(monitor, 0, false);

      throw error;
    } finally {
      // 统一清理资源
      if (deduplicationKey) {
        deduplicationManager.finish(deduplicationKey, controller);
      }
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
