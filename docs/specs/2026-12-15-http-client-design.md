# 企业级 HTTP 请求封装设计文档

## 文档信息

- **创建日期**：2026-12-15
- **状态**：待评审
- **负责人**：前端团队
- **目标版本**：v1.0.0

## 一、背景与目标

### 1.1 背景

当前项目的 HTTP 请求层过于简单，直接使用 `fetch` API，缺少企业级应用必需的能力：

- 缺少统一的错误处理和用户提示
- 没有请求/响应拦截器
- Token 管理分散，没有统一机制
- 缺少请求追踪、监控能力
- 没有并发控制、重试策略
- 缺少多环境配置支持

### 1.2 目标

**核心目标**：

- 构建企业级 HTTP 请求基础设施，支持可观测性、高可用、安全性
- 提供简洁的 API，降低业务代码复杂度
- 支持渐进式增强，不影响现有功能

**非目标**：

- 不替代 `@tanstack/react-query` 的缓存、重试能力
- 不实现 GraphQL 客户端（后续独立实现）
- 不处理 WebSocket（后续独立实现）

**实际实现说明**：

- 基于 `fetch` API 而非 axios（Next.js App Router 原生支持，更轻量）
- 已实现 P0、P1 核心功能和大部分 P2 进阶功能
- 2026-12-16 完成质量改进：响应体校验增强、序列化错误处理、熔断器容量管理、生产环境日志策略、队列性能优化

## 二、功能需求

### 2.1 核心能力（P0 - 必须实现）

#### 2.1.1 响应处理

**需求**：

- 默认返回 `response.data`，简化业务代码
- 支持通过参数返回完整响应 `{ code, data, message }`
- 可配置成功判断逻辑（默认 `code === 0`）
- 支持自定义响应转换器

**接口示例**：

```typescript
// 默认返回 data
const user = await request<User>('/api/user');

// 返回完整响应
const response = await request<User>('/api/user', { fullResponse: true });
// response: { code: 0, data: User, message: 'success' }
```

#### 2.1.2 错误处理与提示

**需求**：

- 全局错误提示函数（观察者模式）
- 支持多种提示方式（antd message、console、自定义）
- 区分网络错误、业务错误、超时错误
- 支持错误降级处理（静默失败、重试、降级数据）

**接口示例**：

```typescript
// 注册错误监听器
httpEvents.onError((error) => {
  message.error(error.message);
});

// 业务代码无需处理错误
await request('/api/user');
```

#### 2.1.3 Token 管理（单例模式）

**需求**：

- 全局唯一的 Token 管理实例
- 提供读取、设置、清除 Token 的方法
- 自动在请求头中携带 Token
- 支持 Token 过期检测
- 支持多种存储方式（内存、localStorage、sessionStorage）

**接口示例**：

```typescript
// 设置 Token
tokenManager.setToken('xxx');

// 读取 Token
const token = tokenManager.getToken();

// 清除 Token
tokenManager.clearToken();

// 请求自动携带 Authorization 头
await request('/api/user'); // 自动添加 Authorization: Bearer xxx
```

#### 2.1.4 自定义请求头

**需求**：

- 支持全局请求头配置
- 支持单次请求自定义请求头
- 提供便捷的请求头设置函数

**接口示例**：

```typescript
// 全局设置
setGlobalHeaders({
  'X-Custom-Header': 'value',
});

// 单次请求
await request('/api/user', {
  headers: { 'X-Request-ID': 'uuid' },
});
```

#### 2.1.5 认证失败处理（观察者模式）

**需求**：

- 401 响应自动触发事件
- 支持多个监听器（跳转登录、清除状态、提示用户）
- 解耦认证逻辑与业务代码

**接口示例**：

```typescript
// 注册 401 监听器
httpEvents.onUnauthorized(() => {
  tokenManager.clearToken();
  router.push('/login');
});

// 业务代码无需处理 401
await request('/api/user');
```

### 2.2 高级能力（P1 - 重要）

#### 2.2.1 请求追踪与监控

**需求**：

- 自动生成请求唯一 ID（UUID）
- 在请求头中携带 `X-Request-ID`
- 记录请求耗时
- 开发环境输出请求/响应日志
- 生产环境关闭日志，保留追踪 ID

**接口示例**：

```typescript
// 自动输出日志（开发环境）
await request('/api/user');
// Console: [Request] GET /api/user (X-Request-ID: xxx)
// Console: [Response] GET /api/user 200 (120ms)
```

