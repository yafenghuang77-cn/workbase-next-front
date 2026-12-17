# Workbase 的 Next.js 16.5.1 配置手册

适用文件为 [next.config.ts](../next.config.ts)。本表按本地安装包整理，升级 Next.js 后需要重新核对。

## 先看本项目

- **保留** `cacheComponents`、`partialPrefetching` 和 `reactCompiler`，三项当前均为 `true`。部分预取依赖组件缓存，主要惠及站内导航。配置为外部地址的应用入口无法用它预取目标应用。
- **保留** `turbopack.rules`。项目把 Less 模块转为 CSS 模块，普通 Less 排除模块文件，CSS 使用 Tailwind 加载器。不要直接用示例覆盖这三条规则。
- **按团队习惯决定** 是否保留 `experimental.agentFeedback: true`。它关联开发期问题反馈。代理规则维护由 `agentRules` 控制，升级提示另看 `experimental.agentUpgrade`。
- **路由** 使用 `/Workbase` 前缀，启用 `typedRoutes`。固定链接由 Next.js 生成的类型检查，应用入口只接受站内路径或 HTTP(S) 地址，留空或使用不支持的协议时回退到站内页面。旧页面迁移规则放在 `redirects()`，当前没有重定向。
- **依赖** 仅将确需额外编译的包名放入 `transpilePackages`，当前列表为空。发布原始 TypeScript 或 JSX 的第三方包是典型场景。
- **部署** 已确定使用 Docker，现阶段保留 `next start`。若以后改用 `output: 'standalone'`，需要同步调整启动命令和静态文件复制步骤。CDN、文件追踪例外和跨实例缓存待部署阶段确认。
- **请求** 根路径 `/api`、`/workbase-api` 使用独立后端。图片目录与代理目标按环境配置。工作台已设置响应头并关闭 `poweredByHeader`。账户组件读取会话指定 `no-store`，不要共享私有会话。
- **单独维护** 环境变量提供的代理和图片地址，以及末尾的 next-intl 插件。它们属于项目接入逻辑。语言来自 `src/i18n/request.ts`，无需再填 Pages Router 的 `i18n`。

## 如何读表

| 范围                         | TypeScript 声明 | 运行时校验 | 两者共有 | 合并去重 |
| ---------------------------- | --------------- | ---------- | -------- | -------- |
| 顶层（含 experimental 容器） | 67              | 69         | 67       | 69       |
| experimental 直属字段        | 177             | 177        | 174      | 180      |

- 下方先列两者共有的字段，再列差异和 189 条嵌套校验路径。旧项、内部字段和仅供迁移的选项也保留供查阅。出现在表内不保证所有环境、构建器和版本通道都能启用。
- 初始值来自本机 `defaultConfig`，尚未经过插件、环境变量、路由模式和配置加载器处理。横线表示初始对象未赋值，不能一律解读为关闭。时间和大小默认按框架原始数值展示。
- 类型列采用简写，斜杠分隔备选类型。`[*]` 表示自定义键，`[]` 表示数组成员。同一路径可接受多种形式，例如 Turbopack 的规则对象或规则数组。递归条件只展开一层。
- 开放字典、回调参数和返回值、第三方插件选项不逐个枚举。以类型签名为准，例如 `headers`、`redirects`、`rewrites` 均为函数，不能直接填数组。`cacheHandlers` 支持 `default`、`remote`、`static` 和自定义名字，值为处理器模块路径。
- 使用编辑器搜索完整路径。实验项默认建议沿用框架行为，已默认开启的功能无需手动关闭。

## 顶层配置

| 配置路径                        | 类型或取值                                                                          | 初始值                    | 用途                         | Workbase 建议                              |
| ------------------------------- | ----------------------------------------------------------------------------------- | ------------------------- | ---------------------------- | ------------------------------------------ |
| `adapterPath`                   | `string`                                                                            | —                         | 自定义部署适配器             | 沿用默认                                   |
| `agentRules`                    | `boolean`                                                                           | —                         | 开发代理规则文件管理         | 默认开启，留意开发服务更新 AGENTS.md       |
| `allowedDevOrigins`             | `string[]`                                                                          | —                         | 开发服务器允许的额外来源     | 跨域访问开发服务时限定来源                 |
| `assetPrefix`                   | `string`                                                                            | `""`                      | 静态资源CDN前缀              | CDN 分发静态资源时配置                     |
| `basePath`                      | `string`                                                                            | `""`                      | 整站子路径前缀               | 整站挂到子目录时配置                       |
| `bundlePagesRouterDependencies` | `boolean`                                                                           | `false`                   | 打包Pages路由服务端依赖      | 无 Pages 路由，跳过                        |
| `cacheComponents`               | `boolean`                                                                           | `false`                   | 组件缓存和部分预渲染         | 已开，保留                                 |
| `cacheHandler`                  | `string / undefined`                                                                | —                         | 增量缓存处理器路径           | 多实例共享增量缓存时评估                   |
| `cacheHandlers`                 | `Record<string, string>`                                                            | 见子项                    | 按缓存类型指定处理器         | 按 use cache 类型选择后端                  |
| `cacheLife`                     | `{ [profile: string]: { stale?: number; revalidate?: number; expire?: number; }; }` | 见预设表                  | 缓存生命周期预设             | 出现共享数据再设预设                       |
| `cacheMaxMemorySize`            | `number`                                                                            | `52428800`                | 进程内增量缓存上限（字节）   | 沿用默认                                   |
| `cleanDistDir`                  | `boolean`                                                                           | `true`                    | 构建前清理输出目录           | 沿用默认                                   |
| `compiler`                      | `object`                                                                            | `{}`                      | 编译器转换选项               | 沿用默认                                   |
| `compress`                      | `boolean`                                                                           | `true`                    | 内置服务响应压缩             | 沿用默认                                   |
| `crossOrigin`                   | `'anonymous' / 'use-credentials'`                                                   | —                         | 脚本跨域属性                 | 沿用默认                                   |
| `deploymentId`                  | `string`                                                                            | —                         | 部署版本标识                 | 沿用默认                                   |
| `deprecated`                    | `DeprecatedConfig`                                                                  | `{}`                      | 旧行为兼容开关               | 沿用默认                                   |
| `devIndicators`                 | `object / false`                                                                    | 见子项                    | 开发指示器                   | 沿用默认                                   |
| `distDir`                       | `string`                                                                            | `".next"`                 | 编译输出目录                 | 沿用默认                                   |
| `enablePrerenderSourceMaps`     | `boolean`                                                                           | `true`                    | 预渲染错误源码映射           | 沿用默认                                   |
| `env`                           | `Record<string, string / undefined>`                                                | `{}`                      | 构建时注入变量，可进入客户端 | 由 Next.js 加载，勿放密钥                  |
| `excludeDefaultMomentLocales`   | `boolean`                                                                           | `true`                    | 排除Moment默认语言包         | 沿用默认                                   |
| `experimental`                  | `ExperimentalConfig`                                                                | 见子项                    | 实验功能集合                 | 当前仅配置 agentFeedback                   |
| `expireTime`                    | `number`                                                                            | `31536000`                | 缓存过期窗口（秒）           | 沿用默认                                   |
| `exportPathMap`                 | `函数`                                                                              | —                         | 旧式静态导出路径映射         | 旧 Pages 方案，跳过                        |
| `generateBuildId`               | `() => string / null / Promise<string / null>`                                      | —                         | 自定义构建ID                 | 沿用默认                                   |
| `generateEtags`                 | `boolean`                                                                           | `true`                    | 生成ETag响应头               | 沿用默认                                   |
| `headers`                       | `() => Promise<Header[]> / Header[]`                                                | —                         | 按路径设置响应头             | 统一响应策略时与网关分工                   |
| `htmlLimitedBots`               | `RegExp`                                                                            | —                         | 需要阻塞式元数据的爬虫规则   | 沿用默认                                   |
| `httpAgentOptions`              | `{ keepAlive?: boolean; }`                                                          | 见子项                    | HTTP连接复用                 | 沿用默认                                   |
| `i18n`                          | `I18NConfig / null`                                                                 | `null`                    | Pages路由国际化              | Pages 专用，沿用 next-intl                 |
| `images`                        | `ImageConfig`                                                                       | 见子项                    | 图片加载与优化               | 有图片源时再配                             |
| `instrumentationClientInject`   | `string[]`                                                                          | `[]`                      | 注入客户端监测模块           | 沿用默认                                   |
| `instrumentationInject`         | `string[]`                                                                          | `[]`                      | 注入服务端监测模块           | 沿用默认                                   |
| `logging`                       | `LoggingConfig / false`                                                             | 见子项                    | 开发日志                     | 沿用默认                                   |
| `modularizeImports`             | `Record<string, object>`                                                            | —                         | 按成员重写导入               | 沿用默认                                   |
| `onDemandEntries`               | `object`                                                                            | 见子项                    | 部分开发入口的保留策略       | 沿用默认                                   |
| `output`                        | `'standalone' / 'export'`                                                           | —                         | 部署输出模式                 | 当前 next start，容器精简时评估 standalone |
| `outputFileTracingExcludes`     | `Record<string, string[]>`                                                          | —                         | 从追踪结果排除文件           | 沿用默认                                   |
| `outputFileTracingIncludes`     | `Record<string, string[]>`                                                          | —                         | 为追踪结果补充文件           | 沿用默认                                   |
| `outputFileTracingRoot`         | `string`                                                                            | `""`                      | 文件追踪根目录               | 沿用默认                                   |
| `outputHashSalt`                | `string`                                                                            | —                         | 产物哈希加盐                 | 沿用默认                                   |
| `pageExtensions`                | `string[]`                                                                          | `["tsx","ts","jsx","js"]` | 页面文件扩展名               | 沿用默认                                   |
| `partialPrefetching`            | `boolean`                                                                           | —                         | 只预取路由的静态部分         | 已开，保留，依赖 cacheComponents           |
| `poweredByHeader`               | `boolean`                                                                           | `true`                    | 发送X-Powered-By响应头       | 可设 false 隐藏框架标识                    |
| `productionBrowserSourceMaps`   | `boolean`                                                                           | `false`                   | 发布浏览器源码映射           | 公开源码前评估                             |
| `reactCompiler`                 | `boolean / ReactCompilerOptions`                                                    | —                         | React自动记忆化编译          | 已开，保留                                 |
| `reactMaxHeadersLength`         | `number`                                                                            | `6000`                    | React生成响应头长度预算      | 沿用默认                                   |
| `reactProductionProfiling`      | `boolean`                                                                           | `false`                   | 生产环境React性能分析        | 沿用默认                                   |
| `reactStrictMode`               | `boolean / null`                                                                    | `null`                    | React严格模式                | App Router 默认开启                        |
| `redirects`                     | `() => Promise<Redirect[]> / Redirect[]`                                            | —                         | 跳转并改变地址栏             | 旧入口迁移时配置                           |
| `rewrites`                      | `函数`                                                                              | —                         | 内部改写并保留地址栏         | 同源代理有需求时评估                       |
| `sassOptions`                   | `{ implementation?: string; [key: string]: any; }`                                  | `{}`                      | Sass编译参数                 | 当前栈无需配置                             |
| `serverExternalPackages`        | `string[]`                                                                          | —                         | 服务端排除打包的依赖         | 沿用默认                                   |
| `skipMiddlewareUrlNormalize`    | `boolean`                                                                           | —                         | 旧版URL规范化开关            | 旧项，skipProxyUrlNormalize                |
| `skipProxyUrlNormalize`         | `boolean`                                                                           | —                         | 跳过Proxy前的URL规范化       | 沿用默认                                   |
| `skipTrailingSlashRedirect`     | `boolean`                                                                           | —                         | 跳过尾斜杠自动跳转           | 沿用默认                                   |
| `staticPageGenerationTimeout`   | `number`                                                                            | `60`                      | 静态页面生成超时（秒）       | 沿用默认                                   |
| `supportsImmutableAssets`       | `boolean`                                                                           | —                         | 平台支持不可变资源           | 沿用默认                                   |
| `trailingSlash`                 | `boolean`                                                                           | `false`                   | 统一使用尾斜杠               | 沿用默认                                   |
| `transpilePackages`             | `string[]`                                                                          | —                         | 转译指定依赖                 | 沿用默认                                   |
| `turbopack`                     | `TurbopackOptions`                                                                  | —                         | Turbopack构建规则            | 保留样式规则                               |
| `typedRoutes`                   | `boolean`                                                                           | `false`                   | 路由链接类型检查             | 已开启，动态地址先校验格式                 |
| `typescript`                    | `TypeScriptConfig`                                                                  | 见子项                    | TypeScript检查和配置文件     | 沿用默认                                   |
| `useFileSystemPublicRoutes`     | `boolean`                                                                           | `true`                    | 文件系统路由公开访问         | 沿用默认                                   |
| `watchOptions`                  | `{ pollIntervalMs?: number; }`                                                      | —                         | 文件监听策略                 | 沿用默认                                   |
| `webpack`                       | `NextJsWebpackConfig / null`                                                        | `null`                    | 自定义 webpack配置           | 当前用 Turbopack，可忽略                   |

