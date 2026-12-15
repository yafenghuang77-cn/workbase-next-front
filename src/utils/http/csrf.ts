/**
 * CSRF 防护工具
 * 自动从 Cookie 读取 CSRF Token 并添加到请求头
 */

/**
 * 默认配置
 */
const DEFAULT_CONFIG = {
  cookieName: 'csrftoken',
  headerName: 'X-CSRF-Token',
  methods: ['POST', 'PUT', 'PATCH', 'DELETE'] as const,
};

/**
 * 从 Cookie 读取 CSRF Token
 */
export function getCsrfTokenFromCookie(
  cookieName: string = DEFAULT_CONFIG.cookieName,
): string | null {
  if (typeof document === 'undefined') {
    return null;
  }

  const cookies = document.cookie.split(';');
  for (const cookie of cookies) {
    const [name, value] = cookie.trim().split('=');
    if (name === cookieName) {
      return decodeURIComponent(value ?? '');
    }
  }

  return null;
}

/**
 * 检查请求方法是否需要 CSRF Token
 */
export function needsCsrfToken(method: string): boolean {
  const upperMethod = method.toUpperCase();
  return DEFAULT_CONFIG.methods.includes(upperMethod as (typeof DEFAULT_CONFIG.methods)[number]);
}

/**
 * 添加 CSRF Token 到请求头
 */
export function addCsrfToken(
  headers: Record<string, string>,
  method: string,
  options?: {
    cookieName?: string;
    headerName?: string;
  },
): void {
  if (!needsCsrfToken(method)) {
    return;
  }

  const cookieName = options?.cookieName ?? DEFAULT_CONFIG.cookieName;
  const headerName = options?.headerName ?? DEFAULT_CONFIG.headerName;

  const token = getCsrfTokenFromCookie(cookieName);
  if (token) {
    headers[headerName] = token;
  }
}