#### 2.2.2 并发控制

**需求**：

- 重复请求自动去重（同一 URL+方法+参数）
- 保留最新请求，取消之前的请求
- 支持配置是否启用去重

**接口示例**：

```typescript
// 短时间多次调用，只发送最后一次
request('/api/user'); // 被取消
request('/api/user'); // 被取消
request('/api/user'); // 实际发送
```

#### 2.2.3 请求取消机制

**需求**：

- 组件卸载时自动取消请求
- 路由切换时自动取消请求
- 支持手动取消

**接口示例**：

```typescript
const controller = new AbortController();
request('/api/user', { signal: controller.signal });
controller.abort(); // 手动取消
```

#### 2.2.4 多环境配置

**需求**：

- 根据环境变量动态设置 `baseURL`
- 支持 `development`、`staging`、`production` 环境
- 自动携带环境标识 `X-Environment`

**接口示例**：

```typescript
// 根据 process.env.NODE_ENV 自动选择
// 开发: http://localhost:3000
// 生产: https://api.example.com
```

#### 2.2.5 国际化支持

**需求**：

- 自动从 `next-intl` 获取当前语言
- 在请求头中携带 `Accept-Language`
- 支持后端返回的多语言错误信息

**接口示例**：

```typescript
// 自动添加 Accept-Language: zh-CN
await request('/api/user');
```

#### 2.2.6 客户端标识

**需求**：

- 携带应用版本号 `X-App-Version`（从 package.JSON 读取）
- 自定义 `User-Agent`
- 携带设备信息（浏览器、操作系统）

### 2.3 进阶能力（P2 - 可选）

#### 2.3.1 请求重试策略

**需求**：

- 指数退避算法（1s、2s、4s、8s）
- 仅对网络错误重试，业务错误不重试
- 可配置重试次数和间隔
- **主要由 `@tanstack/react-query` 实现，HTTP 层提供错误类型判断**

#### 2.3.2 Mock 数据支持

**需求**：

- 开发环境拦截特定接口
- 返回预定义的 Mock 数据
- 支持延迟响应模拟慢接口
- 配合 MSW（Mock Service Worker）

**接口示例**：

```typescript
// 配置 Mock
mockRequest('/api/user', {
  code: 0,
  data: { id: 1, name: 'Mock User' },
  delay: 500,
});
```

#### 2.3.3 CSRF 防护

**需求**：

- 自动从 Cookie 读取 CSRF Token
- POST/PUT/DELETE/PATCH 自动携带 `X-CSRF-Token`
- 支持配置 Token 名称

**接口示例**：

```typescript
// 自动读取 Cookie 中的 csrfToken
await request('/api/user', { method: 'POST' });
// 自动添加 X-CSRF-Token 头
```

#### 2.3.4 错误上报

**需求**：

- 生产环境自动上报错误到 Sentry
- 包含请求上下文（URL、参数、响应、耗时）
- 支持自定义上报平台

**接口示例**：

```typescript
httpEvents.onError((error) => {
  if (process.env.NODE_ENV === 'production') {
    Sentry.captureException(error);
  }
});
```

#### 2.3.5 敏感信息脱敏

**需求**：

- 日志输出时自动脱敏
- 脱敏字段：`password`、`token`、`secret`、`authorization`
- 支持自定义脱敏规则

**接口示例**：

```typescript
// 请求参数包含 password
request('/api/login', { data: { username: 'user', password: '123456' } });
// 日志输出: { username: 'user', password: '***' }
```

#### 2.3.6 请求队列与限流

**需求**：

- 控制并发请求数量（默认 6 个）
- 超出限制的请求进入队列
- 支持优先级队列

#### 2.3.7 接口降级与熔断

**需求**：

- 接口连续失败达到阈值后自动熔断
- 熔断期间返回降级数据或提示
- 熔断恢复策略（半开状态）

#### 2.3.8 离线请求缓存

**需求**：

- 离线时将请求缓存到 IndexedDB
- 恢复网络后自动重放请求
- 支持配置哪些接口需要离线缓存

#### 2.3.9 WebSocket 统一管理

**需求**：

- 提供 WebSocket 客户端（单例）
- 自动重连机制
- 心跳检测
- **后续独立实现，本次不涉及**

#### 2.3.10 GraphQL 支持

