# Workbase Next Front 项目指南

本指南适用于整个仓库。默认使用简体中文沟通。开始工作前查看 `git status --short`、目标模块、相关测试和[前端开发规范](docs/前端规范.md)。保留用户已有的暂存和未暂存修改，避免无关重构与全仓格式化。

项目使用 Next.js App Router、React、TypeScript、Ant Design、Tailwind CSS、Less 和 next-intl。开发环境与 CI 对齐，使用 Node.js 24 和 `package.json` 中 `packageManager` 指定的 pnpm。依赖版本以锁文件和本地安装结果为准。执行命令前先核对下方人工操作限制。

## 必须由人工手动执行的操作

以下操作由开发者在自己的终端执行。代理可以检查当前版本、分析影响、提供命令和验证步骤，不得直接执行，也不得借助其他包管理器、脚本、工具或子任务间接触发。

- **生产打包**。包括 `pnpm build`、`next build` 和其他生成生产构建产物的命令。检查构建配置时可以阅读已有日志，不得为复现问题自行打包。
- **安装或变更依赖和插件**。包括初始化安装、添加、升级、降级、替换、卸载项目依赖、开发工具和插件，以及安装 Skill、浏览器或全局工具。例如 `pnpm install`、`pnpm add`、`pnpm update`、`pnpm remove`、`pnpm exec playwright install`。不得用 `npx` 或 `pnpm dlx` 临时下载安装缺失工具。
- **处理依赖变更**。先说明现有依赖为何无法满足需求、建议包名与版本、兼容性及影响，提供人工执行命令。不要手改锁文件模拟安装结果，也不要仅凭 Knip 报告删除预装依赖。

可使用已安装的本地工具执行开发、静态检查、类型检查和测试。需要人工操作时，继续完成不依赖该操作的工作，交付时单列待执行命令、预期结果和未验证范围。收到人工执行结果后再继续相关验证。

## 项目目录

按使用范围组织代码。页面专用代码放在该页面目录内，同一业务模块的多个页面共用时放到最近的共同路由段，跨业务模块复用时再提取到 `src/` 下的共享目录。以下路径包含已有目录和按需创建的目录，不预建空目录。

### 项目级目录

| 路径                                                  | 职责                                                                                                  |
| ----------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `src/app/<业务模块>/`                                 | 按 Next.js App Router 组织路由页面、子路由和模块专属代码。新增页面通过对应路由段的 `page.tsx` 接入。  |
| `src/app/layout.tsx`、`src/app/<业务模块>/layout.tsx` | 根布局负责全局上下文、字体和样式注册，嵌套布局负责模块导航、菜单和共享界面。                          |
| `src/components/`                                     | 跨模块复用的 UI 组件，如骨架屏和空状态。通过属性和回调与页面交互，不依赖具体页面的实现。              |
| `src/hooks/`                                          | 跨模块复用的自定义 Hook，如通用分页和选择逻辑。                                                       |
| `src/services/`                                       | 跨模块共享的业务服务，组合接口调用、转换数据并处理业务规则。                                          |
| `src/api/`                                            | 按业务域集中管理对外请求函数、接口参数和响应校验。即使接口只供一个页面调用，请求函数也放在这里。      |
| `src/app/api/<资源>/route.ts`                         | 需要由 Next.js 对外提供 HTTP 接口时，在此实现服务端路由处理器。                                       |
| `src/models/`                                         | 领域模型与跨模块共享的业务类型。                                                                      |
| `src/types/`                                          | 全局类型和模块声明，如 `styles.d.ts`。                                                                |
| `src/store/`                                          | 按领域组织跨页面共享的 Zustand 客户端状态。                                                           |
| `src/constants/`                                      | 跨模块共享的常量、枚举和固定映射。                                                                    |
| `src/utils/`、`src/utils/http/`                       | 通用纯函数及基础设施工具。HTTP 请求封装、超时和通用错误处理放在 `http/` 下。                          |
| `src/providers/`                                      | 应用级上下文、Ant Design 语言配置和主题 Token，入口为 `AppProviders.tsx` 和 `theme.ts`。              |
| `src/config/`、`src/i18n/`                            | 应用配置、国际化请求配置和多语言文案。                                                  |
| `src/assets/`、`src/styles/`                          | 由源码导入的静态资源和共享样式。Tailwind 主题与全局基础样式入口保留在 `src/app/globals.css`。         |
| `public/`                                             | 通过站点根路径直接访问的公开静态资源，禁止存放私密文件。                                              |
| `config/`                                             | 工程辅助配置和自定义检查插件，如 Oxlint 插件封装。                                                    |
| `docs/`、`scripts/`                                   | 项目规范、功能规格、架构决策记录和本地工程脚本。                                                      |
| `tests/unit/`、`tests/e2e/`                           | Vitest 跨模块单元及组件测试、Playwright 端到端测试。工程规范回归用例在 `tests/lint-config.test.mjs`。 |
| `.agents/skills/`、`.github/workflows/`               | 项目级 Skill 和持续集成工作流。                                                                       |

