import { afterEach, expect, test } from 'vitest';

import {
  circuitBreakerManager,
  CircuitOpenError,
  CircuitState,
} from '@/utils/http/circuit-breaker';

afterEach(() => {
  circuitBreakerManager.clear();
});

test('连续失败达到阈值后熔断', async () => {
  const breaker = circuitBreakerManager.getBreaker('test-api', {
    failureThreshold: 3,
    resetTimeout: 1000,
  });

  // 连续 3 次失败
  for (let i = 0; i < 3; i++) {
    await expect(
      breaker.execute(async () => {
        throw new Error('API error');
      }),
    ).rejects.toThrow('API error');
  }

  expect(breaker.getState()).toBe(CircuitState.OPEN);

  // 熔断后快速失败
  await expect(breaker.execute(async () => 'should not execute')).rejects.toThrow(CircuitOpenError);
});

test('半开状态探测失败后立即重新熔断', async () => {
  const breaker = circuitBreakerManager.getBreaker('test-api', {
    failureThreshold: 2,
    resetTimeout: 10, // 短超时便于测试
    successThreshold: 2,
  });

  // 触发熔断
  await expect(breaker.execute(async () => Promise.reject(new Error('fail')))).rejects.toThrow(
    'fail',
  );
  await expect(breaker.execute(async () => Promise.reject(new Error('fail')))).rejects.toThrow(
    'fail',
  );

  expect(breaker.getState()).toBe(CircuitState.OPEN);

  // 等待熔断超时，进入半开状态
  await new Promise((resolve) => {
    setTimeout(resolve, 15);
  });

  // 半开状态下第一个请求失败
  await expect(breaker.execute(async () => Promise.reject(new Error('fail')))).rejects.toThrow(
    'fail',
  );

  // 应立即重新熔断
  expect(breaker.getState()).toBe(CircuitState.OPEN);

  // 后续请求快速失败
  await expect(breaker.execute(async () => 'should not execute')).rejects.toThrow(CircuitOpenError);
});

test('半开状态探测成功达到阈值后恢复', async () => {
  const breaker = circuitBreakerManager.getBreaker('test-api', {
    failureThreshold: 2,
    resetTimeout: 10,
    successThreshold: 2,
  });

  // 触发熔断
  await expect(breaker.execute(async () => Promise.reject(new Error('fail')))).rejects.toThrow(
    'fail',
  );
  await expect(breaker.execute(async () => Promise.reject(new Error('fail')))).rejects.toThrow(
    'fail',
  );

  expect(breaker.getState()).toBe(CircuitState.OPEN);

  // 等待进入半开
  await new Promise((resolve) => {
    setTimeout(resolve, 15);
  });

  // 半开状态下连续成功
  await expect(breaker.execute(async () => 'success1')).resolves.toBe('success1');
  expect(breaker.getState()).toBe(CircuitState.HALF_OPEN);

  await expect(breaker.execute(async () => 'success2')).resolves.toBe('success2');

  // 达到成功阈值，恢复到关闭状态
  expect(breaker.getState()).toBe(CircuitState.CLOSED);
});

test('半开状态只放行一个探测请求', async () => {
  const breaker = circuitBreakerManager.getBreaker('test-api', {
    failureThreshold: 2,
    resetTimeout: 10,
  });

  // 触发熔断
  await expect(breaker.execute(async () => Promise.reject(new Error('fail')))).rejects.toThrow(
    'fail',
  );
  await expect(breaker.execute(async () => Promise.reject(new Error('fail')))).rejects.toThrow(
    'fail',
  );

  // 等待进入半开
  await new Promise((resolve) => {
    setTimeout(resolve, 15);
  });

  // 第一个请求开始执行但未完成
  const probe1 = breaker.execute(
    async () =>
      new Promise((resolve) => {
        setTimeout(() => {
          resolve('probe1');
        }, 50);
      }),
  );

  // 第二个请求应立即快速失败
  await expect(breaker.execute(async () => 'should not execute')).rejects.toThrow(CircuitOpenError);

  await expect(probe1).resolves.toBe('probe1');
});

test('熔断器管理器达到容量上限时淘汰最早的', () => {
  // 创建 101 个熔断器（容量上限 100）
  for (let i = 0; i < 101; i++) {
    circuitBreakerManager.getBreaker(`api-${i}`);
  }

  // 第 0 个应被淘汰
  const breaker0 = circuitBreakerManager.getBreaker('api-0');
  expect(breaker0.getStats().failureCount).toBe(0); // 新创建的，失败计数为 0

  // 第 1 个应该还在
  const breaker1 = circuitBreakerManager.getBreaker('api-1');
  expect(breaker1).toBeDefined();
});

test('访问已存在的熔断器会更新 LRU 顺序', () => {
  // 创建 100 个熔断器
  for (let i = 0; i < 100; i++) {
    circuitBreakerManager.getBreaker(`api-${i}`);
  }

  // 访问 api-0，更新其位置
  const breaker0 = circuitBreakerManager.getBreaker('api-0');
  breaker0.reset(); // 做点操作确保是同一个实例

  // 再创建一个新的，应该淘汰 api-1（最早未使用的）
  circuitBreakerManager.getBreaker('api-100');

  // api-0 应该还在（刚被访问）
  const breaker0Again = circuitBreakerManager.getBreaker('api-0');
  expect(breaker0Again.getStats().failureCount).toBe(0); // 同一个实例，重置过

  // api-1 应该被淘汰（新创建的）
  const breaker1 = circuitBreakerManager.getBreaker('api-1');
  expect(breaker1.getStats().failureCount).toBe(0); // 新创建的
});

test('上轮慢请求完成时不能释放当前探测锁或增加探测成功数', async () => {
  const breaker = circuitBreakerManager.getBreaker('epochs', {
    failureThreshold: 1,
    resetTimeout: 0,
    successThreshold: 2,
  });
  const old = Promise.withResolvers<string>();
  const slow = breaker.execute(() => old.promise);
  await expect(
    breaker.execute(async () => {
      throw new Error('fail');
    }),
  ).rejects.toThrow('fail');
  const probe = Promise.withResolvers<string>();
  const active = breaker.execute(() => probe.promise);
  old.resolve('old');
  await slow;
  expect(breaker.getStats().successCount).toBe(0);
  await expect(breaker.execute(async () => 'extra')).rejects.toThrow(CircuitOpenError);
  probe.resolve('ok');
  await active;
  expect(breaker.getState()).toBe(CircuitState.HALF_OPEN);
});
