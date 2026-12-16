import { afterEach, expect, test, vi } from 'vitest';

import { QueueClearedError, requestQueue } from '@/utils/http/queue';

afterEach(() => {
  requestQueue.clear();
  vi.clearAllMocks();
});

test('队列按优先级排序，高优先级先执行', async () => {
  const executed: number[] = [];

  // 模拟有 1 个并发额度的场景
  requestQueue.setMaxConcurrent(1);

  // 添加不同优先级的任务
  const task1 = requestQueue.enqueue(async () => {
    executed.push(1);
    await new Promise((resolve) => {
      setTimeout(resolve, 10);
    });
    return 1;
  }, 0);

  const task2 = requestQueue.enqueue(async () => {
    executed.push(2);
    return 2;
  }, 10);

  const task3 = requestQueue.enqueue(async () => {
    executed.push(3);
    return 3;
  }, 5);

  await Promise.all([task1, task2, task3]);

  // 优先级: task2(10) > task3(5) > task1(0)
  // task1 先开始（先入队），task2 和 task3 在队列中
  // task1 完成后，task2 先执行（优先级最高）
  expect(executed).toEqual([1, 2, 3]);
});

test('同优先级任务保持先后顺序', async () => {
  const executed: number[] = [];

  requestQueue.setMaxConcurrent(1);

  const task1 = requestQueue.enqueue(async () => {
    executed.push(1);
    await new Promise((resolve) => {
      setTimeout(resolve, 10);
    });
    return 1;
  }, 5);

  const task2 = requestQueue.enqueue(async () => {
    executed.push(2);
    return 2;
  }, 5);

  const task3 = requestQueue.enqueue(async () => {
    executed.push(3);
    return 3;
  }, 5);

  await Promise.all([task1, task2, task3]);

  // 同优先级，先进先出
  expect(executed).toEqual([1, 2, 3]);
});

test('清空队列时等待中的任务以 QueueClearedError 拒绝', async () => {
  requestQueue.setMaxConcurrent(1);

  const task1 = requestQueue.enqueue(async () => {
    await new Promise((resolve) => {
      setTimeout(resolve, 50);
    });
    return 1;
  });

  const task2Promise = requestQueue.enqueue(async () => 2);
  const task3Promise = requestQueue.enqueue(async () => 3);

  // 立即捕获 task2 和 task3 的拒绝
  const task2 = task2Promise.catch((error: unknown) => error);
  const task3 = task3Promise.catch((error: unknown) => error);

  // task1 正在执行，task2 和 task3 在队列中
  requestQueue.clear();

  await expect(task1).resolves.toBe(1); // 已执行的任务不受影响
  expect(await task2).toBeInstanceOf(QueueClearedError);
  expect(await task3).toBeInstanceOf(QueueClearedError);
});

test('任务同步抛错时归还并发额度', async () => {
  requestQueue.setMaxConcurrent(2);

  const task1 = requestQueue.enqueue(() => {
    throw new Error('Sync error');
  });

  const task2 = requestQueue.enqueue(async () => 'success');

  await expect(task1).rejects.toThrow('Sync error');
  await expect(task2).resolves.toBe('success');

  expect(requestQueue.getStatus().running).toBe(0);
});

test('任务出队和清空时释放等待期间的监听器', async () => {
  const { signal } = new AbortController();
  const remove = vi.spyOn(signal, 'removeEventListener');
  requestQueue.setMaxConcurrent(1);
  const running = requestQueue.enqueue(() => Promise.resolve(1), 0, signal);
  const queued = requestQueue.enqueue(() => Promise.resolve(2), 0, signal);
  requestQueue.clear();
  await expect(queued).rejects.toBeInstanceOf(QueueClearedError);
  await running;
  expect(remove).toHaveBeenCalledTimes(2);
});

test('非法并发额度不会破坏现有队列', () => {
  const original = requestQueue.getStatus().maxConcurrent;
  try {
    for (const limit of [0, -1, 1.5, NaN, Infinity]) {
      expect(() => requestQueue.setMaxConcurrent(limit)).toThrow(RangeError);
      expect(requestQueue.getStatus().maxConcurrent).toBe(original);
    }
  } finally {
    requestQueue.setMaxConcurrent(original);
  }
});
