/**
 * Token 管理器（单例模式）
 * 负责 Token 的读取、存储、清除和过期检测
 */

import type { TokenConfig } from '@/models/http';

import { changeRequestScope } from './scope';
import { registerAuthHeader } from './security';

/**
 * 默认配置
 */
const DEFAULT_CONFIG: Required<TokenConfig> = {
  storage: 'localStorage',
  key: 'auth_token',
  prefix: 'Bearer ',
  headerName: 'Authorization',
};

/**
 * Token 管理器
 */
export class TokenManager {
  private static instance: TokenManager | undefined;
  private token: string | null = null;
  private config: Required<TokenConfig>;

  private constructor(config?: TokenConfig) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    registerAuthHeader(this.config.headerName);
    // 从存储中恢复 Token
    this.loadFromStorage();
  }

  /**
   * 获取单例实例
   */
  public static getInstance(config?: TokenConfig): TokenManager {
    if (!TokenManager.instance) TokenManager.instance = new TokenManager(config);
    else if (config) TokenManager.instance.configure(config);
    return TokenManager.instance;
  }

  // 切换存储位置时仅恢复新位置的凭据，不能把原会话写入新位置。
  public configure(config: TokenConfig): void {
    const next = { ...this.config, ...config };
    const reload = next.storage !== this.config.storage || next.key !== this.config.key;
    if (!reload && next.headerName === this.config.headerName && next.prefix === this.config.prefix)
      return;
    registerAuthHeader(next.headerName);
    this.config = next;
    if (reload) {
      this.token = null;
      this.loadFromStorage();
    }
    changeRequestScope();
  }

  public subscribeStorage(): () => void {
    const sync = (event: StorageEvent) => {
      if (
        this.config.storage !== 'localStorage' ||
        (event.key !== null && event.key !== this.config.key)
      )
        return;
      const storage = this.getStorage();
      if (!storage || event.storageArea !== storage) return;
      const previous = this.token;
      this.loadFromStorage();
      if (previous !== this.token) changeRequestScope();
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }

  /**
   * 获取 Token
   */
  public getToken(): string | null {
    return this.token;
  }

  /**
   * 设置 Token
   */
  public setToken(token: string): void {
    const changed = this.token !== token;
    this.token = token;
    this.saveToStorage(token);
    if (changed) changeRequestScope();
  }

  /**
   * 清除 Token
   */
  public clearToken(): void {
    const changed = this.token !== null;
    this.token = null;
    this.removeFromStorage();
    if (changed) changeRequestScope();
  }

  /**
   * 获取完整的 Authorization 头值
   * @returns 如 "Bearer xxx"
   */
  public getAuthHeader(): string | null {
    if (!this.token) {
      return null;
    }
    return `${this.config.prefix}${this.token}`;
  }

  /**
   * 获取 Authorization 头字段名
   */
  public getHeaderName(): string {
    return this.config.headerName;
  }

  /**
   * 检查 Token 是否存在
   */
  public hasToken(): boolean {
    return this.token !== null && this.token.length > 0;
  }

  /**
   * 从存储中加载 Token
   */
  private loadFromStorage(): void {
    const storage = this.getStorage();
    if (!storage) {
      return;
    }

    try {
      this.token = storage.getItem(this.config.key);
    } catch (error) {
      console.warn('[TokenManager] Failed to load token from storage:', error);
    }
  }

  /**
   * 保存 Token 到存储
   */
  private saveToStorage(token: string): void {
    const storage = this.getStorage();
    if (!storage) {
      return;
    }

    try {
      storage.setItem(this.config.key, token);
    } catch (error) {
      console.warn('[TokenManager] Failed to save token to storage:', error);
    }
  }

  /**
   * 从存储中移除 Token
   */
  private removeFromStorage(): void {
    const storage = this.getStorage();
    if (!storage) {
      return;
    }

    try {
      storage.removeItem(this.config.key);
    } catch (error) {
      console.warn('[TokenManager] Failed to remove token from storage:', error);
    }
  }

  /**
   * 获取存储对象
   */
  private getStorage(): Storage | null {
    if (typeof window === 'undefined') {
      return null;
    }

    try {
      return this.config.storage === 'memory' ? null : window[this.config.storage];
    } catch {
      // 浏览器可能在读取 Storage 属性时就拒绝访问。
      return null;
    }
  }

  /**
   * 重置单例（仅用于测试）
   */
  public static resetInstance(): void {
    if (TokenManager.instance) {
      TokenManager.instance.clearToken();
    }
    TokenManager.instance = undefined;
  }
}

/**
 * 导出默认实例
 */
export const tokenManager = TokenManager.getInstance();
