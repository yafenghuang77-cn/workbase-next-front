import type { GlobalHeaders } from '@/models/http';

import { changeRequestScope } from './scope';

const globalHeaders = new Headers();
// 未知业务头默认参与隔离，仅排除明确不改变返回数据的追踪字段。
const traceHeaders = new Set([
  'traceparent',
  'tracestate',
  'x-trace-id',
  'x-request-id',
  'x-correlation-id',
]);
function affectsScope(name: string) {
  return !traceHeaders.has(name.toLowerCase());
}

export function setGlobalHeaders(headers: GlobalHeaders): void {
  let changed = false;
  for (const [name, value] of new Headers(headers)) {
    if (globalHeaders.get(name) !== value) {
      globalHeaders.set(name, value);
      if (affectsScope(name)) changed = true;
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
    if (affectsScope(key)) changeRequestScope();
  }
}

export function clearGlobalHeaders(): void {
  const keys = [...globalHeaders.keys()];
  if (!keys.length) return;
  for (const key of keys) globalHeaders.delete(key);
  if (keys.some(affectsScope)) changeRequestScope();
}

export function mergeHeaders(...sources: Array<GlobalHeaders | undefined>): GlobalHeaders {
  const headers = new Headers();
  for (const source of sources) {
    if (source) for (const [key, value] of Object.entries(source)) headers.set(key, value);
  }
  return Object.fromEntries(headers);
}
