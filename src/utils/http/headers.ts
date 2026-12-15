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
 */
export function mergeHeaders(...headers: Array<GlobalHeaders | undefined>): GlobalHeaders {
  // eslint-disable-next-line @typescript-eslint/no-unsafe-return
  return Object.assign({}, ...headers.filter(Boolean));
}
