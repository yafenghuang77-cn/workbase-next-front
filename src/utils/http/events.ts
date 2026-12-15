/**
 * HTTP 事件系统（观察者模式）
 * 用于错误提示、401 跳转等事件的发布订阅
 */

import type { HttpError, HttpEventType } from '@/models/http';

/**
 * HTTP 事件回调
 */
type EventCallback<T = unknown> = (data: T) => void;

/**
 * HTTP 事件发射器
 */
export class HttpEventEmitter {
  private static instance: HttpEventEmitter;
  private listeners: Map<string, Set<EventCallback<unknown>>>;

  private constructor() {
    this.listeners = new Map();
  }

  /**
   * 获取单例实例
   */
  public static getInstance(): HttpEventEmitter {
    if (!HttpEventEmitter.instance) {
      HttpEventEmitter.instance = new HttpEventEmitter();
    }
    return HttpEventEmitter.instance;
  }

  /**
   * 注册事件监听器
   */
  public on<T = unknown>(event: HttpEventType, callback: EventCallback<T>): void {
    if (!this.listeners.has(event)) {
      this.listeners.set(event, new Set());
    }
    const callbacks = this.listeners.get(event);
    if (callbacks) {
      callbacks.add(callback as EventCallback<unknown>);
    }
  }

  /**
   * 移除事件监听器
   */
  public off<T = unknown>(event: HttpEventType, callback: EventCallback<T>): void {
    const callbacks = this.listeners.get(event);
    if (callbacks) {
      callbacks.delete(callback as EventCallback<unknown>);
      if (callbacks.size === 0) {
        this.listeners.delete(event);
      }
    }
  }

  /**
   * 触发事件
   */
  public emit<T = unknown>(event: HttpEventType, data: T): void {
    const callbacks = this.listeners.get(event);
    if (callbacks) {
      callbacks.forEach((callback) => {
        try {
          callback(data);
        } catch (error) {
          console.error(`[HttpEventEmitter] Error in ${event} listener:`, error);
        }
      });
    }
  }

  /**
   * 移除所有监听器
   */
  public removeAllListeners(event?: HttpEventType): void {
    if (event) {
      this.listeners.delete(event);
    } else {
      this.listeners.clear();
    }
  }

  /**
   * 获取事件的监听器数量
   */
  public listenerCount(event: HttpEventType): number {
    return this.listeners.get(event)?.size ?? 0;
  }

  /**
   * 重置单例（仅用于测试）
   */
  public static resetInstance(): void {
    if (HttpEventEmitter.instance) {
      HttpEventEmitter.instance.removeAllListeners();
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any, @typescript-eslint/no-unsafe-assignment
    HttpEventEmitter.instance = null as any;
  }
}

/**
 * HTTP 事件管理器
 * 提供便捷的事件注册方法
 */
class HttpEvents {
  private emitter: HttpEventEmitter;

  constructor() {
    this.emitter = HttpEventEmitter.getInstance();
  }

  /**
   * 监听请求错误
   */
  public onError(callback: EventCallback<HttpError>): void {
    this.emitter.on('error', callback);
  }

  /**
   * 移除错误监听器
   */
  public offError(callback: EventCallback<HttpError>): void {
    this.emitter.off('error', callback);
  }

  /**
   * 监听 401 未授权
   */
  public onUnauthorized(callback: EventCallback<void>): void {
    this.emitter.on('unauthorized', callback);
  }

  /**
   * 移除 401 监听器
   */
  public offUnauthorized(callback: EventCallback<void>): void {
    this.emitter.off('unauthorized', callback);
  }

  /**
   * 监听 403 禁止访问
   */
  public onForbidden(callback: EventCallback<void>): void {
    this.emitter.on('forbidden', callback);
  }

  /**
   * 移除 403 监听器
   */
  public offForbidden(callback: EventCallback<void>): void {
    this.emitter.off('forbidden', callback);
  }

  /**
   * 监听请求超时
   */
  public onTimeout(callback: EventCallback<HttpError>): void {
    this.emitter.on('timeout', callback);
  }

  /**
   * 移除超时监听器
   */
  public offTimeout(callback: EventCallback<HttpError>): void {
    this.emitter.off('timeout', callback);
  }

  /**
   * 监听网络错误
   */
  public onNetwork(callback: EventCallback<HttpError>): void {
    this.emitter.on('network', callback);
  }

  /**
   * 移除网络错误监听器
   */
  public offNetwork(callback: EventCallback<HttpError>): void {
    this.emitter.off('network', callback);
  }

  /**
   * 监听请求取消
   */
  public onCancel(callback: EventCallback<void>): void {
    this.emitter.on('cancel', callback);
  }

  /**
   * 移除取消监听器
   */
  public offCancel(callback: EventCallback<void>): void {
    this.emitter.off('cancel', callback);
  }

  /**
   * 触发事件（内部使用）
   */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  public emit(event: HttpEventType, data: any): void {
    this.emitter.emit(event, data);
  }
}

/**
 * 导出默认实例
 */
export const httpEvents = new HttpEvents();
