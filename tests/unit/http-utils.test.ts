import { afterEach, expect, test, vi } from 'vitest';

import { getCsrfTokenFromCookie } from '@/utils/http/csrf';
import {
  createRequestMonitor,
  finishRequestMonitor,
  getRequestDuration,
} from '@/utils/http/monitor';
import { maskHeaders, maskSensitiveData } from '@/utils/http/security';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  // 清除测试写入的 Cookie
  document.cookie = 'csrftoken=; expires=Thu, 01 Jan 1970 00:00:00 GMT';
});

test('监控对象在完成时原地更新，耗时可被读取', () => {
  const monitor = createRequestMonitor('/api/test', 'get');

  expect(getRequestDuration(monitor)).toBeUndefined();

  const result = finishRequestMonitor(monitor, 200, true);

  expect(result).toBe(monitor);
  expect(typeof monitor.duration).toBe('number');
  expect(monitor.endTime).toBeDefined();
  expect(monitor.status).toBe(200);
  expect(monitor.success).toBe(true);
  expect(getRequestDuration(monitor)).toBe(monitor.duration);
});

test('已完成的监控对象不会被再次覆盖', () => {
  const monitor = createRequestMonitor('/api/test', 'GET');
  finishRequestMonitor(monitor, 200, true);
  const finishedAt = monitor.endTime;

  finishRequestMonitor(monitor, 0, false);

  expect(monitor.endTime).toBe(finishedAt);
  expect(monitor.status).toBe(200);
  expect(monitor.success).toBe(true);
});

test('Cookie 值包含等号时完整读取', () => {
  document.cookie = 'csrftoken=abc==';
  expect(getCsrfTokenFromCookie()).toBe('abc==');
});

test('Cookie 值包含等号且经过编码时正确解码', () => {
  document.cookie = `csrftoken=${encodeURIComponent('a=b+c')}`;
  expect(getCsrfTokenFromCookie()).toBe('a=b+c');
});

test('Cookie 值编码非法时返回原始值', () => {
  document.cookie = 'csrftoken=%E0%A4%A';
  expect(getCsrfTokenFromCookie()).toBe('%E0%A4%A');
});

test('Cookie 不存在时返回 null', () => {
  expect(getCsrfTokenFromCookie('missing_cookie')).toBeNull();
});

test('敏感字段整体脱敏，不保留首尾字符', () => {
  const masked = maskSensitiveData({
    token: 'eyJhbGciOiJIUzI1NiJ9.secret',
    password: 'hunter2',
    apiKey: 'sk-live-123456',
    username: 'alice',
  });

  expect(masked).toEqual({
    token: '********',
    password: '********',
    apiKey: '********',
    username: 'alice',
  });
});

test('嵌套对象、数组和循环引用都能安全脱敏', () => {
  const input: Record<string, unknown> = {
    user: { name: 'alice', accessToken: 'token-value' },
    list: [{ refreshToken: 'refresh-value' }, 'plain'],
  };
  input['self'] = input;

  const masked = maskSensitiveData(input) as Record<string, unknown>;

  expect(masked['user']).toEqual({ name: 'alice', accessToken: '********' });
  expect(masked['list']).toEqual([{ refreshToken: '********' }, 'plain']);
  expect(masked['self']).toBe('[Circular]');
});

test('请求头脱敏保留普通字段', () => {
  const masked = maskHeaders({
    Authorization: 'Bearer secret-token-value',
    Cookie: 'session=abc',
    'Content-Type': 'application/json',
  });

  expect(masked).toEqual({
    Authorization: '********',
    Cookie: '********',
    'Content-Type': 'application/json',
  });
});