## 实验配置

### Turbopack 专项

| 配置路径                                                     | 类型或取值                                                          | 初始值             | 用途                       | Workbase 建议    |
| ------------------------------------------------------------ | ------------------------------------------------------------------- | ------------------ | -------------------------- | ---------------- |
| `experimental.turbopackAdditionalRoots`                      | `Record<string, { path: string; ignoreIfMissing?: boolean; }>`      | —                  | 额外文件系统根目录         | 不主动启用或覆盖 |
| `experimental.turbopackChunking`                             | `object`                                                            | —                  | 分块策略                   | 不主动启用或覆盖 |
| `experimental.turbopackCjsScopeHoisting`                     | `boolean`                                                           | —                  | CommonJS作用域提升         | 不主动启用或覆盖 |
| `experimental.turbopackCjsTreeShaking`                       | `boolean`                                                           | —                  | CommonJS死代码消除         | 不主动启用或覆盖 |
| `experimental.turbopackClientSideNestedAsyncChunking`        | `boolean`                                                           | —                  | 客户端嵌套异步分块         | 不主动启用或覆盖 |
| `experimental.turbopackCrossModuleConstants`                 | `boolean`                                                           | —                  | 跨模块常量优化             | 不主动启用或覆盖 |
| `experimental.turbopackDetectGlobalVirtualStore`             | `boolean`                                                           | —                  | 检测全局虚拟存储           | 不主动启用或覆盖 |
| `experimental.turbopackFileSystemCacheForBuild`              | `boolean`                                                           | `true`             | 构建文件系统缓存           | 不主动启用或覆盖 |
| `experimental.turbopackFileSystemCacheForDev`                | `boolean`                                                           | `true`             | 开发文件系统缓存           | 不主动启用或覆盖 |
| `experimental.turbopackFileTracingForDev`                    | `boolean`                                                           | —                  | 开发文件追踪               | 不主动启用或覆盖 |
| `experimental.turbopackGc`                                   | `boolean / { minProgressMs?: number; rootTtlMs?: number; }`         | —                  | 垃圾回收策略               | 不主动启用或覆盖 |
| `experimental.turbopackImportTypeBytes`                      | `boolean`                                                           | —                  | 按字节导入模块             | 不主动启用或覆盖 |
| `experimental.turbopackInferModuleSideEffects`               | `boolean`                                                           | `true`             | 推断模块副作用             | 不主动启用或覆盖 |
| `experimental.turbopackInputSourceMaps`                      | `boolean`                                                           | —                  | 读取输入源码映射           | 不主动启用或覆盖 |
| `experimental.turbopackLazyDynamicImports`                   | `boolean`                                                           | —                  | 延迟动态导入               | 不主动启用或覆盖 |
| `experimental.turbopackLazyDynamicImportsSSR`                | `boolean`                                                           | —                  | 服务端渲染延迟动态导入     | 不主动启用或覆盖 |
| `experimental.turbopackLocalPostcssConfig`                   | `boolean`                                                           | —                  | 就近读取PostCSS配置        | 不主动启用或覆盖 |
| `experimental.turbopackMangleExportNames`                    | `boolean`                                                           | —                  | 缩短导出名                 | 不主动启用或覆盖 |
| `experimental.turbopackMangleViaMaterializedNamespaceObject` | `boolean`                                                           | —                  | 通过具化命名空间缩短导出名 | 不主动启用或覆盖 |
| `experimental.turbopackMemoryEviction`                       | `false / 'full' / 'auto'`                                           | —                  | 内存淘汰                   | 不主动启用或覆盖 |
| `experimental.turbopackMinify`                               | `boolean / { server?: boolean; client?: boolean; edge?: boolean; }` | —                  | 产物压缩                   | 不主动启用或覆盖 |
| `experimental.turbopackMinifyBeforeChunking`                 | `boolean`                                                           | —                  | 分块前压缩                 | 不主动启用或覆盖 |
| `experimental.turbopackModuleFragments`                      | `boolean`                                                           | —                  | 模块分片                   | 不主动启用或覆盖 |
| `experimental.turbopackModuleIds`                            | `'named' / 'deterministic'`                                         | —                  | 模块标识生成               | 不主动启用或覆盖 |
| `experimental.turbopackPluginRuntimeStrategy`                | `'workerThreads' / 'childProcesses' / 'forceWorkerThreads'`         | `"childProcesses"` | 插件运行隔离方式           | 不主动启用或覆盖 |
| `experimental.turbopackRemoveUnusedExports`                  | `boolean`                                                           | —                  | 消除未用导出               | 不主动启用或覆盖 |
| `experimental.turbopackRemoveUnusedImports`                  | `boolean`                                                           | —                  | 消除未用导入               | 不主动启用或覆盖 |
| `experimental.turbopackRustReactCompiler`                    | `boolean`                                                           | —                  | Rust版React编译器          | 不主动启用或覆盖 |
| `experimental.turbopackScopeHoisting`                        | `boolean`                                                           | —                  | 作用域提升                 | 不主动启用或覆盖 |
| `experimental.turbopackSeedCacheFromWorktree`                | `boolean`                                                           | —                  | 从工作树初始化缓存         | 不主动启用或覆盖 |
| `experimental.turbopackServerFastRefresh`                    | `boolean`                                                           | —                  | 服务端快速刷新             | 不主动启用或覆盖 |
| `experimental.turbopackServerSideNestedAsyncChunking`        | `boolean`                                                           | —                  | 服务端嵌套异步分块         | 不主动启用或覆盖 |
| `experimental.turbopackSharedRuntime`                        | `boolean`                                                           | `true`             | 共享运行时                 | 不主动启用或覆盖 |
| `experimental.turbopackSourceMaps`                           | `boolean`                                                           | —                  | 源码映射                   | 不主动启用或覆盖 |
| `experimental.turbopackStaleOutputMaxAge`                    | `number`                                                            | `604800000`        | 过期产物保留时间（毫秒）   | 不主动启用或覆盖 |
| `experimental.turbopackUseBuiltinBabel`                      | `boolean`                                                           | —                  | 内置Babel处理              | 不主动启用或覆盖 |
| `experimental.turbopackUseBuiltinSass`                       | `boolean`                                                           | —                  | 内置Sass处理               | 不主动启用或覆盖 |
| `experimental.turbopackWorkerAssetPrefix`                    | `string`                                                            | —                  | Worker资源前缀             | 不主动启用或覆盖 |

