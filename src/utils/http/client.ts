/**
 * HTTP 客户端（单例模式）
 * 基于 fetch 封装的企业级 HTTP 请求客户端
 */

import { env } from '@/config/env';
import type { ApiResponse, RequestConfig } from '@/models/http';
import { HttpError } from '@/models/http';

import { httpEvents } from './events';
import { getGlobalHeaders, mergeHeaders } from './headers';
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
  ): Promise<T | ApiResponse<T>> {
    // 检查 HTTP 状态
    if (!response.ok) {
      const error = new HttpError(`HTTP ${response.status}: ${response.statusText}`, {
        status: response.status,
        url: response.url,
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

    // 解析 JSON
    // eslint-disable-next-line @typescript-eslint/no-unsafe-assignment
    const apiResponse: ApiResponse<T> = await response.json();

    // 检查业务状态码
    const isSuccess = config?.isSuccess ?? ((res: ApiResponse) => res.code === 0);
    if (!isSuccess(apiResponse)) {
      const error = new HttpError(apiResponse.message || '请求失败', {
        code: apiResponse.code,
        url: response.url,
      });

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

    // 创建 AbortController 用于超时控制
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), this.timeout);

    try {
      const fetchOptions: RequestInit = {
        method: config.method || 'GET',
        headers,
        signal: config.signal || controller.signal,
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

      const response = await fetch(url, fetchOptions);
      clearTimeout(timeoutId);

      return await this.handleResponse<T>(response, config);
    } catch (error) {
      clearTimeout(timeoutId);

      // 处理取消错误
      if (error instanceof Error && error.name === 'AbortError') {
        httpEvents.emit('cancel', undefined);
        throw error;
      }

      // 网络错误
      if (error instanceof TypeError) {
        const networkError = new HttpError('网络连接失败', {
          url,
          cause: error,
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
