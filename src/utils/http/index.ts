/**
 * HTTP 工具统一导出
 */

// 客户端
export { del, get, HttpClient, patch, post, put, request } from './client';

// Token 管理
export { TokenManager, tokenManager } from './token';

// 事件系统
export { HttpEventEmitter, httpEvents } from './events';

// 请求头管理
export {
  clearGlobalHeaders,
  getGlobalHeaders,
  mergeHeaders,
  removeGlobalHeader,
  setGlobalHeaders,
} from './headers';

// 响应处理
export { defaultIsSuccess, handleResponse, isResponseSuccess } from './response';

// 错误处理
export {
  createHttpError,
  formatErrorMessage,
  handleError,
  isCancelError,
  isNetworkError,
  isTimeoutError,
} from './error';

// 请求监控
export {
  createRequestMonitor,
  finishRequestMonitor,
  generateRequestId,
  getRequestDuration,
} from './monitor';

// 日志工具
export {
  isDevelopment,
  logError,
  logger,
  logInfo,
  logRequest,
  logResponse,
  logWarning,
} from './logger';

// 请求去重
export { deduplicationManager, generateRequestKey } from './deduplication';

// Mock 数据
export { clearAllMocks, clearMock, mockManager, mockRequest } from './mock';

// CSRF 防护
export { addCsrfToken, getCsrfTokenFromCookie, needsCsrfToken } from './csrf';

// 敏感信息脱敏
export { maskHeaders, maskRequestBody, maskSensitiveData } from './security';

// 请求队列与限流
export { requestQueue } from './queue';

// 熔断器
export { circuitBreakerManager, CircuitState } from './circuit-breaker';