**需求**：

- 提供 GraphQL 客户端
- 支持 Query、Mutation、Subscription
- **后续独立实现，本次不涉及**

## 三、非功能需求

### 3.1 性能要求

- 请求拦截器执行时间 < 10ms
- 响应拦截器执行时间 < 20ms
- 单例初始化时间 < 5ms
- 支持 Tree Shaking，未使用的功能不打包

### 3.2 安全要求

- Token 存储支持加密（可选）
- 敏感信息不输出到日志
- 支持 HTTPS 强制跳转
- 支持 CSP（Content Security Policy）

### 3.3 兼容性要求

- 支持 Next.js App Router
- 支持服务端组件和客户端组件
- 支持 TypeScript 严格模式
- 兼容现代浏览器（Chrome 90+、Safari 14+、Firefox 88+）

### 3.4 可维护性要求

- 单一职责原则，每个模块职责明确
- 完整的 TypeScript 类型定义
- 单元测试覆盖率 > 80%
- 完善的 JSDoc 注释

## 四、技术方案

### 4.1 技术选型

| 能力          | 技术选型                | 理由                                   |
| ------------- | ----------------------- | -------------------------------------- |
| HTTP 客户端   | `fetch` API             | Next.js 原生支持，更轻量，支持流式响应 |
| 请求缓存/重试 | `@tanstack/react-query` | 专业的数据同步库                       |
| UUID 生成     | `nanoid`                | 更短、URL 安全的唯一 ID                |
| 日志库        | `pino`                  | 高性能结构化日志                       |
| Token 存储    | `localStorage`          | 持久化，支持跨标签页                   |
| 错误上报      | `@sentry/nextjs`        | 业界标准                               |
| Mock 数据     | MSW（待实现）           | 拦截网络请求，不侵入代码               |

### 4.2 架构设计

#### 4.2.1 目录结构

```text
src/
├── utils/
│   └── http/
│       ├── client.ts          # axios 实例（单例）
│       ├── token.ts           # Token 管理（单例）
│       ├── response.ts        # 响应处理函数
│       ├── error.ts           # 错误处理和提示
│       ├── events.ts          # 观察者模式（错误、401 事件）
│       ├── headers.ts         # 请求头工具
│       ├── logger.ts          # 日志工具
│       ├── monitor.ts         # 请求监控（追踪、耗时）
│       ├── deduplication.ts   # 请求去重
│       ├── mock.ts            # Mock 数据支持
│       ├── csrf.ts            # CSRF 防护
│       ├── security.ts        # 安全工具（脱敏）
│       ├── queue.ts           # 请求队列与限流
│       ├── circuit-breaker.ts # 熔断器
│       ├── offline.ts         # 离线缓存
│       ├── types.ts           # 类型定义
│       ├── constants.ts       # 常量定义
│       └── index.ts           # 统一导出
├── hooks/
│   ├── useAuthRedirect.ts     # 监听 401 事件
│   └── useRequest.ts          # 封装 react-query（可选）
└── models/
    └── http.ts                # HTTP 领域模型
```

#### 4.2.2 核心类设计

##### TokenManager（单例）

```typescript
class TokenManager {
  private static instance: TokenManager;
  private token: string | null = null;

  static getInstance(): TokenManager;
  getToken(): string | null;
  setToken(token: string): void;
  clearToken(): void;
  isExpired(): boolean;
}
```

##### HttpClient（单例）

```typescript
class HttpClient {
  private static instance: HttpClient;
  private axiosInstance: AxiosInstance;

  static getInstance(): HttpClient;
  request<T>(config: RequestConfig): Promise<T>;
  get<T>(url: string, config?: RequestConfig): Promise<T>;
  post<T>(url: string, data?: any, config?: RequestConfig): Promise<T>;
  // ... 其他方法
}
```

##### EventEmitter（观察者模式）

```typescript
class HttpEventEmitter {
  private listeners: Map<string, Set<Function>>;

  on(event: string, callback: Function): void;
  off(event: string, callback: Function): void;
  emit(event: string, data: any): void;
}
```

#### 4.2.3 数据流

```text
请求发起
  ↓
请求拦截器
  ├─ 添加 Request ID
  ├─ 添加 Token
  ├─ 添加自定义头
  ├─ 添加环境标识
  ├─ 记录开始时间
  └─ 请求去重检查
  ↓
发送请求
  ↓
响应拦截器
  ├─ 记录耗时
  ├─ 判断成功/失败
  ├─ 401 触发事件
  ├─ 错误提示
  └─ 返回数据
  ↓
业务代码
```

