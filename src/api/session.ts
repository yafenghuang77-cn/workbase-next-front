import { z } from 'zod';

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
}
