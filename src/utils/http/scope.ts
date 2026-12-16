// 仅公开版本号，避免将认证头和 Token 写入查询键。
let version = 0;
const listeners = new Set<() => void>();

export function getRequestScope() {
  return version;
}

export function subscribeRequestScope(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function changeRequestScope() {
  version++;
  for (const listener of listeners) listener();
}