### 4.3 设计模式应用

| 模式       | 应用场景                | 类/模块                      |
| ---------- | ----------------------- | ---------------------------- |
| 单例模式   | Token 管理、HTTP 客户端 | `TokenManager`, `HttpClient` |
| 观察者模式 | 错误提示、401 跳转      | `HttpEventEmitter`           |
| 工厂模式   | 创建不同类型的错误      | `ErrorFactory`               |
| 策略模式   | 不同的重试策略          | `RetryStrategy`              |
| 装饰器模式 | 请求日志、监控          | 拦截器                       |
| 代理模式   | Mock 数据拦截           | `MockProxy`                  |

## 五、接口设计

### 5.1 核心 API

```typescript
// 基础请求
request<T>(url: string, config?: RequestConfig): Promise<T>

// 便捷方法
get<T>(url: string, config?: RequestConfig): Promise<T>
post<T>(url: string, data?: any, config?: RequestConfig): Promise<T>
put<T>(url: string, data?: any, config?: RequestConfig): Promise<T>
patch<T>(url: string, data?: any, config?: RequestConfig): Promise<T>
delete<T>(url: string, config?: RequestConfig): Promise<T>

// Token 管理
tokenManager.getToken(): string | null
tokenManager.setToken(token: string): void
tokenManager.clearToken(): void

// 事件监听
httpEvents.onError(callback: (error: HttpError) => void): void
httpEvents.onUnauthorized(callback: () => void): void
httpEvents.offError(callback: Function): void
httpEvents.offUnauthorized(callback: Function): void

// 请求头设置
setGlobalHeaders(headers: Record<string, string>): void
removeGlobalHeader(key: string): void

// Mock 配置
mockRequest(url: string, response: any, options?: MockOptions): void
clearMock(url: string): void
```

### 5.2 类型定义

```typescript
// 请求配置
interface RequestConfig extends AxiosRequestConfig {
  fullResponse?: boolean; // 是否返回完整响应
  skipErrorNotify?: boolean; // 跳过错误提示
  skipAuth?: boolean; // 跳过 Token
  deduplicate?: boolean; // 是否去重
  mockDelay?: number; // Mock 延迟（ms）
}

// 标准响应
interface ApiResponse<T = any> {
  code: number;
  data: T;
  message: string;
}

// HTTP 错误
interface HttpError extends Error {
  code?: number;
  status?: number;
  url?: string;
  method?: string;
  requestId?: string;
  timestamp: number;
}

// 事件类型
type HttpEventType =
  | 'error' // 请求错误
  | 'unauthorized' // 401
  | 'forbidden' // 403
  | 'timeout' // 超时
  | 'network' // 网络错误
  | 'cancel'; // 请求取消
```

## 六、实施计划

### 6.1 迭代划分

#### Sprint 1（P0 核心能力）- 已完成

- [x] 类型定义 `models/http.ts`
- [x] Token 管理 `utils/http/token.ts`
- [x] 事件系统 `utils/http/events.ts`
- [x] 响应处理 `utils/http/response.ts`
- [x] 错误处理 `utils/http/error.ts`
- [x] HTTP 客户端 `utils/http/client.ts`
- [x] 请求头工具 `utils/http/headers.ts`
- [x] 认证跳转 Hook `hooks/useAuthRedirect.ts`
- [x] 更新 `api/session.ts` 使用新封装
- [x] 单元测试（覆盖率 > 80%）

#### Sprint 2（P1 高级能力）- 已完成

- [x] 请求追踪 `utils/http/monitor.ts`
- [x] 日志工具 `utils/http/logger.ts`
- [x] 并发控制 `utils/http/deduplication.ts`
- [x] 多环境配置
- [x] 国际化支持
- [x] 客户端标识
- [x] 集成测试

#### Sprint 3（P2 进阶能力）- 已完成

- [x] CSRF 防护 `utils/http/csrf.ts`
- [x] 安全工具 `utils/http/security.ts`
- [x] 请求队列 `utils/http/queue.ts`
- [x] 熔断器 `utils/http/circuit-breaker.ts`
- [ ] Mock 支持 `utils/http/mock.ts`（待实现）
- [ ] 错误上报集成（通过 httpEvents 预留接口）
- [ ] 离线缓存 `utils/http/offline.ts`（待实现）
- [x] 端到端测试

