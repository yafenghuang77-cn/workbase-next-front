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
  'accessToken',
  'refreshToken',
  'secret',
  'secretKey',
  'apiKey',
  'authorization',
  'cookie',
  'session',
  'credential',
  'private',
  'privateKey',
  'cert',
  'certificate',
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

/**
 * 检查字段是否敏感
 */
function isSensitiveKey(key: string, sensitiveKeys: string[]): boolean {
  const lowerKey = key.toLowerCase();
  return sensitiveKeys.some((pattern) => lowerKey.includes(pattern.toLowerCase()));
}

/**
 * 脱敏单个值
 */
function maskValue(value: unknown, maskChar: string): string {
  if (typeof value === 'string') {
    if (value.length <= 4) {
      return maskChar.repeat(value.length);
    }
    // 保留前后各 2 个字符
    return (
      value.substring(0, 2) + maskChar.repeat(value.length - 4) + value.substring(value.length - 2)
    );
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
