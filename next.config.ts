import './src/config/env';

import type { NextConfig } from 'next';
import createNextIntlPlugin from 'next-intl/plugin';

const nextConfig: NextConfig = {
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: true,
  partialPrefetching: true,
  reactCompiler: true,
  turbopack: {
    rules: {
      // 让 Turbopack 按输出扩展名识别 CSS Modules，避免直接指定 css-module 时的编译错误。
      '*.module.less': { loaders: ['less-loader'], as: '*.module.css' },
      '*.less': {
        condition: { not: { path: '*.module.less' } },
        loaders: ['less-loader'],
        as: '*.css',
      },
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
};

export default createNextIntlPlugin('./src/i18n/request.ts')(nextConfig);
