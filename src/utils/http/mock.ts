/**
 * Mock 数据支持
 * 开发环境拦截特定接口返回预定义数据
 */

import type { ApiResponse } from '@/models/http';

/**
 * Mock 配置
 */
interface MockConfig {
  /** Mock 响应数据 */
  response: ApiResponse | ((url: string, data?: unknown) => ApiResponse);
  /** 延迟时间（毫秒） */
  delay?: number;
  /** 是否启用 */
  enabled?: boolean;
}

/**
 * Mock 管理器
 */
class MockManager {
  private static instance: MockManager;
  private mocks: Map<string, MockConfig>;
  private enabled: boolean;

  private constructor() {
    this.mocks = new Map();
    this.enabled = process.env.NODE_ENV === 'development';
  }

  public static getInstance(): MockManager {
    if (!MockManager.instance) {
      MockManager.instance = new MockManager();
    }
    return MockManager.instance;
  }

  /**
   * 注册 Mock
   */
  public register(url: string, config: MockConfig): void {
    this.mocks.set(url, { ...config, enabled: config.enabled ?? true });
  }

  /**
   * 移除 Mock
   */
  public remove(url: string): void {
    this.mocks.delete(url);
  }

  /**
   * 清空所有 Mock
   */
  public clear(): void {
    this.mocks.clear();
  }

  /**
   * 启用/禁用 Mock
   */
  public setEnabled(enabled: boolean): void {
    this.enabled = enabled;
  }

  /**
   * 检查是否有 Mock
   */
  public hasMock(url: string): boolean {
    if (!this.enabled) {
      return false;
    }

    const config = this.mocks.get(url);
    return config !== undefined && config.enabled !== false;
  }

  /**
   * 获取 Mock 响应
   */
  public async getMockResponse(url: string, data?: unknown): Promise<ApiResponse | null> {
    if (!this.hasMock(url)) {
      return null;
    }

    const config = this.mocks.get(url);
    if (!config) {
      return null;
    }

    // 延迟
    if (config.delay !== undefined && config.delay > 0) {
      await new Promise<void>((resolve) => {
        setTimeout(() => {
          resolve();
        }, config.delay);
      });
    }

    // 返回响应
    if (typeof config.response === 'function') {
      return config.response(url, data);
    }

    return config.response;
  }

  /**
   * 重置单例（仅用于测试）
   */
  public static resetInstance(): void {
    if (MockManager.instance) {
      MockManager.instance.clear();
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any, @typescript-eslint/no-unsafe-assignment
    MockManager.instance = null as any;
  }
}

/**
 * 导出单例实例
 */
export const mockManager = MockManager.getInstance();

/**
 * 便捷方法：注册 Mock
 */
export function mockRequest(
  url: string,
  response: ApiResponse | ((url: string, data?: unknown) => ApiResponse),
  options?: { delay?: number; enabled?: boolean },
): void {
  mockManager.register(url, {
    response,
    ...options,
  });
}

/**
 * 便捷方法：清除 Mock
 */
export function clearMock(url: string): void {
  mockManager.remove(url);
}

/**
 * 便捷方法：清空所有 Mock
 */
export function clearAllMocks(): void {
  mockManager.clear();
}
