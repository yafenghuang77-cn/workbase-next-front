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
