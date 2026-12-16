/**
 * 敏感信息脱敏工具
 * 日志输出时自动脱敏敏感字段
 */

/**
 * 默认敏感字段列表
 */
const DEFAULT_SENSITIVE_KEYS = [
  'password',
  'passwd',
  'pwd',
  'token',
  'accesstoken',
  'access_token',
  'refreshtoken',
  'refresh_token',
  'idtoken',
  'id_token',
  'bearertoken',
  'bearer_token',
  'secret',
  'secretkey',
  'secret_key',
  'apikey',
  'api_key',
  'authorization',
  'cookie',
  'session',
  'sessionid',
  'session_id',
  'credential',
  'credentials',
  'private',
  'privatekey',
  'private_key',
  'cert',
  'certificate',
  'auth',
  'key',
];

/**
 * 脱敏配置
 */
interface MaskConfig {
  /** 敏感字段列表 */
  sensitiveKeys?: string[];
  /** 脱敏字符 */
  maskChar?: string;
  /** 是否启用 */
  enabled?: boolean;
}

// 已配置过的认证头也要覆盖切换配置前发出、尚未完成的请求。
const exactSegments = new Set(['key', 'auth', 'cert', 'private']);
const authHeaders = new Set<string>();
export function registerAuthHeader(name: string) {
  authHeaders.add(name.toLowerCase());
}

/**
 * 检查字段是否敏感
 */
export function isSensitiveKey(
  key: string,
  sensitiveKeys: string[] = DEFAULT_SENSITIVE_KEYS,
): boolean {
  const lowerKey = key.toLowerCase();
  if (authHeaders.has(lowerKey)) return true;
  const segments = key
    .replace(/([a-z0-9])([A-Z])/g, '$1_$2')
    .toLowerCase()
    .split(/[^a-z0-9]+/);
  const compact = segments.join('');
  const words = new Set(segments);
  return sensitiveKeys.some((pattern) => {
    const name = pattern.toLowerCase();
    if (exactSegments.has(name)) return words.has(name);
    return lowerKey.includes(name) || compact.includes(name.replace(/[^a-z0-9]/g, ''));
  });
}

/**
 * 脱敏单个值
 * 敏感值一律整体替换，不保留首尾字符：
 * Token、密钥的片段也可能被用于关联或还原
 */
function maskValue(value: unknown, maskChar: string): string {
  if (typeof value === 'string' && value.length === 0) {
    return '';
  }
  return maskChar.repeat(8);
}

/**
 * 递归脱敏对象
 */
function maskObjectRecursive(
  obj: unknown,
  sensitiveKeys: string[],
  maskChar: string,
  visited: WeakSet<object>,
): unknown {
  // 防止循环引用
  if (obj && typeof obj === 'object') {
    if (visited.has(obj)) {
      return '[Circular]';
    }
    visited.add(obj);
  }

  // 处理 null 和基本类型
  if (obj === null || typeof obj !== 'object') {
    return obj;
  }

  // 处理数组
  if (Array.isArray(obj)) {
    return obj.map((item) => maskObjectRecursive(item, sensitiveKeys, maskChar, visited));
  }

  // 处理对象
  const masked: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (isSensitiveKey(key, sensitiveKeys)) {
      masked[key] = maskValue(value, maskChar);
    } else if (value && typeof value === 'object') {
      masked[key] = maskObjectRecursive(value, sensitiveKeys, maskChar, visited);
    } else {
      masked[key] = value;
    }
  }

  return masked;
}

/**
 * 脱敏数据
 */
export function maskSensitiveData(data: unknown, config?: MaskConfig): unknown {
  const enabled = config?.enabled ?? true;
  if (!enabled) {
    return data;
  }

  const sensitiveKeys = config?.sensitiveKeys ?? DEFAULT_SENSITIVE_KEYS;
  const maskChar = config?.maskChar ?? '*';

  return maskObjectRecursive(data, sensitiveKeys, maskChar, new WeakSet());
}

/**
 * 脱敏请求头
 */
export function maskHeaders(
  headers: Record<string, string>,
  config?: MaskConfig,
): Record<string, string> {
  return maskSensitiveData(headers, config) as Record<string, string>;
}

/**
 * 脱敏请求体
 */
export function maskRequestBody(body: unknown, config?: MaskConfig): unknown {
  return maskSensitiveData(body, config);
}

export function maskParams(params: Record<string, string | number | boolean>) {
  return Object.fromEntries(
    Object.entries(params).map(([name, value]) => [
      name,
      isSensitiveKey(name) ? '********' : value,
    ]),
  );
}

// 保留原始路径、顺序及重复参数；片段不会发送给服务器。
export function maskUrl(url: string): string {
  const path = url.split('#', 1)[0] ?? '';
  const start = path.indexOf('?');
  if (start < 0) return path;
  const query = path
    .slice(start + 1)
    .split('&')
    .map((entry) => {
      const name = new URLSearchParams(entry).keys().next().value;
      if (!name || !isSensitiveKey(name)) return entry;
      return `${encodeURIComponent(name)}=********`;
    });
  return path.slice(0, start + 1) + query.join('&');
}
