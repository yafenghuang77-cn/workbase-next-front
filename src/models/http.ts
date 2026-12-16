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
export type ResponseOf<T, C> =
  | (C extends { responseType: infer R extends keyof RawResponses }
      ? RawResponses[R]
      : C extends { fullResponse: true }
        ? ApiResponse<T>
        : T)
  | undefined;

/**
 * 请求配置扩展
 */
export interface RequestConfig extends Pick<
  RequestInit,
  | 'cache'
  | 'credentials'
  | 'integrity'
  | 'keepalive'
  | 'mode'
  | 'redirect'
  | 'referrer'
  | 'referrerPolicy'
  | 'priority'
> {
  /** 请求 URL */
  url?: string;
  /** 请求方法 */
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  /** 请求数据 */
  data?: unknown;
  /** URL 查询参数 */
  params?: Record<string, string | number | boolean>;
  /** 请求头 */
  headers?: Record<string, string>;
  /** 响应类型，默认 json */
  responseType?: 'json' | 'text' | 'blob' | 'arrayBuffer' | 'none';
  /** 是否返回完整响应（包含 code、message），默认只返回 data */
  fullResponse?: boolean;
  /** 跳过全局错误提示 */
  skipErrorNotify?: boolean;
  /** 跳过自动添加 Token */
  skipAuth?: boolean;
  /** 队列优先级，数值大的先执行，默认 0 */
  queuePriority?: number;
  /** 是否启用队列限流，默认 true */
  queue?: boolean;
  /** 是否启用熔断器，默认 true */
  circuitBreaker?: boolean;
  /** 超时毫秒数，含排队时间，默认 30000，设为 0 关闭超时 */
  timeout?: number;
  /** AbortSignal，用于取消请求 */
  signal?: AbortSignal;
  /** 自定义成功判断函数 */
  isSuccess?: (response: ApiResponse) => boolean;
}

/**
 * HTTP 错误类型
 */
export type HttpErrorKind =
  | 'config'
  | 'network' // 网络错误
  | 'timeout' // 超时
  | 'business' // 业务错误（code !== 0）
  | 'parse' // 解析错误
  | 'circuit' // 熔断拒绝
  | 'http'; // HTTP 状态错误（4xx、5xx）

/**
 * HTTP 错误类型
 */
export class HttpError extends Error {
  /** 错误类型 */
  kind: HttpErrorKind;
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
  /** 是否跳过全局错误提示 */
  skipErrorNotify?: boolean;
  /** 原始错误 */
  override cause?: Error;

  constructor(
    message: string,
    options: {
      kind: HttpErrorKind;
      code?: number;
      status?: number;
      url?: string;
      method?: string;
      requestId?: string;
      skipErrorNotify?: boolean;
      cause?: Error;
    },
  ) {
    super(message);
    this.name = 'HttpError';
    this.kind = options.kind;
    this.timestamp = Date.now();

    if (options.code !== undefined) this.code = options.code;
    if (options.status !== undefined) this.status = options.status;
    if (options.url !== undefined) this.url = options.url;
    if (options.method !== undefined) this.method = options.method;
    if (options.requestId !== undefined) this.requestId = options.requestId;
    if (options.skipErrorNotify !== undefined) this.skipErrorNotify = options.skipErrorNotify;
    if (options.cause !== undefined) this.cause = options.cause;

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
export interface HttpEventMap {
  error: Error;
  unauthorized: void;
  forbidden: void;
}

export type HttpEventType = keyof HttpEventMap;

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

export interface RawResponses {
  text: string;
  blob: Blob;
  arrayBuffer: ArrayBuffer;
  none: void;
}

export type RawOptions<R extends keyof RawResponses> = { responseType: R; fullResponse?: false };
export type JsonOptions = { responseType?: 'json'; fullResponse?: false };
export type FullOptions = { responseType?: 'json'; fullResponse: true };
