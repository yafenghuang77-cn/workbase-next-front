/**
 * HTTP 客户端（单例模式）
 * 基于 fetch 封装的企业级 HTTP 请求客户端
 */

import { env } from '@/config/env';
import type { ApiResponse, RequestConfig, RequestMonitor } from '@/models/http';
import { HttpError, TimeoutError } from '@/models/http';

import { deduplicationManager, generateRequestKey } from './deduplication';
import { isTimeoutError } from './error';
import { httpEvents } from './events';
import { getGlobalHeaders, mergeHeaders } from './headers';
import { logError, logRequest, logResponse } from './logger';
import { createRequestMonitor, finishRequestMonitor } from './monitor';
import { tokenManager } from './token';

/**
 * HTTP 客户端类
 */
export class HttpClient {
  private static instance: HttpClient;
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
    if (!HttpClient.instance) {
      HttpClient.instance = new HttpClient();
    }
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

    return headers;
  }

  /**
   * 处理响应
   */
  private async handleResponse<T>(
    response: Response,
    config?: RequestConfig,
    monitor?: RequestMonitor,
  ): Promise<T | ApiResponse<T>> {
    // 更新监控
    if (monitor) {
      finishRequestMonitor(monitor, response.status, response.ok);
    }

    // 检查 HTTP 状态
    if (!response.ok) {
      const errorOptions: {
        status: number;
        url: string;
        requestId?: string;
      } = {
        status: response.status,
        url: response.url,
      };

      if (monitor?.requestId !== undefined) {
        errorOptions.requestId = monitor.requestId;
      }

      const error = new HttpError(`HTTP ${response.status}: ${response.statusText}`, errorOptions);

      // 触发事件
      if (response.status === 401) {
        httpEvents.emit('unauthorized', undefined);
      } else if (response.status === 403) {
        httpEvents.emit('forbidden', undefined);
      }

      httpEvents.emit('error', error);
      throw error;
    }

    // 解析 JSON
    // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
    const apiResponse: ApiResponse<T> = await response.json();

    // 检查业务状态码
    const isSuccess = config?.isSuccess ?? ((res: ApiResponse) => res.code === 0);
    if (!isSuccess(apiResponse)) {
      const errorOptions: {
        code: number;
        url: string;
        requestId?: string;
      } = {
        code: apiResponse.code,
        url: response.url,
      };

      if (monitor?.requestId !== undefined) {
        errorOptions.requestId = monitor.requestId;
      }

      const error = new HttpError(apiResponse.message || '请求失败', errorOptions);

      if (!config?.skipErrorNotify) {
        httpEvents.emit('error', error);
      }

      throw error;
    }

    // 返回完整响应或仅返回 data
    if (config?.fullResponse) {
      return apiResponse;
    }

    return apiResponse.data;
  }

  /**
   * 通用请求方法
   */
  public async request<T = unknown>(config: RequestConfig): Promise<T | ApiResponse<T>> {
    const url = this.buildURL(config.url || '');
    const headers = this.buildHeaders(config);
    const method = config.method || 'GET';

    // 创建监控对象
    const monitor = createRequestMonitor(url, method);

    // 添加 Request ID 到请求头
    headers['X-Request-ID'] = monitor.requestId;

    // 请求去重
    let deduplicationKey: string | undefined;
    let controller: AbortController;

    if (config.deduplicate !== false) {
      // 包含认证信息到去重 key 中
      const authSuffix = config.skipAuth ? ':noauth' : ':auth';
      deduplicationKey = generateRequestKey(url, method, config.data) + authSuffix;
      controller = deduplicationManager.checkAndCancel(deduplicationKey);
    } else {
      controller = new AbortController();
    }

    // 超时标记（用于降级分支区分超时和取消）
    let isTimedOut = false;

    // 合并用户提供的 signal
    let finalSignal: AbortSignal = controller.signal;
    if (config.signal) {
      // 创建组合 signal：任一 abort 都会触发
      const signals = [controller.signal, config.signal];
      if (typeof AbortSignal !== 'undefined' && 'any' in AbortSignal) {
        // 使用现代浏览器的 AbortSignal.any()
        finalSignal = (
          AbortSignal as unknown as { any: (signals: AbortSignal[]) => AbortSignal }
        ).any(signals);
      } else {
        // 降级：手动合并 signal
        // 旧浏览器不支持 signal.reason，只能检测 abort 状态
        const mergedController = new AbortController();
        const userSignal = config.signal; // 类型收窄

        controller.signal.addEventListener('abort', () => {
          if (!mergedController.signal.aborted) {
            mergedController.abort();
          }
        });
        userSignal.addEventListener('abort', () => {
          if (!mergedController.signal.aborted) {
            mergedController.abort();
          }
        });

        finalSignal = mergedController.signal;
      }
    }

    const timeoutId = setTimeout(() => {
      isTimedOut = true;
      controller.abort(new TimeoutError());
    }, this.timeout);

    try {
      const fetchOptions: RequestInit = {
        method,
        headers,
        signal: finalSignal,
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
          fetchOptions.body = JSON.stringify(config.data);
        } else {
          fetchOptions.body = config.data as BodyInit;
        }
      }

      // 记录请求日志
      logRequest(monitor, headers);

      const response = await fetch(url, fetchOptions);
      clearTimeout(timeoutId);

      // 完成去重
      if (deduplicationKey) {
        deduplicationManager.finish(deduplicationKey);
      }

      const result = await this.handleResponse<T>(response, config, monitor);

      // 记录成功响应日志
      logResponse(monitor, response.status, result);

      return result;
    } catch (error) {
      clearTimeout(timeoutId);

      // 完成去重
      if (deduplicationKey) {
        deduplicationManager.finish(deduplicationKey);
      }

      // 记录错误日志
      if (error instanceof Error) {
        logError(monitor, error);
      }

      // 处理超时错误（使用标记变量确保旧浏览器也能正确识别）
      if (
        isTimedOut ||
        error instanceof TimeoutError ||
        (error instanceof Error && isTimeoutError(error))
      ) {
        const timeoutError = new HttpError('请求超时', { url, cause: error as Error });
        httpEvents.emit('timeout', timeoutError);
        httpEvents.emit('error', timeoutError);
        throw timeoutError;
      }

      // 处理取消错误
      if (error instanceof Error && error.name === 'AbortError') {
        httpEvents.emit('cancel', undefined);
        throw error;
      }

      // 网络错误（检查是否为 fetch 相关的 TypeError）
      if (
        error instanceof TypeError &&
        (error.message.includes('fetch') || error.message.includes('network'))
      ) {
        const networkError = new HttpError('网络连接失败', {
          url,
          cause: error as Error,
        });
        httpEvents.emit('network', networkError);
        httpEvents.emit('error', networkError);
        throw networkError;
      }

      throw error;
    }
  }

  /**
   * GET 请求
   */
  public async get<T = unknown>(url: string, config?: RequestConfig): Promise<T | ApiResponse<T>> {
    return this.request<T>({
      ...config,
      method: 'GET',
      url,
    });
  }

  /**
   * POST 请求
   */
  public async post<T = unknown>(
    url: string,
    data?: unknown,
    config?: RequestConfig,
  ): Promise<T | ApiResponse<T>> {
    return this.request<T>({
      ...config,
      method: 'POST',
      url,
      data,
    });
  }

  /**
   * PUT 请求
   */
  public async put<T = unknown>(
    url: string,
    data?: unknown,
    config?: RequestConfig,
  ): Promise<T | ApiResponse<T>> {
    return this.request<T>({
      ...config,
      method: 'PUT',
      url,
      data,
    });
  }

  /**
   * PATCH 请求
   */
  public async patch<T = unknown>(
    url: string,
    data?: unknown,
    config?: RequestConfig,
  ): Promise<T | ApiResponse<T>> {
    return this.request<T>({
      ...config,
      method: 'PATCH',
      url,
      data,
    });
  }

  /**
   * DELETE 请求
   */
  public async delete<T = unknown>(
    url: string,
    config?: RequestConfig,
  ): Promise<T | ApiResponse<T>> {
    return this.request<T>({
      ...config,
      method: 'DELETE',
      url,
    });
  }

  /**
   * 重置单例（仅用于测试）
   */
  public static resetInstance(): void {
    // eslint-disable-next-line @typescript-eslint/no-explicit-any, @typescript-eslint/no-unsafe-assignment
    HttpClient.instance = null as any;
  }
}

/**
 * 创建默认客户端实例
 */
const httpClient = HttpClient.getInstance();

/**
 * 导出便捷方法
 */
export const request = <T = unknown>(config: RequestConfig) => httpClient.request<T>(config);
export const get = <T = unknown>(url: string, config?: RequestConfig) =>
  httpClient.get<T>(url, config);
export const post = <T = unknown>(url: string, data?: unknown, config?: RequestConfig) =>
  httpClient.post<T>(url, data, config);
export const put = <T = unknown>(url: string, data?: unknown, config?: RequestConfig) =>
  httpClient.put<T>(url, data, config);
export const patch = <T = unknown>(url: string, data?: unknown, config?: RequestConfig) =>
  httpClient.patch<T>(url, data, config);
export const del = <T = unknown>(url: string, config?: RequestConfig) =>
  httpClient.delete<T>(url, config);
