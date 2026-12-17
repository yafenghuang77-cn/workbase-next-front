import type { Route } from 'next';

export function isSitePath(value: string | undefined): value is `/${string}` {
  return !!value && /^\/(?![/\\])[^\s\\]*$/.test(value);
}

// 动态入口只允许站内路径或 HTTP(S) 链接。默认入口仍由 typedRoutes 检查。
export function appLink(value: string | undefined, fallback: Route): Route {
  if (!value) return fallback;
  if (isSitePath(value) || (/^https?:\/\//i.test(value) && URL.canParse(value))) {
    return value as Route;
  }
  return fallback;
}
