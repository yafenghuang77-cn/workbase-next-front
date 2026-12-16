// @vitest-environment node
import { afterEach, expect, test, vi } from 'vitest';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

test('未指定语言时使用简体中文', async () => {
  vi.stubEnv('APP_LOCALE', undefined);
  const { env } = await import('@/config/env');
  expect(env.APP_LOCALE).toBe('zh-CN');
});

test('可切换为英文', async () => {
  vi.stubEnv('APP_LOCALE', 'en-US');
  const { env } = await import('@/config/env');
  expect(env.APP_LOCALE).toBe('en-US');
});

test('无效语言在配置加载时被拒绝', async () => {
  vi.stubEnv('APP_LOCALE', 'invalid');
  await expect(import('@/config/env')).rejects.toThrow('APP_LOCALE');
});

test('服务端与客户端的额外可信源分别校验并统一为 origin', async () => {
  vi.stubEnv('TRUSTED_API_ORIGINS', 'https://API.example.org:443/');
  vi.stubEnv(
    'NEXT_PUBLIC_TRUSTED_API_ORIGINS',
    'https://data.example.org/, https://other.example.org:8443',
  );
  const { env } = await import('@/config/env');
  expect(env.TRUSTED_API_ORIGINS).toEqual(['https://api.example.org']);
  expect(env.NEXT_PUBLIC_TRUSTED_API_ORIGINS).toEqual([
    'https://data.example.org',
    'https://other.example.org:8443',
  ]);
});

test('登录跳转只允许站内地址', async () => {
  vi.stubEnv('LOGIN_PATH', '//outside.example.org/sso');
  await expect(import('@/config/env')).rejects.toThrow('LOGIN_PATH');
});
