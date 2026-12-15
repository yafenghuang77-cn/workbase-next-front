/**
 * Token 管理器（单例模式）
 * 负责 Token 的读取、存储、清除和过期检测
 */

import type { TokenConfig } from '@/models/http';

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
  private static instance: TokenManager;
  private token: string | null = null;
  private config: Required<TokenConfig>;

  private constructor(config?: TokenConfig) {
    this.config = { ...DEFAULT_CONFIG, ...config };
    // 从存储中恢复 Token
    this.loadFromStorage();
  }

  /**
   * 获取单例实例
   */
  public static getInstance(config?: TokenConfig): TokenManager {
    if (!TokenManager.instance) {
      TokenManager.instance = new TokenManager(config);
    }
    return TokenManager.instance;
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
    this.token = token;
    this.saveToStorage(token);
  }

  /**
   * 清除 Token
   */
  public clearToken(): void {
    this.token = null;
    this.removeFromStorage();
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
      const token = storage.getItem(this.config.key);
      if (token) {
        this.token = token;
      }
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

    switch (this.config.storage) {
      case 'localStorage':
        return window.localStorage;
      case 'sessionStorage':
        return window.sessionStorage;
      case 'memory':
        return null;
      default:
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
    // eslint-disable-next-line @typescript-eslint/no-explicit-any, @typescript-eslint/no-unsafe-assignment
    TokenManager.instance = null as any;
  }
}

/**
 * 导出默认实例
 */
export const tokenManager = TokenManager.getInstance();