### 其他实验项 A 至 L

| 配置路径                                                   | 类型或取值                                              | 初始值       | 用途                       | Workbase 建议                                   |
| ---------------------------------------------------------- | ------------------------------------------------------- | ------------ | -------------------------- | ----------------------------------------------- |
| `experimental.agentFeedback`                               | `boolean`                                               | `false`      | 代理准备框架问题报告       | 已开，若不用问题报告可删                        |
| `experimental.agentUpgrade`                                | `'security' / 'latest' / 'experimental-future' / false` | `"security"` | 代理升级提示策略           | 不主动启用或覆盖                                |
| `experimental.allowDevelopmentBuild`                       | `true`                                                  | —            | 允许开发模式构建           | 不主动启用或覆盖                                |
| `experimental.allowedRevalidateHeaderKeys`                 | `string[]`                                              | —            | 允许转发的再验证请求头     | 不主动启用或覆盖                                |
| `experimental.appNavFailHandling`                          | `boolean`                                               | `false`      | 客户端导航失败恢复         | 不主动启用或覆盖                                |
| `experimental.authInterrupts`                              | `boolean`                                               | `false`      | 认证中断页面               | 不主动启用或覆盖                                |
| `experimental.blockingSSR`                                 | `boolean`                                               | —            | 阻塞式服务端渲染           | 不主动启用或覆盖                                |
| `experimental.browserDebugInfoInTerminal`                  | `boolean / error / warn / verbose / object`             | `"warn"`     | 浏览器日志转终端           | 旧项，logging.browserToTerminal                 |
| `experimental.cacheComponents`                             | `boolean`                                               | —            | 组件缓存                   | 旧项，cacheComponents                           |
| `experimental.cacheHandlers`                               | `NextConfig['cacheHandlers']`                           | —            | 自定义缓存处理器           | 旧项，cacheHandlers                             |
| `experimental.cacheLife`                                   | `NextConfig['cacheLife']`                               | —            | 缓存时长预设               | 旧项，cacheLife                                 |
| `experimental.cachedNavigations`                           | `boolean`                                               | `false`      | 导航缓存                   | 不主动启用或覆盖                                |
| `experimental.caseSensitiveRoutes`                         | `boolean`                                               | `false`      | 区分路由大小写             | 不主动启用或覆盖                                |
| `experimental.clientParamParsingOrigins`                   | `string[]`                                              | —            | 允许客户端解析参数的来源   | 不主动启用或覆盖                                |
| `experimental.clientRouterFilter`                          | `boolean`                                               | `true`       | 混合路由客户端过滤器       | 不主动启用或覆盖                                |
| `experimental.clientRouterFilterAllowedRate`               | `number`                                                | —            | 过滤器容许的误判率         | 不主动启用或覆盖                                |
| `experimental.clientRouterFilterRedirects`                 | `boolean`                                               | `false`      | 过滤器包含重定向           | 不主动启用或覆盖                                |
| `experimental.clientTraceMetadata`                         | `string[]`                                              | —            | 客户端追踪元数据           | 不主动启用或覆盖                                |
| `experimental.coldCacheBadge`                              | `boolean`                                               | `false`      | 冷缓存标识                 | 不主动启用或覆盖                                |
| `experimental.collapseAdapterRoutes`                       | `boolean`                                               | `true`       | 合并适配器路由             | 不主动启用或覆盖                                |
| `experimental.concurrentRouterQueue`                       | `boolean`                                               | `false`      | 并发路由队列               | 不主动启用或覆盖                                |
| `experimental.cpus`                                        | `number`                                                | `7`          | 构建并行度（依机器变化）   | 本机快照，不写死                                |
| `experimental.craCompat`                                   | `boolean`                                               | `false`      | Create-React-App兼容       | 不主动启用或覆盖                                |
| `experimental.cssChunking`                                 | `CssChunkingConfig`                                     | `true`       | CSS分块                    | 不主动启用或覆盖                                |
| `experimental.defaultTestRunner`                           | `SupportedTestRunners`                                  | —            | 默认测试运行器             | 不主动启用或覆盖                                |
| `experimental.deferredEntries`                             | `string[]`                                              | —            | 延迟入口                   | 不主动启用或覆盖                                |
| `experimental.devMemoryThresholdRestart`                   | `boolean`                                               | `true`       | 开发进程内存阈值重启       | 不主动启用或覆盖                                |
| `experimental.devValidationWorker`                         | `boolean`                                               | `true`       | 开发校验工作进程           | 不主动启用或覆盖                                |
| `experimental.disableOptimizedLoading`                     | `boolean`                                               | `false`      | 关闭优化加载               | 不主动启用或覆盖                                |
| `experimental.disablePostcssPresetEnv`                     | `boolean`                                               | —            | 禁用PostCSS预设            | 不主动启用或覆盖                                |
| `experimental.disableResumeDataCacheCompression`           | `boolean`                                               | `false`      | 禁用恢复数据压缩           | 不主动启用或覆盖                                |
| `experimental.durableUseCacheEntries`                      | `boolean`                                               | `true`       | 持久化指令缓存条目         | 不主动启用或覆盖                                |
| `experimental.dynamicOnHover`                              | `boolean`                                               | `false`      | 悬停预取动态内容           | 不主动启用或覆盖                                |
| `experimental.esmExternals`                                | `boolean / 'loose'`                                     | `true`       | ESM外部依赖处理            | 不主动启用或覆盖                                |
| `experimental.explicitParallelRouteChildren`               | `boolean`                                               | `true`       | 显式并行路由子节点         | 不主动启用或覆盖                                |
| `experimental.exposeRuntimeErrorsToHMR`                    | `boolean`                                               | `false`      | 向热更新通道发送运行错误   | 不主动启用或覆盖                                |
| `experimental.exposeTestingApiInProductionBuild`           | `boolean`                                               | —            | 在生产构建暴露测试API      | 生产勿开                                        |
| `experimental.extensionAlias`                              | `Record<string, any>`                                   | —            | 导入扩展名别名             | 不主动启用或覆盖                                |
| `experimental.externalBrowserRuntime`                      | `boolean`                                               | —            | 外置浏览器运行时           | 不主动启用或覆盖                                |
| `experimental.externalDir`                                 | `boolean`                                               | `false`      | 项目外目录支持             | 不主动启用或覆盖                                |
| `experimental.externalMiddlewareRewritesResolve`           | `boolean`                                               | —            | 旧版外部重写处理           | 旧项，experimental.externalProxyRewritesResolve |
| `experimental.externalProxyRewritesResolve`                | `boolean`                                               | —            | Proxy外部重写处理          | 不主动启用或覆盖                                |
| `experimental.fallbackNodePolyfills`                       | `false`                                                 | —            | Node模块回退填充           | 不主动启用或覆盖                                |
| `experimental.fetchCacheKeyPrefix`                         | `string`                                                | `""`         | fetch缓存键前缀            | 不主动启用或覆盖                                |
| `experimental.forceSwcTransforms`                          | `boolean`                                               | `false`      | 强制SWC转换                | 不主动启用或覆盖                                |
| `experimental.fullySpecified`                              | `boolean`                                               | `false`      | 强制完整导入路径           | 不主动启用或覆盖                                |
| `experimental.gestureTransition`                           | `boolean`                                               | `false`      | 手势过渡                   | 不主动启用或覆盖                                |
| `experimental.globalNotFound`                              | `boolean`                                               | `false`      | 全局404页面                | 不主动启用或覆盖                                |
| `experimental.goRoutes`                                    | `boolean`                                               | —            | Go路由                     | 不主动启用或覆盖                                |
| `experimental.gzipSize`                                    | `boolean`                                               | `true`       | 旧版压缩体积统计           | 旧项，已无效                                    |
| `experimental.hideLogsAfterAbort`                          | `boolean`                                               | `false`      | 隐藏中止后的日志           | 不主动启用或覆盖                                |
| `experimental.hydrationChangeEvent`                        | `boolean`                                               | `false`      | 水合变化事件               | 不主动启用或覆盖                                |
| `experimental.imgOptConcurrency`                           | `number / null`                                         | `null`       | 图片处理并发数             | 不主动启用或覆盖                                |
| `experimental.imgOptMaxInputPixels`                        | `number`                                                | `268402689`  | 输入像素上限               | 不主动启用或覆盖                                |
| `experimental.imgOptMozjpeg`                               | `boolean`                                               | `true`       | 使用MozJPEG编码            | 不主动启用或覆盖                                |
| `experimental.imgOptOperationCache`                        | `boolean / null`                                        | `null`       | 图片操作缓存               | 不主动启用或覆盖                                |
| `experimental.imgOptSafeMode`                              | `boolean / { nextImage?: boolean; }`                    | `false`      | 图片优化安全模式           | 不主动启用或覆盖                                |
| `experimental.imgOptSequentialRead`                        | `boolean / null`                                        | `null`       | 顺序读取图片               | 不主动启用或覆盖                                |
| `experimental.imgOptTimeoutInSeconds`                      | `number`                                                | `7`          | 图片优化超时（秒）         | 不主动启用或覆盖                                |
| `experimental.inlineCss`                                   | `boolean`                                               | `false`      | 将CSS内联到HTML            | 不主动启用或覆盖                                |
| `experimental.instantInsights`                             | `object`                                                | —            | 即时导航诊断               | 不主动启用或覆盖                                |
| `experimental.instrumentationClientRouterTransitionEvents` | `boolean`                                               | `false`      | 路由过渡监测事件           | 不主动启用或覆盖                                |
| `experimental.isrFlushToDisk`                              | `boolean`                                               | `true`       | ISR写入磁盘                | 不主动启用或覆盖                                |
| `experimental.largePageDataBytes`                          | `number`                                                | `128000`     | 大页面数据警告阈值（字节） | 不主动启用或覆盖                                |
| `experimental.lightningCssFeatures`                        | `LightningCssFeatures`                                  | —            | CSS特性选择                | 不主动启用或覆盖                                |
| `experimental.linkNoTouchStart`                            | `boolean`                                               | `false`      | 禁止触摸触发链接预取       | 不主动启用或覆盖                                |

