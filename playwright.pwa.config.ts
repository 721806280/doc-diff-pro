import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/pwa.spec.ts',
  outputDir: 'test-results/pwa',
  reporter: 'list',
  timeout: 45_000,
  use: {
    ...devices['Desktop Chrome'],
    channel: process.env.PLAYWRIGHT_CHANNEL || 'chrome',
    locale: 'zh-CN',
    trace: 'retain-on-failure'
  }
});