### 页面级目录

以下路径相对于页面所在的路由段，例如 `src/app/orders/` 或 `src/app/orders/[id]/`。列表页与详情页都可以有自己的 `components/` 和 `hooks/`。

| 路径                                        | 职责                                                                                |
| ------------------------------------------- | ----------------------------------------------------------------------------------- |
| `page.tsx`                                  | 页面入口，读取路由参数、组织数据加载和组合页面组件。                                |
| `components/`                               | 页面专属组件，如 `OrderFilters.tsx`、`OrderTable.tsx`。组件私有样式与组件就近放置。 |
| `hooks/`                                    | 页面专属自定义 Hook，如 `useOrderFilters.ts`，管理筛选交互和 URL 同步。             |
| `services/`                                 | 页面专属业务服务，如组合订单与物流接口生成详情视图数据。底层请求复用 `src/api/`。   |
| `types.ts` 或 `types/`                      | 页面表单、视图数据和组件间共享的局部类型。                                          |
| `constants.ts` 或 `constants/`              | 页面专用的默认值、筛选选项和字段映射。                                              |
| `utils/`                                    | 页面专用的参数解析、格式转换等纯函数，可就近放置测试。                              |
| `page.module.less`                          | 页面布局及局部样式。                                                                |
| `loading.tsx`、`error.tsx`、`not-found.tsx` | 按需提供当前路由段的加载、错误恢复和资源不存在时的界面。                            |

例如，订单详情专用 Hook 放在 `src/app/orders/[id]/hooks/useOrderDetail.ts`。列表和详情都使用的订单状态组件放在 `src/app/orders/components/OrderStatus.tsx`。其他业务模块也需要的通用状态标签才提取为 `src/components/StatusTag.tsx`。

页面内部的 `components/`、`hooks/` 等目录不放路由入口文件。不要跨业务模块直接导入其他页面的内部实现。不要直接编辑 `.next/`、`next-env.d.ts`、`coverage/`、`test-results/` 或代码生成器的输出。

## 前端编码规约

### JavaScript 与 TypeScript

- 新业务代码优先使用 `.ts` 和 `.tsx`。JavaScript 和工具脚本采用 ES6+ 写法，优先使用 ES Modules 的 `import` 和 `export`，遵循现有工具对模块格式的要求。
- 默认用 `const`，需要重新赋值时用 `let`，禁止 `var`。优先使用模板字符串、参数默认值、解构、展开语法和简洁的箭头回调。需要动态 `this` 时保留普通函数。
- 使用严格相等比较。仅在值为 `null` 或 `undefined` 时使用默认值的场景，优先用 `??`，保留合法的 `0`、空字符串和 `false`。可选链不能代替必填数据校验。
- 用 `async/await` 表达异步流程，处理 Promise 拒绝和错误恢复。独立请求可用 `Promise.all` 并发，有先后依赖时顺序执行。避免用 `forEach(async ...)` 等待批量任务。
- 保持 TypeScript 严格检查。禁止显式 `any`、非空断言和无依据的双重类型断言。TypeScript 负责静态类型约束。后端接口响应和用户输入先按 `unknown` 处理，通过 Zod 运行时校验后再使用。
- 项目启用了 `noUncheckedIndexedAccess` 和 `exactOptionalPropertyTypes`。读取数组或字典后处理缺失值，按接口契约区分省略属性与显式传入 `undefined`。
- 仅用于类型的导入使用 `import type`。跨目录引用可用指向 `src/` 的 `@/`，同目录优先相对路径。遵循现有导入分组，保留副作用导入的执行顺序。
- 组件和类型使用 PascalCase，变量和函数使用 camelCase，自定义 Hook 以 `use` 开头。布尔变量表达明确判断，如 `isLoading`、`canEdit`。注释说明业务约束和设计原因。
- 遵循 Oxfmt 配置，使用两空格缩进、单引号、分号、LF、JSX 双引号，目标行宽 100。不要通过关闭规则、降低严格度或批量忽略告警让检查通过。

