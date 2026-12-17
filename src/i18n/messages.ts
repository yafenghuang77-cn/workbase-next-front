// 中文原文作为消息键，英文译文沿用相同的 ICU 插值参数。
const enUS = {
  请求提示: {
    '登录已过期，请重新登录': 'Your session expired. Sign in again.',
    无权执行此操作: 'You do not have permission to do this.',
    '请求失败，请重试': 'Request failed. Try again.',
    '请求超时，请重试': 'Request timed out. Try again.',
    '网络连接失败，请检查网络': 'Check your network connection and try again.',
  },
  首页: {
    首页: 'Home',
    访客: 'Guest',
    '欢迎来到 Workbase': 'Welcome to Workbase',
    '你好，{name}': 'Hello, {name}',
    '正在获取用户信息…': 'Loading profile…',
    退出登录: 'Sign out',
    '退出失败，请重试': 'Sign-out failed. Try again.',
    用户信息加载失败: 'Profile unavailable',
    重新加载: 'Retry',
    应用中心: 'Applications',
    进入应用: 'Open app',
    前端发布平台: 'Frontend deployments',
    '构建前端项目，发布到目标环境，追踪每次发布记录。':
      'Build projects, deploy to an environment and review release history.',
    问卷设计编排: 'Survey designer',
    '设计题目，编排问卷逻辑，预览答题流程。':
      'Create questions, set branching logic and preview the survey.',
    'AI 对话': 'AI chat',
    '与 AI 讨论想法、梳理资料，生成内容初稿。':
      'Explore ideas, organize research and draft content with AI.',
  },
};

function chineseText<T extends Record<string, string>>(translations: T) {
  return Object.fromEntries(Object.keys(translations).map((text) => [text, text])) as {
    [K in keyof T]: string;
  };
}

export const messages = {
  'zh-CN': {
    请求提示: chineseText(enUS.请求提示),
    首页: chineseText(enUS.首页),
  },
  'en-US': enUS,
};

declare module 'next-intl' {
  interface AppConfig {
    Messages: typeof enUS;
  }
}

export function getAppLocale() {
  const locale = process.env['APP_LOCALE'] || 'zh-CN';
  if (locale !== 'zh-CN' && locale !== 'en-US') throw new Error('APP_LOCALE 仅支持 zh-CN 和 en-US');
  return locale;
}