### 其他实验项 M 至 Z

| 配置路径                                                | 类型或取值                                                       | 初始值       | 用途                         | Workbase 建议                                  |
| ------------------------------------------------------- | ---------------------------------------------------------------- | ------------ | ---------------------------- | ---------------------------------------------- |
| `experimental.manualClientBasePath`                     | `boolean`                                                        | `false`      | 手动处理客户端路径前缀       | 不主动启用或覆盖                               |
| `experimental.maxPostponedStateSize`                    | `SizeLimit`                                                      | —            | 延迟渲染状态大小上限         | 不主动启用或覆盖                               |
| `experimental.mcpServer`                                | `boolean`                                                        | `true`       | 开发MCP服务                  | 不主动启用或覆盖                               |
| `experimental.mdxRs`                                    | `boolean / object`                                               | —            | Rust版MDX编译                | 不主动启用或覆盖                               |
| `experimental.memoryBasedWorkersCount`                  | `boolean`                                                        | `false`      | 依据内存计算工作进程数       | 不主动启用或覆盖                               |
| `experimental.middlewareClientMaxBodySize`              | `SizeLimit`                                                      | —            | 旧版中间件请求体限制         | 旧项，experimental.proxyClientMaxBodySize      |
| `experimental.middlewarePrefetch`                       | `'strict' / 'flexible'`                                          | —            | 旧版中间件预取               | 旧项，experimental.proxyPrefetch               |
| `experimental.multiZoneDraftMode`                       | `boolean`                                                        | `false`      | 多区域草稿模式               | 不主动启用或覆盖                               |
| `experimental.nextScriptWorkers`                        | `boolean`                                                        | `false`      | 脚本在Worker执行             | 不主动启用或覆盖                               |
| `experimental.onBeforeDeferredEntries`                  | `() => Promise<void>`                                            | —            | 延迟入口前回调               | 不主动启用或覆盖                               |
| `experimental.optimisticClientCache`                    | `boolean`                                                        | `true`       | 乐观客户端缓存               | 不主动启用或覆盖                               |
| `experimental.optimisticRouting`                        | `boolean`                                                        | `true`       | 乐观路由匹配                 | 不主动启用或覆盖                               |
| `experimental.optimizeCss`                              | `boolean / Record<string, unknown>`                              | `false`      | CSS优化                      | 不主动启用或覆盖                               |
| `experimental.optimizePackageImports`                   | `string[]`                                                       | —            | 优化指定包的成员导入         | 先分析包体积及内置名单                         |
| `experimental.optimizeServerReact`                      | `boolean`                                                        | `true`       | 服务端React优化              | 不主动启用或覆盖                               |
| `experimental.outputHashSalt`                           | `string`                                                         | —            | 产物哈希加盐                 | 旧项，outputHashSalt                           |
| `experimental.parallelRouteMetadata`                    | `boolean`                                                        | `false`      | 并行路由元数据处理           | 不主动启用或覆盖                               |
| `experimental.parallelServerBuildTraces`                | `boolean`                                                        | `false`      | 并行服务端构建追踪           | 不主动启用或覆盖                               |
| `experimental.parallelServerCompiles`                   | `boolean`                                                        | `false`      | 并行服务端编译               | 不主动启用或覆盖                               |
| `experimental.ppr`                                      | `boolean / 'incremental'`                                        | `false`      | 旧版部分预渲染               | 旧项，设置为 true 会报错，改用 cacheComponents |
| `experimental.prefetchInlining`                         | `boolean / { maxSize?: number; maxBundleSize?: number; }`        | `true`       | 内联预取数据                 | 不主动启用或覆盖                               |
| `experimental.preloadEntriesOnStart`                    | `boolean`                                                        | `true`       | 启动时预载入口               | 不主动启用或覆盖                               |
| `experimental.prepareNavigation`                        | `boolean`                                                        | `false`      | 预备导航                     | 不主动启用或覆盖                               |
| `experimental.prerenderEarlyExit`                       | `boolean`                                                        | `true`       | 预渲染提前退出               | 不主动启用或覆盖                               |
| `experimental.proxyClientMaxBodySize`                   | `SizeLimit`                                                      | `10485760`   | Proxy缓冲请求体上限          | 不主动启用或覆盖                               |
| `experimental.proxyPrefetch`                            | `'strict' / 'flexible'`                                          | `"flexible"` | Proxy预取策略                | 不主动启用或覆盖                               |
| `experimental.proxyTimeout`                             | `number`                                                         | —            | 代理超时                     | 不主动启用或覆盖                               |
| `experimental.reactBrowserBailout`                      | `boolean`                                                        | `true`       | React浏览器渲染回退          | 不主动启用或覆盖                               |
| `experimental.reactDebugChannel`                        | `boolean`                                                        | `true`       | React调试通道                | 不主动启用或覆盖                               |
| `experimental.removeUncaughtErrorAndRejectionListeners` | `boolean`                                                        | `false`      | 移除未捕获异常及拒绝监听器   | 不主动启用或覆盖                               |
| `experimental.reportSystemEnvInlining`                  | `'error' / 'warn'`                                               | —            | 系统环境变量内联报告         | 不主动启用或覆盖                               |
| `experimental.requestInsights`                          | `boolean`                                                        | `false`      | 请求诊断                     | 不主动启用或覆盖                               |
| `experimental.runtimeServerDeploymentId`                | `boolean`                                                        | —            | 运行期服务端部署ID           | 不主动启用或覆盖                               |
| `experimental.scrollRestoration`                        | `boolean`                                                        | `false`      | 滚动位置恢复                 | 不主动启用或覆盖                               |
| `experimental.serverActions`                            | `object`                                                         | —            | 服务端操作请求限制           | 使用服务端操作时评估                           |
| `experimental.serverComponentsHmrCache`                 | `boolean`                                                        | `true`       | 服务端组件热更新缓存         | 不主动启用或覆盖                               |
| `experimental.serverComponentsHmrCancellation`          | `boolean`                                                        | `false`      | 服务端组件热更新取消         | 不主动启用或覆盖                               |
| `experimental.serverMinification`                       | `boolean`                                                        | `true`       | 服务端压缩代码               | 不主动启用或覆盖                               |
| `experimental.serverSourceMaps`                         | `boolean`                                                        | —            | 服务端源码映射               | 不主动启用或覆盖                               |
| `experimental.slowModuleDetection`                      | `object`                                                         | —            | 慢模块诊断                   | 不主动启用或覆盖                               |
| `experimental.sri`                                      | `{ algorithm?: SubresourceIntegrityAlgorithm; }`                 | —            | 子资源完整性校验             | 不主动启用或覆盖                               |
| `experimental.staleTimes`                               | `object`                                                         | 见子项       | 客户端路由缓存时长           | 按导航体验评估，与 Query 缓存分开              |
| `experimental.staticGenerationMaxConcurrency`           | `number`                                                         | `8`          | 单个工作进程静态生成并发上限 | 不主动启用或覆盖                               |
| `experimental.staticGenerationMinPagesPerWorker`        | `number`                                                         | `25`         | 每工作进程最少静态页面数     | 不主动启用或覆盖                               |
| `experimental.staticGenerationRetryCount`               | `number`                                                         | —            | 静态生成失败重试次数         | 不主动启用或覆盖                               |
| `experimental.strictRouteTypes`                         | `boolean`                                                        | `false`      | 严格路由类型                 | 不主动启用或覆盖                               |
| `experimental.supportsImmutableAssets`                  | `boolean`                                                        | —            | 不可变资源支持               | 旧项，supportsImmutableAssets                  |
| `experimental.swcEnvOptions`                            | `object`                                                         | —            | SWC目标环境选项              | 不主动启用或覆盖                               |
| `experimental.swcPlugins`                               | `Array<[string, Record<string, unknown>]>`                       | —            | SWC插件                      | 不主动启用或覆盖                               |
| `experimental.swcTraceProfiling`                        | `boolean`                                                        | `false`      | SWC性能追踪                  | 不主动启用或覆盖                               |
| `experimental.taint`                                    | `boolean`                                                        | —            | React敏感数据标记            | 不主动启用或覆盖                               |
| `experimental.testProxy`                                | `boolean`                                                        | —            | 测试请求代理                 | 不主动启用或覆盖                               |
| `experimental.transitionIndicator`                      | `boolean`                                                        | `false`      | 过渡指示器                   | 不主动启用或覆盖                               |
| `experimental.typedEnv`                                 | `boolean`                                                        | `false`      | 环境变量类型提示             | 不主动启用或覆盖                               |
| `experimental.typedRoutes`                              | `boolean`                                                        | —            | 路由类型检查                 | 旧项，typedRoutes                              |
| `experimental.urlImports`                               | `NonNullable<webpack.Configuration['experiments']>['buildHttp']` | —            | URL模块导入                  | 不主动启用或覆盖                               |
| `experimental.useCache`                                 | `boolean`                                                        | —            | 旧版缓存指令                 | 旧项，cacheComponents                          |
| `experimental.useCacheStaticRootParamTracking`          | `boolean`                                                        | `false`      | 跟踪静态根参数               | 不主动启用或覆盖                               |
| `experimental.useCacheTimeout`                          | `number`                                                         | —            | 缓存填充超时                 | 不主动启用或覆盖                               |
| `experimental.useLightningcss`                          | `boolean`                                                        | —            | LightningCSS转换             | 不主动启用或覆盖                               |
| `experimental.useOffline`                               | `boolean`                                                        | `false`      | 离线导航                     | 无离线需求，跳过                               |
| `experimental.useSkewCookie`                            | `boolean`                                                        | `false`      | 使用Cookie处理部署版本差异   | 不主动启用或覆盖                               |
| `experimental.useTypeScriptCli`                         | `boolean`                                                        | `true`       | 使用TypeScript命令行         | 不主动启用或覆盖                               |
| `experimental.useWasmBinary`                            | `boolean`                                                        | —            | 使用WASM编译器               | 不主动启用或覆盖                               |
| `experimental.validateRSCRequestHeaders`                | `boolean`                                                        | `true`       | 校验RSC请求头                | 不主动启用或覆盖                               |
| `experimental.varyParams`                               | `boolean`                                                        | `true`       | 按参数区分缓存               | 不主动启用或覆盖                               |
| `experimental.webVitalsAttribution`                     | `Array<(typeof WEB_VITALS)[number]>`                             | —            | Web指标归因                  | 不主动启用或覆盖                               |
| `experimental.webpackBuildWorker`                       | `boolean`                                                        | —            | webpack 构建工作进程         | 不主动启用或覆盖                               |
| `experimental.webpackMemoryOptimizations`               | `boolean`                                                        | `false`      | webpack 内存优化             | 不主动启用或覆盖                               |
| `experimental.workerThreads`                            | `boolean`                                                        | `false`      | 工作线程                     | 不主动启用或覆盖                               |