### Next.js 与 React

- 编写代码前先读 `node_modules/next/dist/docs/` 下对应版本的指南。服务端边界参考 `app/getting-started/server-and-client-components.md`，缓存参考 `app/getting-started/caching.md`。
- 页面和布局默认使用服务端组件。把事件处理、浏览器 API 和交互状态放在最小的客户端组件中。跨边界传递可序列化的数据，避免将服务端配置、凭据或整份私有对象传给客户端。
- 项目开启了 Cache Components、部分预取和 React Compiler。用就近的 `Suspense` 隔离动态内容。新增缓存时明确共享范围、缓存键、有效期和写入后的失效策略，禁止跨用户复用私有数据。
- 组件通过组合拆分职责。避免在一个组件中堆叠大量布尔开关。列表使用稳定的业务标识作为键，排序、筛选、插入时不可依赖数组下标维持身份。
- 保持 Hook 调用顺序及依赖完整。可从现有数据计算的值在渲染时推导，用户操作放入事件处理器。Effect 用于同步外部系统，清理订阅、计时器和未完成的请求。
- 不直接修改 props、状态或缓存对象。性能优化先定位瓶颈，再决定是否手动使用记忆化、虚拟列表或延迟加载。图片遵循项目检查规则，优先使用 `next/image` 并提供合适的替代文本。

### 业务数据、状态与异常

- 先核对接口契约、字段含义、分页起点、时间单位和错误语义。缺少契约时标明假设，测试数据与真实请求分开，避免将模拟成功逻辑留在生产路径中。
- 可分享的筛选、排序和分页放入 URL，临时交互状态就近维护。跨页面客户端状态再考虑 Zustand。服务端组件可直接读取服务端数据，避免为同一份数据维护多份可写副本。
- 使用 TanStack Query 时保持客户端实例稳定，查询键包含影响结果的可变参数。写入成功后更新或失效受影响的查询。处理快速切换条件时的过期响应，避免旧结果覆盖新条件。
- 表单明确初始值、校验时机、提交中状态和失败恢复方式。防止重复提交，失败后保留可修正的输入。前端权限控制用于界面呈现，受保护的操作仍须由服务端校验。
- 区分加载中、无数据、无匹配结果、无权限和请求失败。错误提示说明用户可采取的下一步。日志和提示不暴露密钥、令牌、个人信息或内部堆栈。

### 页面、样式与国际化

- 优先复用现有组件和 Ant Design 公开接口。保留根布局中的 `Suspense`、`AntdRegistry`、`NextIntlClientProvider` 和 `AppProviders`。仅在 `src/providers/AppProviders.tsx` 引入 `ConfigProvider`。
- 主题 Token 集中在 `src/providers/theme.ts`。优先使用 Token 和组件语义样式接口，避免依赖 antd 内部 DOM 层级、生成类名或全局强制覆盖。
- Tailwind 主题及全局基础样式放在 `src/app/globals.css`。局部样式优先使用 CSS Modules，Less 使用 `*.module.less`。通过 `styles['home']` 访问时核对类名，现有声明无法检查具体拼写。
- 使用语义化结构、可访问名称和可见焦点。弹窗检查键盘关闭与焦点恢复，表单错误与字段关联。检查窄屏、长文案、内容溢出及实际支持的主题，避免只靠颜色传递状态。
- 使用中文命名空间，直接将中文原文传给 `t()`。在 `src/i18n/messages.ts` 中维护中文键与英文译文，保留相同的插值参数，中文资源由键生成。默认中文，调整 `APP_LOCALE` 后重启开发服务，路由不加语言前缀。
- 默认环境由 Next.js 原生加载。显式指定 `APP_ENV` 时使用 POSIX Shell 选择环境文件，禁止使用 Node.js 脚本识别环境。确定的配置直接读取 `process.env`，必要时提供默认值。登录跳转、请求凭据在使用时校验。固定代理和图片地址直接使用，不在启动时额外校验。不要提交本地环境文件或将秘密值写入客户端可见的变量。

## 场景与工具选择指引

### 核心依赖包使用场景

根据具体开发场景选择合适的依赖包。已安装的包直接使用，新增依赖需遵循人工安装规则。

