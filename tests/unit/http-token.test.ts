import { afterEach, expect, test, vi } from 'vitest';
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  vi.resetModules();
  localStorage.clear();
});

test('浏览器禁用存储时仍可在内存管理 Token', async () => {
  vi.spyOn(window, 'localStorage', 'get').mockImplementation(() => {
    throw new DOMException('blocked', 'SecurityError');
  });
  const { tokenManager } = await import('@/utils/http/token');
  tokenManager.setToken('temporary');
  expect(tokenManager.getToken()).toBe('temporary');
  tokenManager.clearToken();
  expect(tokenManager.hasToken()).toBe(false);
});

test('默认实例创建后仍可配置自定义存储和认证头', async () => {
  const { TokenManager, tokenManager } = await import('@/utils/http/token');
  TokenManager.getInstance({
    storage: 'memory',
    key: 'custom',
    headerName: 'X-Login',
    prefix: 'Session ',
  });
  tokenManager.setToken('value');
  expect(tokenManager.getHeaderName()).toBe('X-Login');
  expect(tokenManager.getAuthHeader()).toBe('Session value');
  expect(localStorage.length).toBe(0);
});

test('自定义认证头在日志和缓存键中也识别为敏感字段', async () => {
  const { tokenManager } = await import('@/utils/http/token');
  const { maskHeaders, isSensitiveKey } = await import('@/utils/http/security');
  tokenManager.configure({ headerName: 'X-Login' });
  expect(isSensitiveKey('x-login')).toBe(true);
  expect(maskHeaders({ 'X-Login': 'value' })).toEqual({ 'X-Login': '********' });
});
