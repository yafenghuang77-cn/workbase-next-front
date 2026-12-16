import type { GlobalHeaders } from '@/models/http';

import { changeRequestScope } from './scope';

const globalHeaders = new Headers();

export function setGlobalHeaders(headers: GlobalHeaders): void {
  let changed = false;
  for (const [name, value] of new Headers(headers)) {
    if (globalHeaders.get(name) !== value) {
      globalHeaders.set(name, value);
      changed = true;
    }
  }
  if (changed) changeRequestScope();
}

export function getGlobalHeaders(): GlobalHeaders {
  return Object.fromEntries(globalHeaders);
}

export function removeGlobalHeader(key: string): void {
  if (globalHeaders.has(key)) {
    globalHeaders.delete(key);
    changeRequestScope();
  }
}

export function clearGlobalHeaders(): void {
  const keys = [...globalHeaders.keys()];
  if (!keys.length) return;
  for (const key of keys) globalHeaders.delete(key);
  changeRequestScope();
}

export function mergeHeaders(...sources: Array<GlobalHeaders | undefined>): GlobalHeaders {
  const headers = new Headers();
  for (const source of sources) {
    if (source) for (const [key, value] of Object.entries(source)) headers.set(key, value);
  }
  return Object.fromEntries(headers);
}