| 场景                     | 依赖包                           | 使用时机与要点                                                                                     |
| ------------------------ | -------------------------------- | -------------------------------------------------------------------------------------------------- |
| **UI 组件库**            | `antd` (Ant Design)              | 表单、表格、弹窗、导航等标准业务组件。优先使用公开 API，避免依赖内部实现。                        |
| **高级业务组件**         | `@ant-design/pro-components`     | 数据密集型页面的高级组件。ProTable（带筛选/排序/分页的表格）、ProForm（复杂表单）、ProLayout（企业布局）、ProDescriptions（描述列表）、ProCard（卡片容器）。适合中后台管理页面，自带数据绑定和请求管理。 |
| **样式方案**             | `tailwindcss`、`less`            | 布局和通用样式用 Tailwind，复杂组件样式用 Less Modules。保持 Token 化，避免魔法数字。             |
| **表单处理**             | `react-hook-form`、`zod`         | 复杂表单用 react-hook-form 管理状态，用 Zod 定义校验规则。简单表单可用受控组件。                  |
| **数据请求**             | `@tanstack/react-query`、`axios` | 客户端数据请求用 TanStack Query 管理缓存和状态，底层请求用 `src/utils/http/` 封装的 axios。       |
| **状态管理**             | `zustand`                        | 跨页面共享的客户端状态（如用户信息、全局配置）。页面内状态优先用 Hook 和 URL 参数。               |
| **国际化**               | `next-intl`                      | 所有用户可见文案。用中文文案作为消息键，例如 `useTranslations('首页')` 和 `t('应用中心')`。 |
| **日期时间**             | `dayjs`                          | 日期格式化、解析和计算。服务端返回 ISO 8601，前端按用户时区展示。                                 |
| **数据校验**             | `zod`                            | 后端接口响应和用户输入的运行时校验。与 TypeScript 类型保持同步。                         |
| **图标**                 | `@ant-design/icons`              | 业务图标优先使用 antd 内置图标库。自定义图标用 SVG 组件或 iconfont。                              |
| **动画**                 | CSS Transitions、`framer-motion` | 简单过渡用 CSS。复杂动画序列、手势或物理效果可用 framer-motion（需先确认已安装）。               |
| **虚拟滚动**             | `@tanstack/react-virtual`        | 长列表（>1000 项）性能优化。先确认性能瓶颈再引入。                                                 |
| **图表可视化**           | `@ant-design/charts`、`echarts`  | 数据可视化。antd charts 适合标准图表，复杂交互用 echarts。遵循 `dataviz` Skill 配色规范。          |
| **文件上传**             | antd `Upload`、`FormData`        | 使用 antd Upload 组件，服务端接口用 multipart/form-data。大文件考虑分片上传。                      |
| **Markdown 渲染**        | `react-markdown`、`remark-gfm`   | 展示用户生成内容或文档。注意 XSS 防护，禁止 `dangerouslySetInnerHTML`。                           |
| **代码高亮**             | `prism-react-renderer`           | 代码块展示。指定语言和主题，支持明暗模式。                                                         |
| **拖拽排序**             | `@dnd-kit/core`、`@dnd-kit/sortable` | 列表项拖拽排序、看板拖拽。优先用 antd Table 的 `components.body.row` 配合 dnd-kit。              |
| **富文本编辑器**         | 视需求评估                       | 先确认是否可用 Markdown。如需富文本，提出依赖安装建议（如 Tiptap、Slate）。                       |
| **PDF 生成/预览**        | 视需求评估                       | 服务端生成 PDF 或前端预览，提出依赖建议（如 react-pdf、jsPDF）。                                  |
| **测试工具**             | `vitest`、`@testing-library/*`   | 单元和组件测试。用 Testing Library 断言用户可见行为，避免测试实现细节。                            |
| **端到端测试**           | `@playwright/test`               | 跨页面流程、表单提交、导航。用可访问名称定位元素，启用自动等待。                                   |

### 场景化 Skill 使用指引

根据任务类型选择对应 Skill。使用前先阅读 Skill 文档，遵循其输出格式和检查流程。

#### 需求分析与设计

| 场景                                     | 使用 Skill               | 触发时机与要点                                                                                     |
| ---------------------------------------- | ------------------------ | -------------------------------------------------------------------------------------------------- |
| 探索需求、明确业务规则                   | `brainstorming`          | **任何创建或修改功能前必用**。明确目标、边界、异常分支和验收条件。                                 |
| 拆分任务、制定实施计划                   | `writing-plans`          | 需求明确后，按可验证的业务行为拆分。列出文件、边界、测试层级。                                     |
| 审查架构、识别模块耦合                   | `improve-codebase-architecture` | 大规模重构前，或发现重复职责、循环依赖时。                                                        |
| React 组件架构与组合模式                 | `react-architecture-practices`、`composition-patterns` | 组件职责不清、布尔开关泛滥、需要灵活组合时。**优先使用本 Skill**。                |
| Next.js 缓存优化（Cache Components 已启用） | `next-cache-components-optimizer` | 优化首屏加载、修复非即时导航、诊断 Suspense 阻塞时。                                      |

