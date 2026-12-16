// @vitest-environment node
import { expect, test, vi } from 'vitest';

import { get } from '@/utils/http/client';
vi.mock('@/utils/http/logger', () => ({ emitHttpLog: vi.fn<() => void>() }));
test('一个上游占满队列不阻塞其他服务', async () => {
  const gate = Promise.withResolvers<void>();
  const send = vi.fn<typeof fetch>().mockImplementation(async () => {
    await gate.promise;
    return new Response(null, { status: 204 });
  });
  vi.stubGlobal('fetch', send);
  const tasks = Array.from({ length: 7 }, () => get('https://a.example.org/one'));
  tasks.push(get('https://b.example.org/two'));
  try {
    expect(send).toHaveBeenCalledTimes(7);
    expect(send.mock.calls[6]?.[0]).toBe('https://b.example.org/two');
  } finally {
    gate.resolve();
    await Promise.all(tasks);
    vi.unstubAllGlobals();
  }
});
