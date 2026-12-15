import { fileURLToPath } from 'node:url';

import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: {
    include: [
      'src/**/*.{test,spec}.{ts,tsx,js,jsx}',
      'tests/unit/**/*.{test,spec}.{ts,tsx,js,jsx}',
      'tests/*.test.mjs',
    ],
    environment: 'jsdom',
    globals: true,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: ['src/**/*.d.ts', 'src/**/*.{test,spec}.{ts,tsx}', 'src/generated/**'],
      reporter: ['text', 'html', 'lcov'],
    },
  },
});
