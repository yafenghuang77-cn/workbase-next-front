import { nanoid } from 'nanoid';
import { z } from 'zod';

import { changeRequestScope } from '@/utils/http/scope';

const sessionEventKey = 'workbase:session-change';

export function subscribeSessionChanges(onChange: () => void = changeRequestScope) {
  const sync = (event: StorageEvent) => {
    if (event.key === sessionEventKey) onChange();
  };
  window.addEventListener('storage', sync);
  return () => window.removeEventListener('storage', sync);
}

// Cookie 由服务端管理，登录和切换账号成功后也应调用此入口。
export function notifySessionChanged() {
  if (typeof window === 'undefined') return;
  changeRequestScope();
  try {
    window.localStorage.setItem(sessionEventKey, nanoid());
  } catch {
    // 存储受限时仍完成当前页面的缓存失效。
  }
}

const profile = z.object({ name: z.string().trim().min(1) });

export async function readSession(path: string, signal: AbortSignal) {
  const response = await fetch(path, {
    signal,
    cache: 'no-store',
    mode: 'same-origin',
    redirect: 'error',
  });
  if (response.status === 401 || response.status === 204) return null;
  if (!response.ok) throw new Error('Session unavailable');
  return profile.parse(await response.json()).name;
}

export async function logout(path: string) {
  const response = await fetch(path, {
    method: 'POST',
    mode: 'same-origin',
    redirect: 'error',
  });
  if (!response.ok && response.status !== 401) throw new Error('Logout failed');
  notifySessionChanged();
}
