import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['packages/**/test/**/*.test.ts', 'apps/join/test/**/*.test.js'],
    coverage: { provider: 'v8' },
  },
});
