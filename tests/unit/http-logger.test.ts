import { afterEach, expect, test, vi } from 'vitest';

import type { RequestMonitor } from '@/models/http';

const pinoMocks = vi.hoisted(() => {
  const records: Array<{ level: string; payload: Record<string, unknown>; message: string }> = [];
  const create = (level: string) => (payload: Record<string, unknown>, message: string) => {
    records.push({ level, payload, message });
  };
  return {
    records,
    factory: () => ({
      info: create('info'),
      error: create('error'),
      warn: create('warn'),
      debug: create('debug'),
    }),
  };
});

vi.mock('pino', () => ({
  default: pinoMocks.factory,
}));

import { logError, logRequest, logResponse } from '@/utils/http/logger';

const monitor: RequestMonitor = {
  requestId: 'request-id-1',
  url: '/api/test',
  method: 'GET',
  startTime: 0,
  endTime: 120,
  duration: 120,
};

afterEach(() => {
  pinoMocks.records.length = 0;
  vi.unstubAllEnvs();
});

test('请求日志中的请求头已脱敏', () => {
  vi.stubEnv('NODE_ENV', 'development');

  logRequest(monitor, {
    Authorization: 'Bearer secret-token-value',
    Cookie: 'session=secret-session',
    'X-Request-ID': 'request-id-1',
  });

  const record = pinoMocks.records[0];
  expect(record?.level).toBe('info');
  expect(record?.payload['headers']).toEqual({
    Authorization: '********',
    Cookie: '********',
    'X-Request-ID': 'request-id-1',
  });
  expect(JSON.stringify(record)).not.toContain('secret-token-value');
  expect(JSON.stringify(record)).not.toContain('secret-session');
});

test('响应日志不记录响应体', () => {
  vi.stubEnv('NODE_ENV', 'development');

  logResponse(monitor, 200);

  const record = pinoMocks.records[0];
  expect(record?.payload).toMatchObject({ status: 200, duration: 120, success: true });
  expect(record?.payload).not.toHaveProperty('data');
});

test('错误日志不记录堆栈', () => {
  vi.stubEnv('NODE_ENV', 'development');
  const error = new Error('boom');
  error.stack = 'Error: boom\n    at secretInternalFunction (/app/src/private.ts:1:1)';

  logError(monitor, error);

  const record = pinoMocks.records[0];
  expect(record?.level).toBe('error');
  expect(record?.payload['error']).toEqual({ name: 'Error', message: 'boom' });
  expect(JSON.stringify(record)).not.toContain('secretInternalFunction');
});

test('非开发环境不输出任何日志', () => {
  vi.stubEnv('NODE_ENV', 'production');

  logRequest(monitor, { Authorization: 'Bearer secret-token-value' });
  logResponse(monitor, 200);
  logError(monitor, new Error('boom'));

  expect(pinoMocks.records).toHaveLength(0);
});