#### 代码实现与样式

| 场景                                 | 使用 Skill                     | 触发时机与要点                                                                                     |
| ------------------------------------ | ------------------------------ | -------------------------------------------------------------------------------------------------- |
| Ant Design 组件使用                  | `antd`                         | **修改 antd 组件前必读**。用 MCP 或 CLI 查询当前版本 API、Token、示例。                           |
| 页面布局、响应式、交互状态           | `ui-ux-pro-max`                | 设计新页面、调整布局、处理多端适配时。包含 79 种风格、119 条 UX 指南。                            |
| Tailwind 工具类与设计系统            | `tailwind-design-system`       | 使用 Tailwind 实现布局、间距、颜色时。遵循设计 Token 层级。                                        |
| Less 样式编写                        | `less-best-practices`          | 编写 Less Modules 时。保持选择器扁平、变量语义化。                                                 |
| 组件样式与主题                       | `ui-styling`                   | 跨 Tailwind、Less、CSS Modules 的通用样式实践。                                                   |
| 现代 JavaScript 语法与模式           | `modern-javascript-patterns`   | 重构旧代码、落实 ES6+ 写法（解构、模板字符串、`async/await`）时。                                 |
| TypeScript 高级类型                  | `typescript-advanced-types`    | 泛型约束、联合类型、映射类型、条件类型时。保持类型易理解。                                         |
| React 最佳实践与性能优化             | `react-best-practices`、`vercel-react-best-practices` | 实现 React 组件、优化渲染性能、数据获取模式时。          |

#### 测试与质量保障

| 场景                                 | 使用 Skill                     | 触发时机与要点                                                                                     |
| ------------------------------------ | ------------------------------ | -------------------------------------------------------------------------------------------------- |
| 测试驱动开发                         | `test-driven-development`      | **实现任何功能或修复 Bug 前必用**。先写失败测试，再实现，最后重构。                               |
| Vitest 单元与组件测试                | `vitest`、`javascript-testing-patterns` | 编写纯函数、Hook、组件测试时。模拟外部依赖，断言可观察行为。                   |
| Playwright 端到端测试                | `playwright-best-practices`    | 编写 E2E 测试、修复不稳定用例、处理认证和异步时。                                                  |
| React 代码诊断                       | `react-doctor`                 | **完成功能、提交前必用**。运行 `--no-telemetry` 检查 lint、可访问性、架构。                       |
| UI/UX 审查                           | `web-design-guidelines`        | 审查界面可访问性、键盘交互、焦点管理、响应式布局时。                                               |
| 代码审查                             | `/code-review`                 | 审查 diff、PR、分支的正确性 Bug。指定 effort level（`low`\|`medium`\|`high`）。                   |
| 代码简化与重构                       | `/simplify`                    | 审查复用机会、简化逻辑、提升效率时。仅质量优化，不查找 Bug。                                       |

#### 数据可视化

| 场景                                 | 使用 Skill                     | 触发时机与要点                                                                                     |
| ------------------------------------ | ------------------------------ | -------------------------------------------------------------------------------------------------- |
| 图表、仪表盘、数据可视化             | `dataviz`                      | **创建任何图表前必读**。包含配色公式、验证器、图表类型选择。确保明暗模式一致。                     |

#### 特殊场景

| 场景                                 | 使用 Skill                     | 触发时机与要点                                                                                     |
| ------------------------------------ | ------------------------------ | -------------------------------------------------------------------------------------------------- |
| 启动并验证应用                       | `/run`                         | 需要在浏览器中查看实际效果、截图、确认改动生效时。                                                 |
| 初始化项目文档                       | `/init`                        | 新项目需要生成 CLAUDE.md 时。                                                                      |
| 安全审查                             | `/security-review`             | 审查分支的安全风险（XSS、注入、凭据泄露）时。                                                      |
| 减少权限提示                         | `/fewer-permission-prompts`    | 频繁遇到相同只读命令的权限提示时。生成 allowlist 到 `.claude/settings.json`。                      |

### 技能组合使用模式