#### 质量改进（2026-12-16）- 已完成

- [x] 响应体结构完整性校验（检查 data 和 message 字段）
- [x] 请求数据序列化错误处理（循环引用、BigInt）
- [x] 熔断器容量管理（LRU 淘汰，上限 100）
- [x] 熔断键路径参数标准化（避免无限增长）
- [x] 生产环境错误日志策略（记录前 3 行堆栈）
- [x] 队列排序优化（二分插入替代全量排序）
- [x] 全局请求头按需拷贝
- [x] 敏感字段列表增强（支持下划线和驼峰）
- [x] 事件监听器类型安全
- [x] 补充测试用例（响应异常、队列优先级、熔断半开、序列化失败）

### 6.2 验收标准

**功能验收**：

- [ ] 所有 P0、P1 功能正常工作
- [ ] 兼容现有 `api/session.ts` 功能
- [ ] 支持服务端组件和客户端组件
- [ ] 401 自动跳转登录页

**质量验收**：

- [ ] 单元测试覆盖率 > 80%
- [ ] 所有 TypeScript 类型检查通过
- [ ] ESLint、Prettier 检查通过
- [ ] 无 console.error 或 console.warn

**性能验收**：

- [ ] 拦截器执行时间 < 30ms
- [ ] 打包体积增加 < 50KB（gzip 后）
- [ ] 无内存泄漏

**文档验收**：

- [ ] 完整的 API 文档
- [ ] 使用示例和最佳实践
- [ ] 迁移指南

## 七、风险与挑战

### 7.1 技术风险

| 风险                 | 影响           | 概率 | 缓解措施                    |
| -------------------- | -------------- | ---- | --------------------------- |
| axios 拦截器性能开销 | 请求变慢       | 低   | 拦截器逻辑简化，性能测试    |
| 单例模式线程安全     | Token 读写冲突 | 低   | JavaScript 单线程，无此问题 |
| 请求去重逻辑复杂     | Bug 风险       | 中   | 充分测试，提供开关          |
| 离线缓存兼容性       | 老浏览器不支持 | 中   | 渐进增强，不影响核心功能    |

### 7.2 业务风险

| 风险               | 影响       | 概率 | 缓解措施               |
| ------------------ | ---------- | ---- | ---------------------- |
| 现有接口不兼容     | 功能异常   | 低   | 保留原有 API，渐进迁移 |
| 后端接口规范不一致 | 解析失败   | 中   | 提供自定义响应转换器   |
| Token 过期处理不当 | 用户体验差 | 中   | 自动刷新 Token 机制    |

## 八、依赖

### 8.1 现有依赖

- `axios`: ^1.7.9（已安装）
- `@tanstack/react-query`: ^5.62.14（已安装）
- `next-intl`: ^3.27.4（已安装）
- `antd`: ^5.22.6（已安装，用于 message.error）

### 8.2 新增依赖（可选）

- `msw`: ^2.x（Mock Service Worker，开发依赖）
- `@sentry/nextjs`: ^8.x（错误上报，可选）

## 九、附录

### 9.1 参考资料

- [axios 官方文档](https://axios-http.com/)
- [TanStack Query 官方文档](https://tanstack.com/query/latest)
- [Next.js App Router 文档](https://nextjs.org/docs)
- [企业级前端架构最佳实践](https://github.com/goldbergyoni/nodebestpractices)

### 9.2 术语表

| 术语         | 定义                                |
| ------------ | ----------------------------------- |
| 请求去重     | 短时间内相同的请求只发送一次        |
| 熔断器       | 接口故障达到阈值后自动停止调用      |
| 指数退避     | 重试间隔呈指数增长（1s、2s、4s...） |
| CSRF Token   | 防止跨站请求伪造的安全令牌          |
| Tree Shaking | 打包时移除未使用的代码              |

### 9.3 变更记录

| 日期       | 版本   | 变更内容                                                               | 负责人   |
| ---------- | ------ | ---------------------------------------------------------------------- | -------- |
| 2026-12-15 | v1.0.0 | 初始版本                                                               | 前端团队 |
| 2026-12-16 | v1.1.0 | 质量改进：响应校验、序列化错误、熔断容量、日志策略、队列优化、测试补充 | 前端团队 |
