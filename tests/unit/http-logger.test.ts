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

import { HttpError } from '@/models/http';
import { emitHttpLog } from '@/utils/http/logger';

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

  emitHttpLog(monitor, {
    requestHeaders: {
      Authorization: 'Bearer secret-token-value',
      Cookie: 'session=secret-session',
      'X-Request-ID': 'request-id-1',
    },
  });

  const record = pinoMocks.records[0];
  expect(record?.level).toBe('info');
  expect(record?.payload['request']).toMatchObject({
    headers: {
      Authorization: '********',
      Cookie: '********',
      'X-Request-ID': 'request-id-1',
    },
  });
  expect(JSON.stringify(record)).not.toContain('secret-token-value');
  expect(JSON.stringify(record)).not.toContain('secret-session');
});

test('成功日志记录状态码、耗时和结果', () => {
  vi.stubEnv('NODE_ENV', 'development');

  emitHttpLog(monitor, {
    requestHeaders: {},
    responseStatus: 200,
  });

  const record = pinoMocks.records[0];
  expect(record?.payload).toMatchObject({ status: 200, duration: 120, outcome: 'success' });
  expect(record?.payload).not.toHaveProperty('response');
});

test('错误日志不再记录堆栈', () => {
  vi.stubEnv('NODE_ENV', 'production');
  const error = new HttpError('boom', { kind: 'http', status: 500 });
  error.stack = 'Error: boom\n    at line1\n    at line2\n    at line3\n    at line4\n    at line5';

  emitHttpLog(monitor, {
    requestHeaders: {},
    error,
  });

  const record = pinoMocks.records[0];
  expect(record?.level).toBe('error');
  expect(record?.payload['error']).toMatchObject({ name: 'HttpError', kind: 'http' });
  expect(record?.payload['error']).not.toHaveProperty('stack');
  expect(JSON.stringify(record)).not.toContain('line1');
});

test('URL、参数、FormData 和嵌套对象统一脱敏并保留普通关键词', () => {
  const form = new FormData();
  form.append('password', 'secret-form');
  form.append('keyword', 'visible-form');
  emitHttpLog(
    { ...monitor, url: '/users?%74oken=secret-url&keyword=visible-url' },
    {
      requestHeaders: { 'X-API-Key': 'secret-header' },
      requestParams: { apiKey: 'secret-param', monkey: 'visible-param' },
      requestBody: form,
      responseBody: { clientSecret: 'secret-response', keyword: 'visible-response' },
    },
  );
  const log = JSON.stringify(pinoMocks.records);
  expect(log).not.toContain('secret-');
  for (const key of ['visible-form', 'visible-url', 'visible-param', 'visible-response'])
    expect(log).toContain(key);
});