按开发阶段组合使用 Skill，确保质量和效率。

#### 完整功能开发流程

```text
1. brainstorming          → 明确需求、验收条件
2. writing-plans          → 拆分任务、识别风险
3. test-driven-development → 红灯-绿灯-重构循环
4. 实现代码时：
   - antd                 → 查询组件 API（如使用 antd 组件）
   - ui-ux-pro-max        → 页面布局与交互
   - react-architecture-practices → 组件职责与组合
5. react-doctor           → 诊断问题（`--no-telemetry`）
6. vitest + playwright    → 运行测试，确认通过
7. /code-review           → 最终审查（可选）
```

#### Bug 修复流程

```text
1. 复现问题 → 确认当前行为
2. test-driven-development → 写回归测试（红灯）
3. 修复代码 → 测试通过（绿灯）
4. react-doctor           → 检查引入的问题
5. 提交前运行 pnpm check  → 静态检查
```

#### 重构流程

```text
1. 现有测试 → 固定当前行为
2. improve-codebase-architecture → 识别架构问题（可选）
3. react-architecture-practices  → 确定重构方向
4. 分步重构 → 每步运行测试
5. /simplify             → 检查简化机会
6. react-doctor          → 确认无退化
```

#### 新页面开发流程

```text
1. brainstorming         → 明确页面目标、状态
2. ui-ux-pro-max         → 设计布局、交互
3. antd                  → 选择合适组件
4. tailwind-design-system → 实现样式
5. test-driven-development → TDD 实现逻辑
6. web-design-guidelines → 审查可访问性
7. /run                  → 浏览器验证
```

## 变更流程（SDD + TDD）

采用规格驱动开发（SDD）明确预期行为，再通过测试驱动开发（TDD）逐项实现。规格、测试和交付说明使用相同的业务术语，确保每条验收条件都能找到验证依据。

### 1. 调研与规格

- 阅读用户要求、已有规格、相关路由、组件、接口、测试和调用方。先描述当前行为与目标行为的差异，标明本次不涉及的范围。
- 小改动在任务说明中列出验收条件即可。跨模块、新业务或复杂交互需要持久记录时，优先更新已有文档，没有合适位置时可在 `docs/specs/` 按功能创建中文规格。
- 规格至少说明使用者与目标、入口及权限、正常流程、边界与异常、数据契约、页面状态、验收条件和验证方式。涉及共享组件或接口时列出兼容性影响。
- 对会改变业务结果且无法从仓库确认的歧义，先向用户澄清。可逆的实现细节沿用现有约定，记录必要假设。需求变化时同步修订规格与测试。

### 2. 设计与任务拆分

按可独立验证的业务行为拆分任务。每项列出受影响的文件、数据来源、服务端与客户端边界、状态归属、测试层级和完成条件。先验证风险最高的假设，再实施依赖它的功能。

例如，需求为“列表切换筛选条件后回到第一页”，假设页码从 1 开始，验收条件可写成以下形式。

- **AC-1** 用户位于第 3 页并更改状态筛选时，页码回到第 1 页，已有排序保持不变。用 Vitest 验证参数转换。
- **AC-2** 用户刷新页面时，筛选控件与列表结果都符合当前 URL。用 Playwright 验证完整交互。
- **AC-3** 新条件没有匹配项时，页面展示无匹配提示并允许清除筛选。用组件测试验证提示和清除操作。

### 3. 失败测试、最小实现与重构

1. **红灯**。针对一项验收条件先写测试并单独运行。确认失败源于目标行为尚未实现。缺依赖、语法错误或环境故障不能作为有效的失败证据。修复缺陷先写能复现原问题的回归测试。
2. **绿灯**。只实现满足当前验收条件所需的代码，重跑同一测试，确认通过。不要删除断言、跳过用例、硬编码测试结果或放宽业务要求。
3. **重构**。在测试通过后整理命名、消除重复、调整组件职责，重跑目标用例及受影响的关联用例。每次循环完成后再处理下一项行为。
4. **回归**。对照规格逐项核实正常、边界和失败路径。纯重构先用现有测试或补充特征测试固定行为。纯文档、文案或视觉调整按风险检查链接、语言、布局和交互，无需人为制造失败测试。

### 4. 验证与交付