## 声明与校验不一致的字段

### 仅在校验表中出现

| 配置路径                           | 类型或取值 | 初始值      | 用途               | Workbase 建议          |
| ---------------------------------- | ---------- | ----------- | ------------------ | ---------------------- |
| `configOrigin`                     | `string`   | `"default"` | 配置来源标记       | 仅校验表，内部标记     |
| `experimental.after`               | `boolean`  | —           | 请求完成后执行任务 | 仅校验表，已默认可用   |
| `experimental.rootParams`          | `boolean`  | —           | 根路由参数         | 仅校验表，已默认可用   |
| `experimental.strictRouteMatching` | `boolean`  | `true`      | 严格路由匹配       | 仅校验表，框架内部派生 |
| `target`                           | `string`   | —           | 已移除的运行目标   | 仅校验表，加载时报错   |

### 仅在类型中出现的废弃字段

| 配置路径                                        | 类型或取值 | 初始值 | 用途                    | Workbase 建议                                |
| ----------------------------------------------- | ---------- | ------ | ----------------------- | -------------------------------------------- |
| `experimental.bundlePagesExternals`             | `boolean`  | —      | 打包Pages路由服务端依赖 | 旧项，改用顶层 bundlePagesRouterDependencies |
| `experimental.expireTime`                       | `number`   | —      | 缓存过期窗口（秒）      | 旧项，改用顶层 expireTime                    |
| `experimental.serverComponentsExternalPackages` | `string[]` | —      | 服务端排除打包的依赖    | 旧项，改用顶层 serverExternalPackages        |

## 嵌套配置

### cacheLife[*] 子项

| 配置路径                  | 类型或取值 | 初始值 | 用途               | Workbase 建议 |
| ------------------------- | ---------- | ------ | ------------------ | ------------- |
| `cacheLife[*].expire`     | `number`   | —      | 强制更新前最长秒数 | 沿用默认      |
| `cacheLife[*].revalidate` | `number`   | —      | 后台再验证间隔秒数 | 沿用默认      |
| `cacheLife[*].stale`      | `number`   | —      | 客户端可复用秒数   | 沿用默认      |

### compiler 子项

| 配置路径                                              | 类型或取值                                  | 初始值 | 用途                  | Workbase 建议    |
| ----------------------------------------------------- | ------------------------------------------- | ------ | --------------------- | ---------------- |
| `compiler.define`                                     | `Record<string, string / number / boolean>` | —      | 编译期替换常量        | 沿用默认         |
| `compiler.defineServer`                               | `Record<string, string / number / boolean>` | —      | 服务端编译期替换常量  | 沿用默认         |
| `compiler.emotion`                                    | `boolean / object`                          | —      | Emotion转换           | 当前栈无需配置   |
| `compiler.emotion.autoLabel`                          | `"always" / "dev-only" / "never"`           | —      | 自动标签策略          | 当前栈无需配置   |
| `compiler.emotion.importMap`                          | `Record<string, Record<string, object>>`    | —      | 自定义导入映射        | 当前栈无需配置   |
| `compiler.emotion.importMap[*][*].canonicalImport`    | `[string, string]`                          | —      | 标准导入来源          | 当前栈无需配置   |
| `compiler.emotion.importMap[*][*].styledBaseImport`   | `[string, string]`                          | —      | styled基础导入        | 当前栈无需配置   |
| `compiler.emotion.labelFormat`                        | `string`                                    | —      | 标签格式              | 当前栈无需配置   |
| `compiler.emotion.sourceMap`                          | `boolean`                                   | —      | 生成源码映射          | 当前栈无需配置   |
| `compiler.reactRemoveProperties`                      | `boolean / object`                          | —      | 删除React属性         | 沿用默认         |
| `compiler.reactRemoveProperties.properties`           | `Array<string>`                             | —      | 要移除的属性模式      | 沿用默认         |
| `compiler.relay`                                      | `object`                                    | —      | Relay转换             | 当前栈无需配置   |
| `compiler.relay.artifactDirectory`                    | `string`                                    | —      | 生成文件目录          | 当前栈无需配置   |
| `compiler.relay.eagerEsModules`                       | `boolean`                                   | —      | 提前导入ES模块        | 当前栈无需配置   |
| `compiler.relay.language`                             | `javascript / typescript / flow`            | —      | 输出语言              | 当前栈无需配置   |
| `compiler.relay.src`                                  | `string`                                    | —      | 源目录                | 当前栈无需配置   |
| `compiler.removeConsole`                              | `boolean / object`                          | —      | 移除console调用       | 避免误删错误日志 |
| `compiler.removeConsole.exclude`                      | `Array<string>`                             | —      | 排除列表              | 沿用默认         |
| `compiler.runAfterProductionCompile`                  | `function`                                  | —      | 生产编译完成回调      | 沿用默认         |
| `compiler.styledComponents`                           | `boolean / object`                          | —      | styled-components转换 | 当前栈无需配置   |
| `compiler.styledComponents.cssProp`                   | `boolean`                                   | —      | 支持 CSS 属性         | 当前栈无需配置   |
| `compiler.styledComponents.displayName`               | `boolean`                                   | —      | 生成显示名            | 当前栈无需配置   |
| `compiler.styledComponents.fileName`                  | `boolean`                                   | —      | 名称包含文件名        | 当前栈无需配置   |
| `compiler.styledComponents.meaninglessFileNames`      | `Array<string>`                             | —      | 忽略的文件名          | 当前栈无需配置   |
| `compiler.styledComponents.minify`                    | `boolean`                                   | —      | 压缩样式              | 当前栈无需配置   |
| `compiler.styledComponents.namespace`                 | `string`                                    | —      | 命名空间              | 当前栈无需配置   |
| `compiler.styledComponents.pure`                      | `boolean`                                   | —      | 标记纯调用            | 当前栈无需配置   |
| `compiler.styledComponents.ssr`                       | `boolean`                                   | —      | 服务端渲染支持        | 当前栈无需配置   |
| `compiler.styledComponents.topLevelImportPaths`       | `Array<string>`                             | —      | 顶层导入路径          | 当前栈无需配置   |
| `compiler.styledComponents.transpileTemplateLiterals` | `boolean`                                   | —      | 转换模板字符串        | 当前栈无需配置   |
| `compiler.styledJsx`                                  | `boolean / object`                          | —      | styled-jsx转换        | 当前栈无需配置   |
| `compiler.styledJsx.useLightningcss`                  | `boolean`                                   | —      | 使用LightningCSS      | 当前栈无需配置   |

