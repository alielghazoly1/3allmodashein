import { defineConfig } from 'vitest/config';

/** Unit tests of the dashboard's own logic (pure functions: prices, texts, the sorting desk…) — no browser needed. */
export default defineConfig({
  test: {
    include: ['src/**/*.test.js'],
    environment: 'node',
  },
});