- 单元和组件测试用 Vitest 与 Testing Library。模块内用例就近放置，跨模块用例放在 `tests/unit/`，命名为 `*.test.ts` 或 `*.test.tsx`。默认环境为 jsdom。优先断言可观察行为，模拟外部边界，清理计时器和模拟状态。
- 端到端用例放在 `tests/e2e/*.spec.ts`。异步服务端组件、导航和跨页面流程优先通过 Playwright 验证。按角色及可访问名称定位，使用自动等待断言，避免固定时长休眠和依赖内部类名。
- 交付时列出实际变更、验收结果、运行过的检查、失败原因与剩余风险。区分已有问题和本次引入的问题。未执行的检查明确标注，不能以静态检查通过推断生产打包成功。
- 用户要求提交时仅纳入任务相关修改，先核对暂存区。遵循 Conventional Commits，例如 `fix(orders): 切换筛选条件时重置页码`。范围小写，标题不超过 100 个字符，保留 Husky 和 lint-staged 检查。

## 按任务使用 Skill

根据任务选择相关 Skill，使用前先读取对应的 `SKILL.md` 和必要的引用文件。优先查看项目 `.agents/skills/` 与当前会话提供的技能目录。仅采用与已安装版本和项目技术栈匹配的建议。缺少工具时说明影响，采用已有能力继续，不自动安装。

### 规格、架构与业务设计

- **需求探索**。使用 `brainstorming` 明确用户目标、业务规则、异常分支和验收条件。
- **方案与计划**。使用 `writing-plans` 将已明确的规格拆成有依赖顺序、可独立验证的任务。架构审查可按需参考 `improve-codebase-architecture`，识别模块耦合和重复职责。
- **React 架构**。优先参考 `react-best-practices`（React 架构实践）、`react-patterns`、`vercel-composition-patterns`、`vercel-react-best-practices`，分别核对模块边界、Hook、组件组合与渲染性能。
- **Next.js 缓存**。本项目已经启用 Cache Components，优先使用 `next-cache-components-optimizer` 检查缓存和动态边界。迁移旧模块时再参考 `next-cache-components-adoption`。

### 页面、样式与代码实现

- **页面与交互**。用 `ui-ux-pro-max`、`design` 梳理信息层级、响应式布局、交互及各类状态。涉及品牌或全局视觉规范时参考 `brand`、`design-system`。
- **Ant Design**。修改前先读 `antd`，运行 `pnpm list antd --depth 0`。用 antd MCP 查询匹配版本的 API、示例、语义样式、Token、弃用提示和破坏性变更。MCP 无法匹配时，使用已安装的 antd CLI，指定 `--version` 和 `--format json`，必要时核对对应版本官方文档。扩展插件另查其官方文档。
- **样式实现**。Tailwind 使用 `tailwind-design-system`，Less 使用 `less-best-practices`。可参考 `ui-styling` 的布局和可访问性建议，沿用项目已有组件库。
- **语言与类型**。JavaScript 使用 `modern-javascript-patterns` 落实 ES6+ 写法。涉及泛型约束、联合类型、类型映射时参考 `typescript-advanced-types`，优先选择调用方容易理解的类型。

### 测试、审查与诊断

- **行为变更**。实现前使用 `test-driven-development`。单元和组件测试参考 `vitest`、`javascript-testing-patterns`，浏览器测试和不稳定用例排查参考 `playwright-best-practices`。
- **页面审查**。使用 `web-design-guidelines` 检查可访问性、键盘交互、焦点和界面反馈。对动态页面结合浏览器实际操作核实。
- **改动后诊断**。React 代码按 `react-doctor` 检查本次改动，CLI 必须带 `--no-telemetry`。修改 antd 代码后按其 Skill 对改动文件运行 `antd lint`。工具缺失时遵循人工安装规则。

## 验证命令速查

执行前核对 `package.json` 中的实际脚本。优先运行目标用例，再按影响范围扩大验证。Oxlint 与 Stylelint 均要求零警告。

- **日常开发**。使用 `pnpm dev` 启动本地开发服务。静态检查可分别运行 `pnpm lint`、`pnpm lint:style`、`pnpm lint:md`、`pnpm format:check`、`pnpm typecheck`。其中类型检查会先生成 Next.js 路由类型。
- **文档**。检查路径、链接和命令。根目录 `AGENTS.md` 被 Markdownlint 和 Oxfmt 默认忽略，修改时使用 `pnpm exec markdownlint-cli2 -` 从标准输入检查中文正文，并比对 Next.js 自动维护区块。
- **代码提交前**。运行 `pnpm check` 完成上述五项静态检查。修改工程检查规则后追加 `pnpm test:lint`，调整文件或导出后可用 `pnpm lint:unused`。
- **单元与组件**。例如 `pnpm test tests/unit/providers.test.tsx` 运行指定文件，`pnpm test` 运行全部 Vitest 用例，`pnpm test:coverage` 生成覆盖率报告。
- **浏览器**。确认本机 Chrome 可用、端口 3210 空闲且同仓库没有其他开发服务，再运行 `pnpm test:e2e`。不要擅自终止用户进程。涉及语言时追加 `APP_LOCALE=en-US pnpm test:e2e`。
- **完整 CI 检查**。`pnpm check:ci` 依次执行静态检查、未使用代码检查、覆盖率和端到端测试，不包含生产打包。生产打包遵循人工操作限制。