### deprecated 子项

| 配置路径                        | 类型或取值 | 初始值 | 用途             | Workbase 建议 |
| ------------------------------- | ---------- | ------ | ---------------- | ------------- |
| `deprecated.looseRouteMatching` | `true`     | —      | 兼容宽松路由匹配 | 沿用默认      |

### devIndicators 子项

| 配置路径                 | 类型或取值                                                  | 初始值          | 用途       | Workbase 建议 |
| ------------------------ | ----------------------------------------------------------- | --------------- | ---------- | ------------- |
| `devIndicators.position` | `"bottom-left" / "bottom-right" / "top-left" / "top-right"` | `"bottom-left"` | 指示器位置 | 沿用默认      |

### experimental 子项

| 配置路径                                                     | 类型或取值                                                                  | 初始值 | 用途                 | Workbase 建议                   |
| ------------------------------------------------------------ | --------------------------------------------------------------------------- | ------ | -------------------- | ------------------------------- |
| `experimental.browserDebugInfoInTerminal.depthLimit`         | `number`                                                                    | —      | 深度限制             | 旧项，logging.browserToTerminal |
| `experimental.browserDebugInfoInTerminal.edgeLimit`          | `number`                                                                    | —      | 边数限制             | 旧项，logging.browserToTerminal |
| `experimental.browserDebugInfoInTerminal.level`              | `error / warn / verbose`                                                    | —      | 日志等级             | 旧项，logging.browserToTerminal |
| `experimental.browserDebugInfoInTerminal.showSourceLocation` | `boolean`                                                                   | —      | 显示源码位置         | 旧项，logging.browserToTerminal |
| `experimental.cacheLife[*].expire`                           | `number`                                                                    | —      | 强制更新前最长秒数   | 旧项，cacheLife                 |
| `experimental.cacheLife[*].revalidate`                       | `number`                                                                    | —      | 后台再验证间隔秒数   | 旧项，cacheLife                 |
| `experimental.cacheLife[*].stale`                            | `number`                                                                    | —      | 客户端可复用秒数     | 旧项，cacheLife                 |
| `experimental.cssChunking.requestCost`                       | `number`                                                                    | —      | 请求成本权重         | 不主动启用或覆盖                |
| `experimental.cssChunking.type`                              | `"graph"`                                                                   | —      | 类型或策略           | 不主动启用或覆盖                |
| `experimental.cssChunking.weightDistribution`                | `number`                                                                    | —      | 权重分布             | 不主动启用或覆盖                |
| `experimental.imgOptSafeMode.nextImage`                      | `boolean`                                                                   | —      | 内置图片优化器       | 不主动启用或覆盖                |
| `experimental.instantInsights.validationLevel`               | `warning / manual-warning / experimental-error / experimental-manual-error` | —      | 校验等级             | 不主动启用或覆盖                |
| `experimental.lightningCssFeatures.exclude`                  | `Array<枚举（见类型声明）>`                                                 | —      | 排除列表             | 不主动启用或覆盖                |
| `experimental.lightningCssFeatures.include`                  | `Array<枚举（见类型声明）>`                                                 | —      | 包含列表             | 不主动启用或覆盖                |
| `experimental.mdxRs.development`                             | `boolean`                                                                   | —      | 开发转换             | 不主动启用或覆盖                |
| `experimental.mdxRs.jsxImportSource`                         | `string`                                                                    | —      | JSX导入来源          | 不主动启用或覆盖                |
| `experimental.mdxRs.jsxRuntime`                              | `string`                                                                    | —      | JSX运行时            | 不主动启用或覆盖                |
| `experimental.mdxRs.mdxType`                                 | `gfm / commonmark`                                                          | —      | MDX类型              | 不主动启用或覆盖                |
| `experimental.mdxRs.providerImportSource`                    | `string`                                                                    | —      | Provider导入来源     | 不主动启用或覆盖                |
| `experimental.prefetchInlining.maxBundleSize`                | `number`                                                                    | —      | 总大小限制           | 不主动启用或覆盖                |
| `experimental.prefetchInlining.maxSize`                      | `number`                                                                    | —      | 单项大小限制         | 不主动启用或覆盖                |
| `experimental.serverActions.allowedOrigins`                  | `Array<string>`                                                             | —      | 额外允许的请求来源   | 不主动启用或覆盖                |
| `experimental.serverActions.bodySizeLimit`                   | `SizeLimit`                                                                 | —      | 操作请求体大小限制   | 不主动启用或覆盖                |
| `experimental.slowModuleDetection.buildTimeThresholdMs`      | `number`                                                                    | —      | 慢构建阈值（毫秒）   | 不主动启用或覆盖                |
| `experimental.sri.algorithm`                                 | `sha256 / sha384 / sha512`                                                  | —      | 摘要算法             | 不主动启用或覆盖                |
| `experimental.staleTimes.dynamic`                            | `number`                                                                    | `0`    | 动态路由缓存秒数     | 不主动启用或覆盖                |
| `experimental.staleTimes.static`                             | `number`                                                                    | `300`  | 静态路由缓存秒数     | 不主动启用或覆盖                |
| `experimental.swcEnvOptions.coreJs`                          | `string`                                                                    | —      | core-js版本          | 不主动启用或覆盖                |
| `experimental.swcEnvOptions.debug`                           | `boolean`                                                                   | —      | 调试输出             | 不主动启用或覆盖                |
| `experimental.swcEnvOptions.exclude`                         | `Array<string>`                                                             | —      | 排除列表             | 不主动启用或覆盖                |
| `experimental.swcEnvOptions.forceAllTransforms`              | `boolean`                                                                   | —      | 强制所有转换         | 不主动启用或覆盖                |
| `experimental.swcEnvOptions.include`                         | `Array<string>`                                                             | —      | 包含列表             | 不主动启用或覆盖                |
| `experimental.swcEnvOptions.loose`                           | `boolean`                                                                   | —      | 宽松模式             | 不主动启用或覆盖                |
| `experimental.swcEnvOptions.mode`                            | `usage / entry`                                                             | —      | 转换模式             | 不主动启用或覆盖                |
| `experimental.swcEnvOptions.shippedProposals`                | `boolean`                                                                   | —      | 已发布提案           | 不主动启用或覆盖                |
| `experimental.swcEnvOptions.skip`                            | `Array<string>`                                                             | —      | 跳过项目             | 不主动启用或覆盖                |
| `experimental.turbopackAdditionalRoots[*].ignoreIfMissing`   | `boolean`                                                                   | —      | 忽略缺失目录         | 不主动启用或覆盖                |
| `experimental.turbopackAdditionalRoots[*].path`              | `string`                                                                    | —      | 路径                 | 不主动启用或覆盖                |
| `experimental.turbopackChunking.clusters`                    | `Array<Array<RegExp>>`                                                      | —      | 分块聚类             | 不主动启用或覆盖                |
| `experimental.turbopackChunking.firstPageLoadPriority`       | `number`                                                                    | —      | 首次加载优先级       | 不主动启用或覆盖                |
| `experimental.turbopackChunking.generateComponentChunks`     | `boolean`                                                                   | —      | 生成组件块           | 不主动启用或覆盖                |
| `experimental.turbopackChunking.maxChunkCountPerGroup`       | `number`                                                                    | —      | 每组最大块数         | 不主动启用或覆盖                |
| `experimental.turbopackChunking.maxChunkSize`                | `number`                                                                    | —      | 最大块大小           | 不主动启用或覆盖                |
| `experimental.turbopackChunking.maxMergeChunkSize`           | `number`                                                                    | —      | 合并块大小上限       | 不主动启用或覆盖                |
| `experimental.turbopackChunking.maxMergeServerChunkSize`     | `number`                                                                    | —      | 服务端合并上限       | 不主动启用或覆盖                |
| `experimental.turbopackChunking.maxServerChunkSize`          | `number`                                                                    | —      | 服务端最大块大小     | 不主动启用或覆盖                |
| `experimental.turbopackChunking.minChunkSize`                | `number`                                                                    | —      | 最小块大小           | 不主动启用或覆盖                |
| `experimental.turbopackChunking.minComponentChunkSize`       | `number`                                                                    | —      | 最小组件块大小       | 不主动启用或覆盖                |
| `experimental.turbopackChunking.minServerChunkSize`          | `number`                                                                    | —      | 服务端最小块大小     | 不主动启用或覆盖                |
| `experimental.turbopackChunking.priorityBoost`               | `number`                                                                    | —      | 优先级增量           | 不主动启用或覆盖                |
| `experimental.turbopackChunking.priorityRoutes`              | `Array<RegExp>`                                                             | —      | 优先路由             | 不主动启用或覆盖                |
| `experimental.turbopackChunking.requestCost`                 | `number`                                                                    | —      | 请求成本权重         | 不主动启用或覆盖                |
| `experimental.turbopackGc.minProgressMs`                     | `number`                                                                    | —      | 最短进展时间（毫秒） | 不主动启用或覆盖                |
| `experimental.turbopackGc.rootTtlMs`                         | `number`                                                                    | —      | 根节点存活期（毫秒） | 不主动启用或覆盖                |
| `experimental.turbopackMinify.client`                        | `boolean`                                                                   | —      | 客户端压缩           | 不主动启用或覆盖                |
| `experimental.turbopackMinify.edge`                          | `boolean`                                                                   | —      | 边缘运行时压缩       | 不主动启用或覆盖                |
| `experimental.turbopackMinify.server`                        | `boolean`                                                                   | —      | 服务端压缩           | 不主动启用或覆盖                |

