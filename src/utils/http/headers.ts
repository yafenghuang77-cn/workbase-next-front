/**
 * 请求头管理工具
 * 管理全局和局部请求头
 */

import type { GlobalHeaders } from '@/models/http';

/**
 * 全局请求头
 */
let globalHeaders: GlobalHeaders = {};

/**
 * 设置全局请求头
 */
export function setGlobalHeaders(headers: GlobalHeaders): void {
  globalHeaders = { ...globalHeaders, ...headers };
}

/**
 * 获取全局请求头
 */
export function getGlobalHeaders(): GlobalHeaders {
  return { ...globalHeaders };
}

/**
 * 移除指定的全局请求头
 */
export function removeGlobalHeader(key: string): void {
  delete globalHeaders[key];
}

/**
 * 清空所有全局请求头
 */
export function clearGlobalHeaders(): void {
  globalHeaders = {};
}

/**
 * 合并请求头
 * 优先级：局部 > 全局
 * 只在实际需要时才拷贝 globalHeaders
 */
export function mergeHeaders(...headers: Array<GlobalHeaders | undefined>): GlobalHeaders {
  const filtered = headers.filter((h): h is GlobalHeaders => h !== undefined);
  if (filtered.length === 0) {
    return {};
  }
  const result: GlobalHeaders = {};
  for (const header of filtered) {
    Object.assign(result, header);
  }
  return result;
}
