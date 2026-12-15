import { defineConfig } from '@playwright/test';

const baseURL = 'http://127.0.0.1:3210';

export default defineConfig({
  testDir: './tests/e2e',
  forbidOnly: true,
  retries: process.env['CI'] ? 1 : 0,
  use: {
    baseURL,
    trace: 'retain-on-failure',
    channel: process.env['PLAYWRIGHT_CHANNEL'] || 'chrome',
  },
  webServer: {
    command: 'pnpm dev --hostname 127.0.0.1 --port 3210',
    port: 3210,
    timeout: 120000,
    env: { APP_LOCALE: process.env['APP_LOCALE'] ?? 'zh-CN', NEXT_TELEMETRY_DISABLED: '1' },
  },
});