### httpAgentOptions 子项

| 配置路径                     | 类型或取值 | 初始值 | 用途         | Workbase 建议 |
| ---------------------------- | ---------- | ------ | ------------ | ------------- |
| `httpAgentOptions.keepAlive` | `boolean`  | `true` | 复用HTTP连接 | 沿用默认      |

### i18n 子项

| 配置路径                       | 类型或取值      | 初始值 | 用途         | Workbase 建议  |
| ------------------------------ | --------------- | ------ | ------------ | -------------- |
| `i18n.defaultLocale`           | `string`        | —      | 默认语言     | 当前栈无需配置 |
| `i18n.domains`                 | `Array<object>` | —      | 域名列表     | 当前栈无需配置 |
| `i18n.domains[].defaultLocale` | `string`        | —      | 默认语言     | 当前栈无需配置 |
| `i18n.domains[].domain`        | `string`        | —      | 域名         | 当前栈无需配置 |
| `i18n.domains[].http`          | `true`          | —      | 使用HTTP     | 当前栈无需配置 |
| `i18n.domains[].locales`       | `Array<string>` | —      | 支持语言     | 当前栈无需配置 |
| `i18n.localeDetection`         | `false`         | —      | 自动语言检测 | 当前栈无需配置 |
| `i18n.locales`                 | `Array<string>` | —      | 支持语言     | 当前栈无需配置 |

### images 子项

| 配置路径                           | 类型或取值                                       | 初始值                                            | 用途                   | Workbase 建议               |
| ---------------------------------- | ------------------------------------------------ | ------------------------------------------------- | ---------------------- | --------------------------- |
| `images.contentDispositionType`    | `inline / attachment`                            | `"attachment"`                                    | 图片响应下载或展示方式 | 沿用默认                    |
| `images.contentSecurityPolicy`     | `string`                                         | `"script-src 'none'; frame-src 'none'; sandbox;"` | 图片响应内容安全策略   | 沿用默认                    |
| `images.customCacheHandler`        | `boolean`                                        | `false`                                           | 自定义图片缓存处理     | 沿用默认                    |
| `images.dangerouslyAllowLocalIP`   | `boolean`                                        | `false`                                           | 允许访问本地IP         | 沿用默认                    |
| `images.dangerouslyAllowSVG`       | `boolean`                                        | `false`                                           | 允许SVG输入            | 沿用默认                    |
| `images.deviceSizes`               | `Array<number>`                                  | `[640,750,828,1080,1200,1920,2048,3840]`          | 设备宽度候选           | 沿用默认                    |
| `images.disableStaticImages`       | `boolean`                                        | `false`                                           | 禁用静态图片导入       | 沿用默认                    |
| `images.domains`                   | `Array<string>`                                  | `[]`                                              | 域名列表               | 旧项，images.remotePatterns |
| `images.formats`                   | `Array<image/avif / image/webp>`                 | `["image/webp"]`                                  | 输出格式               | 沿用默认                    |
| `images.imageSizes`                | `Array<number>`                                  | `[32,48,64,96,128,256,384]`                       | 图片宽度候选           | 沿用默认                    |
| `images.loader`                    | `default / imgix / cloudinary / akamai / custom` | `"default"`                                       | 加载器                 | 沿用默认                    |
| `images.loaderFile`                | `string`                                         | `""`                                              | 自定义加载器文件       | 沿用默认                    |
| `images.localPatterns`             | `Array<object>`                                  | —                                                 | 本地图片规则           | 沿用默认                    |
| `images.localPatterns[].pathname`  | `string`                                         | —                                                 | 路径匹配               | 沿用默认                    |
| `images.localPatterns[].search`    | `string`                                         | —                                                 | 查询串匹配             | 沿用默认                    |
| `images.maximumDiskCacheSize`      | `number`                                         | —                                                 | 磁盘缓存上限           | 沿用默认                    |
| `images.maximumRedirects`          | `number`                                         | `3`                                               | 最大重定向次数         | 沿用默认                    |
| `images.maximumResponseBody`       | `number`                                         | `50000000`                                        | 上游响应体大小上限     | 沿用默认                    |
| `images.minimumCacheTTL`           | `number`                                         | `14400`                                           | 最短缓存秒数           | 沿用默认                    |
| `images.path`                      | `string`                                         | `"/_next/image"`                                  | 路径                   | 沿用默认                    |
| `images.qualities`                 | `Array<number>`                                  | `[75]`                                            | 允许的质量值           | 沿用默认                    |
| `images.remotePatterns`            | `Array<URL / object>`                            | `[]`                                              | 远端图片规则           | 接入头像时限定来源和路径    |
| `images.remotePatterns[].hostname` | `string`                                         | —                                                 | 主机名                 | 沿用默认                    |
| `images.remotePatterns[].pathname` | `string`                                         | —                                                 | 路径匹配               | 沿用默认                    |
| `images.remotePatterns[].port`     | `string`                                         | —                                                 | 端口                   | 沿用默认                    |
| `images.remotePatterns[].protocol` | `http / https`                                   | —                                                 | 协议                   | 沿用默认                    |
| `images.remotePatterns[].search`   | `string`                                         | —                                                 | 查询串匹配             | 沿用默认                    |
| `images.unoptimized`               | `boolean`                                        | `false`                                           | 跳过优化               | 沿用默认                    |

### logging 子项

| 配置路径                          | 类型或取值               | 初始值 | 用途             | Workbase 建议 |
| --------------------------------- | ------------------------ | ------ | ---------------- | ------------- |
| `logging.browserToTerminal`       | `boolean / error / warn` | —      | 浏览器日志转终端 | 沿用默认      |
| `logging.fetches`                 | `object`                 | —      | fetch日志        | 沿用默认      |
| `logging.fetches.fullUrl`         | `boolean`                | —      | 记录完整URL      | 沿用默认      |
| `logging.fetches.hmrRefreshes`    | `boolean`                | —      | 记录热刷新请求   | 沿用默认      |
| `logging.incomingRequests`        | `boolean / object`       | —      | 入站请求日志     | 沿用默认      |
| `logging.incomingRequests.ignore` | `RegExp[]`               | —      | 忽略匹配项       | 沿用默认      |
| `logging.serverFunctions`         | `boolean`                | `true` | 服务端函数日志   | 沿用默认      |

### modularizeImports[*] 子项

| 配置路径                                     | 类型或取值                        | 初始值 | 用途             | Workbase 建议 |
| -------------------------------------------- | --------------------------------- | ------ | ---------------- | ------------- |
| `modularizeImports[*].preventFullImport`     | `boolean`                         | —      | 禁止整包导入     | 沿用默认      |
| `modularizeImports[*].skipDefaultConversion` | `boolean`                         | —      | 跳过默认导入转换 | 沿用默认      |
| `modularizeImports[*].transform`             | `string / Record<string, string>` | —      | 导入转换模板     | 沿用默认      |

### onDemandEntries 子项