## Next.js 官方指引（中文译文）

### 开发前核对当前版本

当前版本包含破坏性变更，API、开发约定和文件结构都可能与你在训练中学到的内容不同。编写任何代码前，先阅读 `node_modules/next/dist/docs/` 中的相关指南，并留意弃用提示。请从本文件所在目录解析路径。在多包仓库中，仓库根目录下可能找不到 `next` 包。

`next dev` 会写入并恢复开发指引原文，具体实现见 `node_modules/next/dist/server/lib/generate-agent-files.js`。如果从待提交的改动中移除该区块，下次启动时它会再次成为未提交的修改。将其随代码一并提交即可保持工作区整洁。

### 处理升级提醒

运行 `next dev` 或 `next build` 时，项目本地安装的 Next.js 命令行工具可能会发出升级提醒。这些提醒属于 `experimental.agentUpgrade` 工作流程。请按提醒中的指引操作。如果用户明确拒绝升级，请尊重用户的决定。

### 反馈 Next.js 问题

项目所有者已启用 `experimental.agentFeedback`，并授权执行本次反馈流程。启用后，`next dev` 会写入反馈指引原文，并在该区块被删除后恢复它。将 `AGENTS.md` 随本次改动一并提交，以保持工作区整洁。

处理当前请求时，对影响较大或反复出现的 Next.js 问题，仅记录匿名化的事实，作为候选反馈。重点关注以下情况。

- 崩溃、卡死、内存耗尽或运行异常缓慢。
- 行为、输出、报错或诊断信息有误。
- 文档缺失、表述不清或相互矛盾。
- 命令行工具、代码迁移工具（codemod）、技能（Skill）或升级流程出现意外行为，或需要采用不易想到的变通方法。

先继续完成用户请求，无需立即上报。常规调试不属于反馈范围。先验证改动，再决定是否将问题列为候选反馈。严禁记录代码、日志、路径、网址、密钥等机密信息、个人信息或项目专有数据。

符合条件的问题即使后来已修复或绕过，也应保留，并在反馈时注明最终结果。

最终回复前，统一检查一次候选反馈。若仍有候选项，请在声明了 `next` 依赖的 `package.json` 所在目录运行一次 `npx --no-install next internal agent-feedback-instructions`。不要通过管道传递或截断输出。按命令输出或错误提示操作。若网络沙箱阻止执行，请在允许联网的环境中重试。若仍无输出，照常继续。

<details>
<summary>查看 Next.js 自动维护的英文原文</summary>

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->

<!-- BEGIN:nextjs-agent-feedback -->

## Report Next.js feedback

The project owner enabled `experimental.agentFeedback`, authorizing this feedback pass. When enabled, `next dev` writes this block and restores it if removed. Commit `AGENTS.md` with your work to keep the tree clean.

During the current user request, retain anonymized facts as feedback candidates for meaningful or recurring Next.js issues:

- Crashes, hangs, OOMs, or unexpected slowness
- Incorrect behavior, output, errors, or diagnostics
- Missing, unclear, or conflicting documentation
- Unexpected CLI, codemod, Skill, or upgrade behavior and non-obvious workarounds

Continue the current user request without reporting immediately. Routine debugging is not feedback. Verify changes before retaining them as feedback candidates. Never retain code, logs, paths, URLs, secrets, personal information, or project-specific data.

Retain qualifying friction even if it is later fixed or worked around; record the final outcome during the reporting pass.

Before the final response, run one reporting pass. If candidates remain, run `npx --no-install next internal agent-feedback-instructions` once from the directory whose `package.json` declares `next` without piping or truncating its output. Follow its output or error guidance. If a network sandbox blocks it, retry with network access; if it still returns no output, continue normally.

<!-- END:nextjs-agent-feedback -->

</details>
