import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: [
      'packages/**/test/**/*.test.ts',
      'apps/join/test/**/*.test.js',
      'apps/mobile/test/**/*.test.ts',
    ],
    coverage: { provider: 'v8' },
  },
});