| 配置路径                            | 类型或取值 | 初始值  | 用途             | Workbase 建议 |
| ----------------------------------- | ---------- | ------- | ---------------- | ------------- |
| `onDemandEntries.maxInactiveAge`    | `number`   | `60000` | 不活跃保留毫秒数 | 沿用默认      |
| `onDemandEntries.pagesBufferLength` | `number`   | `5`     | 保留页面数       | 沿用默认      |

### reactCompiler 子项

| 配置路径                                                                | 类型或取值                            | 初始值 | 用途               | Workbase 建议 |
| ----------------------------------------------------------------------- | ------------------------------------- | ------ | ------------------ | ------------- |
| `reactCompiler.compilationMode`                                         | `infer / annotation / all`            | —      | 编译范围           | 沿用默认      |
| `reactCompiler.environment`                                             | `object`                              | —      | 编译环境           | 沿用默认      |
| `reactCompiler.environment.enablePreserveExistingMemoizationGuarantees` | `boolean`                             | —      | 保留已有记忆化保证 | 沿用默认      |
| `reactCompiler.panicThreshold`                                          | `none / critical_errors / all_errors` | —      | 编译错误中断阈值   | 沿用默认      |

### sassOptions 子项

| 配置路径                     | 类型或取值 | 初始值 | 用途     | Workbase 建议  |
| ---------------------------- | ---------- | ------ | -------- | -------------- |
| `sassOptions.implementation` | `string`   | —      | Sass实现 | 当前栈无需配置 |

### turbopack 子项

| 配置路径                                     | 类型或取值                                                                                        | 初始值 | 用途             | Workbase 建议               |
| -------------------------------------------- | ------------------------------------------------------------------------------------------------- | ------ | ---------------- | --------------------------- |
| `turbopack.chunkLoadingGlobal`               | `string`                                                                                          | —      | 分块加载全局变量 | 沿用默认                    |
| `turbopack.debugIds`                         | `boolean`                                                                                         | —      | 调试标识         | 沿用默认                    |
| `turbopack.ignoreIssue`                      | `Array<object>`                                                                                   | —      | 忽略指定诊断     | 沿用默认                    |
| `turbopack.ignoreIssue[].description`        | `string / RegExp`                                                                                 | —      | 匹配描述         | 沿用默认                    |
| `turbopack.ignoreIssue[].path`               | `string / RegExp`                                                                                 | —      | 路径             | 沿用默认                    |
| `turbopack.ignoreIssue[].title`              | `string / RegExp`                                                                                 | —      | 匹配标题         | 沿用默认                    |
| `turbopack.resolveAlias`                     | `Record<string, false / string / Array<string> / Record<string, false / string / Array<string>>>` | —      | 模块别名         | 沿用默认                    |
| `turbopack.resolveExtensions`                | `Array<string>`                                                                                   | —      | 解析扩展名顺序   | 沿用默认                    |
| `turbopack.root`                             | `string`                                                                                          | —      | 项目根目录       | 沿用默认                    |
| `turbopack.rules`                            | `Record<string, object / Array<string / object / object>>`                                        | —      | 文件匹配规则     | 已配 Less 和 Tailwind，保留 |
| `turbopack.rules[*].as`                      | `string`                                                                                          | —      | 输出文件名模式   | 样式规则使用                |
| `turbopack.rules[*].condition`               | `object / "browser" / "foreign" / "development" / "production" / "node" / "edge-light"`           | —      | 匹配条件         | 样式规则使用                |
| `turbopack.rules[*].condition.all`           | `Array<object / "browser" / "foreign" / "development" / "production" / "node" / "edge-light">`    | —      | 全部满足         | 沿用默认                    |
| `turbopack.rules[*].condition.any`           | `Array<object / "browser" / "foreign" / "development" / "production" / "node" / "edge-light">`    | —      | 任一满足         | 沿用默认                    |
| `turbopack.rules[*].condition.content`       | `RegExp`                                                                                          | —      | 匹配文件内容     | 沿用默认                    |
| `turbopack.rules[*].condition.contentType`   | `string / RegExp`                                                                                 | —      | 匹配内容类型     | 沿用默认                    |
| `turbopack.rules[*].condition.not`           | `object / "browser" / "foreign" / "development" / "production" / "node" / "edge-light"`           | —      | 取反             | 样式规则使用                |
| `turbopack.rules[*].condition.path`          | `string / RegExp`                                                                                 | —      | 路径             | 样式规则使用                |
| `turbopack.rules[*].condition.query`         | `string / RegExp`                                                                                 | —      | 匹配资源查询串   | 沿用默认                    |
| `turbopack.rules[*].loaders`                 | `Array<string / object>`                                                                          | —      | 加载器链         | 样式规则使用                |
| `turbopack.rules[*].loaders[].loader`        | `string`                                                                                          | —      | 加载器           | 沿用默认                    |
| `turbopack.rules[*].loaders[].options`       | `Record<string, JSONValue>`                                                                       | —      | 加载器参数       | 沿用默认                    |
| `turbopack.rules[*].type`                    | `asset / ecmascript / typescript / css / css-module / json / wasm / raw / node / bytes / text`    | —      | 类型或策略       | 沿用默认                    |
| `turbopack.rules[*][].as`                    | `string`                                                                                          | —      | 输出文件名模式   | 沿用默认                    |
| `turbopack.rules[*][].condition`             | `object / "browser" / "foreign" / "development" / "production" / "node" / "edge-light"`           | —      | 匹配条件         | 沿用默认                    |
| `turbopack.rules[*][].condition.all`         | `Array<object / "browser" / "foreign" / "development" / "production" / "node" / "edge-light">`    | —      | 全部满足         | 沿用默认                    |
| `turbopack.rules[*][].condition.any`         | `Array<object / "browser" / "foreign" / "development" / "production" / "node" / "edge-light">`    | —      | 任一满足         | 沿用默认                    |
| `turbopack.rules[*][].condition.content`     | `RegExp`                                                                                          | —      | 匹配文件内容     | 沿用默认                    |
| `turbopack.rules[*][].condition.contentType` | `string / RegExp`                                                                                 | —      | 匹配内容类型     | 沿用默认                    |
| `turbopack.rules[*][].condition.not`         | `object / "browser" / "foreign" / "development" / "production" / "node" / "edge-light"`           | —      | 取反             | 沿用默认                    |
| `turbopack.rules[*][].condition.path`        | `string / RegExp`                                                                                 | —      | 路径             | 沿用默认                    |
| `turbopack.rules[*][].condition.query`       | `string / RegExp`                                                                                 | —      | 匹配资源查询串   | 沿用默认                    |
| `turbopack.rules[*][].loader`                | `string`                                                                                          | —      | 加载器           | 沿用默认                    |
| `turbopack.rules[*][].loaders`               | `Array<string / object>`                                                                          | —      | 加载器链         | 沿用默认                    |
| `turbopack.rules[*][].loaders[].loader`      | `string`                                                                                          | —      | 加载器           | 沿用默认                    |
| `turbopack.rules[*][].loaders[].options`     | `Record<string, JSONValue>`                                                                       | —      | 加载器参数       | 沿用默认                    |
| `turbopack.rules[*][].options`               | `Record<string, JSONValue>`                                                                       | —      | 加载器参数       | 沿用默认                    |
| `turbopack.rules[*][].type`                  | `asset / ecmascript / typescript / css / css-module / json / wasm / raw / node / bytes / text`    | —      | 类型或策略       | 沿用默认                    |

### typescript 子项

| 配置路径                       | 类型或取值 | 初始值  | 用途             | Workbase 建议 |
| ------------------------------ | ---------- | ------- | ---------------- | ------------- |
| `typescript.ignoreBuildErrors` | `boolean`  | `false` | 忽略构建类型错误 | 保持 false    |
| `typescript.tsconfigPath`      | `string`   | —       | TS配置文件路径   | 沿用默认      |

### watchOptions 子项

| 配置路径                      | 类型或取值 | 初始值 | 用途           | Workbase 建议 |
| ----------------------------- | ---------- | ------ | -------------- | ------------- |
| `watchOptions.pollIntervalMs` | `number`   | —      | 轮询间隔毫秒数 | 沿用默认      |

## cacheLife 内置预设（秒）

| 名称    | stale | revalidate | expire     |
| ------- | ----- | ---------- | ---------- |
| default | —     | 900        | 4294967294 |
| seconds | 30    | 1          | 60         |
| minutes | 300   | 60         | 3600       |
| hours   | 300   | 3600       | 86400      |
| days    | 300   | 86400      | 604800     |
| weeks   | 300   | 604800     | 2592000    |
| max     | 300   | 2592000    | 31536000   |

## 核对依据

- 本地类型与默认值见 `node_modules/next/dist/server/config-shared.d.ts` 和同目录的 `config-shared.js`。
- 字段校验见 `node_modules/next/dist/server/config-schema.js`，迁移警告和组合限制见 `node_modules/next/dist/server/config.js`。
- 本版本随包文档见 `node_modules/next/dist/docs/app/api-reference/config/next-config-js/`。线上 [Next.js 配置参考](https://nextjs.org/docs/app/api-reference/config/next-config-js) 可能对应更新版本。
