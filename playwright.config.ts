import { defineConfig } from '@playwright/test';

const PORT = 3100;

export default defineConfig({
  testDir: 'e2e',
  timeout: 90_000,
  workers: 1,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    // Uses the locally installed Chrome; set PW_CHANNEL= to use Playwright's bundled Chromium instead.
    channel: process.env.PW_CHANNEL ?? 'chrome',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'npm start',
    url: `http://localhost:${PORT}/api/health`,
    env: { PORT: String(PORT), UPLOAD_DIR: 'test-results/uploads' },
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
