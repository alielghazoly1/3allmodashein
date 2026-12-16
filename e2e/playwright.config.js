import { defineConfig } from '@playwright/test';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const API = 'http://localhost:5055';

/**
 * End-to-end tests in a real browser (your installed Google Chrome).
 * Runs on its own ports with its own database, so it can run while you develop.
 *   npm run test:e2e
 */
export default defineConfig({
  testDir: '.',
  timeout: 180_000, // per scenario; the full order journey (seven people) sets its own
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'report' }]],
  outputDir: 'results',
  use: {
    channel: 'chrome',
    locale: 'ar-EG',
    timezoneId: 'Africa/Cairo',
    // a step that can't happen fails within seconds, not at the end of the whole scenario
    actionTimeout: 20_000,
    navigationTimeout: 30_000,
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
    // voice notes: Chrome's built-in fake microphone (plays a test tone), no permission popup
    launchOptions: { args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'] },
    permissions: ['microphone'],
  },
  webServer: [
    {
      command: 'node e2e/stack.mjs',
      cwd: ROOT,
      url: `${API}/api/health`,
      timeout: 180_000,
      reuseExistingServer: false,
    },
    {
      command: 'npm run build -w apps/client && npm run preview -w apps/client -- --port 6173 --strictPort',
      cwd: ROOT,
      url: 'http://localhost:6173',
      env: { API_PROXY_TARGET: API },
      timeout: 180_000,
      reuseExistingServer: false,
    },
    {
      command: 'npm run build -w apps/admin && npm run preview -w apps/admin -- --port 6174 --strictPort',
      cwd: ROOT,
      url: 'http://localhost:6174',
      env: { API_PROXY_TARGET: API, VITE_CLIENT_URL: 'http://localhost:6173' }, // tracking links point at the customer site
      timeout: 180_000,
      reuseExistingServer: false,
    },
  ],
});
