import { expect, test } from 'vitest';

import { isApiResponse } from '@/utils/http/response';

test('isApiResponse 检查 code、data 和 message 字段', () => {
  expect(isApiResponse({ code: 0, data: 'test', message: 'success' })).toBe(true);
  expect(isApiResponse({ code: 1, data: null, message: 'error' })).toBe(true);
  expect(isApiResponse({ code: 0, data: { nested: true }, message: '' })).toBe(true);
});

test('isApiResponse 对缺少字段的对象返回 false', () => {
  expect(isApiResponse({ code: 0 })).toBe(false);
  expect(isApiResponse({ code: 0, data: 'test' })).toBe(false);
  expect(isApiResponse({ data: 'test', message: 'ok' })).toBe(false);
  expect(isApiResponse({ code: '0', data: 'test', message: 'ok' })).toBe(false);
  expect(isApiResponse({ code: 0, data: 'test', message: 123 })).toBe(false);
});

test('isApiResponse 对非对象返回 false', () => {
  expect(isApiResponse(null)).toBe(false);
  expect(isApiResponse(undefined)).toBe(false);
  expect(isApiResponse('string')).toBe(false);
  expect(isApiResponse(123)).toBe(false);
  expect(isApiResponse([])).toBe(false);
});
