import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

const nextConfig: NextConfig = {
  // 实验性功能集中在这里，升级 Next.js 时需核对兼容性。
  experimental: {
    // 允许开发工具引导 AI 代理准备 Next.js 问题报告，提交前由开发者审核。
    agentFeedback: true,
  },

  // 启用组件缓存和部分预渲染，可用 'use cache' 显式复用组件或函数的结果。
  cacheComponents: true,
  // 依赖 cacheComponents，站内链接默认只预取目标路由的静态部分。
  partialPrefetching: true,
  // 由 React Compiler 自动缓存适合复用的计算结果，减少不必要的重新渲染。
  reactCompiler: true,
  // 指定需要额外转译的依赖包名，例如直接发布 TS/JSX 源码的组件库。
  transpilePackages: [],
  // 使用 next start 时，对支持压缩的响应启用 gzip。
  compress: true,

  // 配置 Turbopack 的样式编译流程。
  turbopack: {
    // 按文件名匹配规则，loaders 指定转换过程，as 指定转换后按哪种文件处理。
    rules: {
      // 将 Less 模块编译为 CSS Modules，通过输出扩展名保留类名的局部作用域。
      '*.module.less': { loaders: ['less-loader'], as: '*.module.css' },
      // 普通 Less 编译为全局 CSS。
      '*.less': {
        // 排除已由上一条规则处理的模块文件，避免重复编译。
        condition: { not: { path: '*.module.less' } },
        loaders: ['less-loader'],
        as: '*.css',
      },
      // 由 Tailwind 处理 CSS 中的主题和工具类指令，输出仍交给 CSS 管线。
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },

  // 工作台挂载在 /Workbase 下，站内 Link 和路由跳转会自动加此前缀。
  basePath: '/Workbase',
  // 根据实际页面生成路由类型，在类型检查时发现站内链接拼写错误。
  typedRoutes: true,
  // 指定 Next.js 识别页面和路由文件时接受的扩展名。
  pageExtensions: ['tsx', 'ts', 'jsx', 'js'],
  // 默认路径不追加尾斜杠，是否自动跳转由 skipTrailingSlashRedirect 控制。
  trailingSlash: false,
  // 保留框架的 URL 规范化处理，让 Proxy 看到规范化后的请求路径。
  skipProxyUrlNormalize: false,
  // 构建前清理输出目录，避免上次构建的产物残留。
  cleanDistDir: true,

  // 配置 next/image 内置优化器。
  images: {
    // 根据浏览器的 Accept 请求头优先选择 AVIF，其次选择 WebP。
    formats: ['image/avif', 'image/webp'],
    // 每个图片目录匹配其下所有子路径，留空时不添加远程来源。
    remotePatterns: (process.env['IMAGE_REMOTE_BASES'] ?? '')
      .split(',')
      .map((base) => base.trim().replace(/\/+$/, ''))
      .filter(Boolean)
      .map((base) => new URL(`${base}/**`)),
    // 防止图片源通过重定向跳到允许范围外。
    maximumRedirects: 0,
  },

  // 不因尾斜杠差异自动跳转，保留 /Workbase 和 /Workbase/ 两种入口。
  skipTrailingSlashRedirect: true,
  // 不在响应中添加标识 Next.js 的 X-Powered-By 头。
  poweredByHeader: false,
  // 重定向会改变浏览器地址栏，当前没有需要迁移的旧页面。
  redirects() {
    // 旧页面迁移规则放在这里，站内路径由 Next.js 自动添加 basePath。
    return [];
  },

  // 按前缀将同源请求转发到不同后端，未配置目标地址的规则不会生效。
  rewrites() {
    const targets = {
      '/api': process.env['API_PROXY_TARGET'],
      // 使用独立前缀，避免与工作台页面 /Workbase 冲突。
      '/workbase-api': process.env['WORKBASE_PROXY_TARGET'],
    };
    return Object.entries(targets)
      .filter(([, target]) => target)
      .map(([prefix, target]) => ({
        // 转发时去掉代理前缀，保留后端目录和请求子路径。
        source: `${prefix}/:path*`,
        destination: `${target?.replace(/\/+$/, '')}/:path*`,
        // 接口从站点根路径访问，不加 /Workbase。
        basePath: false as const,
      }));
  },

  // 按请求路径设置响应头。
  headers() {
    return [
      {
        // Next.js 自动添加 basePath，规则只覆盖工作台及其子路径。
        source: '/:path*',
        headers: [
          // 要求浏览器按声明的 MIME 类型处理脚本和样式，禁止猜测类型。
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          // 同源请求可携带完整来源，跨源仅发送源地址，HTTPS 降级到 HTTP 时不发送来源。
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        ],
      },
    ];
  },
};

// 接入 next-intl，由请求配置提供当前语言、翻译消息和时区。
export default createNextIntlPlugin('./src/i18n/request.ts')(nextConfig);
