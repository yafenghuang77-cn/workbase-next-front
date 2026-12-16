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

test('错误日志在开发环境记录完整堆栈', () => {
  vi.stubEnv('NODE_ENV', 'development');
  const error = new Error('boom');
  error.stack = 'Error: boom\n    at secretInternalFunction (/app/src/private.ts:1:1)';

  logError(monitor, error);

  const record = pinoMocks.records[0];
  expect(record?.level).toBe('error');
  const errorPayload = record?.payload['error'] as {
    name: string;
    message: string;
    stack?: string;
  };
  expect(errorPayload).toMatchObject({ name: 'Error', message: 'boom' });
  expect(errorPayload.stack).toContain('secretInternalFunction');
});

test('错误日志在生产环境只记录前3行堆栈', () => {
  vi.stubEnv('NODE_ENV', 'production');
  const error = new Error('boom');
  error.stack = 'Error: boom\n    at line1\n    at line2\n    at line3\n    at line4\n    at line5';

  logError(monitor, error);

  const record = pinoMocks.records[0];
  expect(record?.level).toBe('error');
  const errorPayload = record?.payload['error'] as { stack?: string };
  const stack = errorPayload.stack ?? '';
  expect(stack.split('\n')).toHaveLength(3);
  expect(stack).toContain('line1');
  expect(stack).toContain('line2');
  expect(stack).not.toContain('line4');
});
