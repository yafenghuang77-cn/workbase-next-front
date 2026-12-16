import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';

import { HttpError } from '@/models/http';
import { QueryProvider } from '@/providers/QueryProvider';
import { httpEvents } from '@/utils/http/events';

/**
 * 触发一次变更的按钮
 * 点击后进入 pending，失败后恢复可用
 */
function MutationTrigger({ error }: { error: Error }) {
  const mutation = useMutation({
    mutationFn: () => Promise.reject(error),
    retry: false,
  });

  return (
    <button type="button" disabled={mutation.isPending} onClick={() => mutation.mutate()}>
      提交
    </button>
  );
}

/**
 * 挂载即发起一次查询
 */
function QueryTrigger({ error }: { error: Error }) {
  const query = useQuery({
    queryKey: ['failing-query', error.name],
    queryFn: () => Promise.reject(error),
    retry: false,
  });

  return <span>{query.isError ? 'error' : 'loading'}</span>;
}

const disposers: Array<() => void> = [];

function countErrorEvents() {
  const callback = vi.fn<(error: Error) => void>();
  httpEvents.onError(callback);
  disposers.push(() => httpEvents.offError(callback));
  return callback;
}

afterEach(() => {
  disposers.splice(0).forEach((dispose) => dispose());
});

test.each([
  ['变更', MutationTrigger, '提交'],
  ['查询', QueryTrigger, 'error'],
] as const)('%s抛出 HTTP 错误时不再重复触发 error 事件', async (_name, Trigger, settledText) => {
  const onError = countErrorEvents();
  const error = new HttpError('请求失败', { kind: 'http', status: 500, skipErrorNotify: true });

  render(
    <QueryProvider>
      <Trigger error={error} />
    </QueryProvider>,
  );

  if (Trigger === MutationTrigger) {
    fireEvent.click(screen.getByRole('button', { name: '提交' }));
  }
  await screen.findByText(settledText);

  expect(onError).not.toHaveBeenCalled();
});

test.each([
  ['变更', MutationTrigger, '提交'],
  ['查询', QueryTrigger, 'error'],
] as const)('%s抛出非 HTTP 错误时触发一次 error 事件', async (_name, Trigger, settledText) => {
  const onError = countErrorEvents();
  const error = new Error('本地校验失败');

  render(
    <QueryProvider>
      <Trigger error={error} />
    </QueryProvider>,
  );

  if (Trigger === MutationTrigger) {
    fireEvent.click(screen.getByRole('button', { name: '提交' }));
  }
  await screen.findByText(settledText);

  expect(onError).toHaveBeenCalledTimes(1);
  expect(onError.mock.calls[0]?.[0]).toBe(error);
});

test('本地异常不重试，临时服务不可用按上限重试', () => {
  const { result } = renderHook(() => useQueryClient(), { wrapper: QueryProvider });
  const retry = result.current.getDefaultOptions().queries?.retry;
  if (typeof retry !== 'function') throw new Error('缺少查询重试策略');
  expect(retry(0, new Error('输入不合法'))).toBe(false);
  const unavailable = new HttpError('不可用', { kind: 'http', status: 503 });
  expect(retry(0, unavailable)).toBe(true);
  expect(retry(2, unavailable)).toBe(false);
});
