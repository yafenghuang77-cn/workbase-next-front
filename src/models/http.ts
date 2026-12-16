/**
 * HTTP 请求领域模型
 * 定义请求、响应、错误等核心类型
 */

/**
 * 标准 API 响应结构
 */
export interface ApiResponse<T = unknown> {
  /** 业务状态码，0 表示成功 */
  code: number;
  /** 响应数据 */
  data: T;
  /** 响应消息 */
  message: string;
}

/**
 * 请求结果类型
 * 配置了 fullResponse: true 时返回完整响应，否则只返回 data
 */
export type ResponseOf<T, C> = C extends { fullResponse: true } ? ApiResponse<T> : T;

/**
 * 请求配置扩展
 */
export interface RequestConfig extends RequestInit {
  /** 请求 URL */
  url?: string;
  /** 请求方法 */
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  /** 请求数据 */
  data?: unknown;
  /** 请求头 */
  headers?: Record<string, string>;
  /** 是否返回完整响应（包含 code、message），默认只返回 data */
  fullResponse?: boolean;
  /** 跳过全局错误提示 */
  skipErrorNotify?: boolean;
  /** 跳过自动添加 Token */
  skipAuth?: boolean;
  /** 是否启用请求去重 */
  deduplicate?: boolean;
  /** 队列优先级，数值大的先执行，默认 0 */
  queuePriority?: number;
  /** Mock 延迟时间（毫秒） */
  mockDelay?: number;
  /** 自定义成功判断函数 */
  isSuccess?: (response: ApiResponse) => boolean;
}

/**
 * HTTP 错误类型
 */
export class HttpError extends Error {
  /** 业务错误码 */
  code?: number;
  /** HTTP 状态码 */
  status?: number;
  /** 请求 URL */
  url?: string;
  /** 请求方法 */
  method?: string;
  /** 请求唯一 ID */
  requestId?: string;
  /** 错误发生时间戳 */
  timestamp: number;
  /** 原始错误 */
  override cause?: Error;

  constructor(
    message: string,
    options?: {
      code?: number;
      status?: number;
      url?: string;
      method?: string;
      requestId?: string;
      cause?: Error;
    },
  ) {
    super(message);
    this.name = 'HttpError';
    this.timestamp = Date.now();

    if (options) {
      if (options.code !== undefined) this.code = options.code;
      if (options.status !== undefined) this.status = options.status;
      if (options.url !== undefined) this.url = options.url;
      if (options.method !== undefined) this.method = options.method;
      if (options.requestId !== undefined) this.requestId = options.requestId;
      if (options.cause !== undefined) this.cause = options.cause;
    }

    // 保持正确的原型链
    Object.setPrototypeOf(this, HttpError.prototype);
  }

  override get message(): string {
    return super.message;
  }
}

/**
 * 超时错误类型
 */
export class TimeoutError extends Error {
  constructor(message: string = 'Request timeout') {
    super(message);
    this.name = 'TimeoutError';
    Object.setPrototypeOf(this, TimeoutError.prototype);
  }
}

/**
 * HTTP 事件类型
 */
export type HttpEventType =
  | 'error' // 请求错误
  | 'unauthorized' // 401 未授权
  | 'forbidden' // 403 禁止访问
  | 'timeout' // 请求超时
  | 'network' // 网络错误
  | 'cancel'; // 请求取消

/**
 * HTTP 事件回调
 */
export type HttpEventCallback<T = unknown> = (data: T) => void;

/**
 * Token 存储类型
 */
export type TokenStorage = 'memory' | 'localStorage' | 'sessionStorage';

/**
 * Token 配置
 */
export interface TokenConfig {
  /** 存储类型 */
  storage?: TokenStorage;
  /** 存储键名 */
  key?: string;
  /** Token 前缀，如 'Bearer ' */
  prefix?: string;
  /** 请求头字段名 */
  headerName?: string;
}

/**
 * 请求监控数据
 */
export interface RequestMonitor {
  /** 请求唯一 ID */
  requestId: string;
  /** 请求 URL */
  url: string;
  /** 请求方法 */
  method: string;
  /** 开始时间戳 */
  startTime: number;
  /** 结束时间戳 */
  endTime?: number;
  /** 耗时（毫秒） */
  duration?: number;
  /** HTTP 状态码 */
  status?: number;
  /** 是否成功 */
  success?: boolean;
}

/**
 * 全局请求头配置
 */
export type GlobalHeaders = Record<string, string>;

/**
 * 响应转换器
 */
export type ResponseTransformer<T = unknown> = (
  response: Response,
) => T | ApiResponse<T> | Promise<T | ApiResponse<T>>;
