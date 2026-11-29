import { defineConfig, devices } from '@playwright/test';

// E2E na preview/prod: PLAYWRIGHT_BASE_URL=https://… pnpm test:e2e
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 30_000,
  retries: process.env.CI ? 1 : 0,
  use: {
    baseURL: process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:3000',
    trace: 'off',
  },
  projects: [
    { name: 'chromium', use: { ...devices['Desktop Chrome'], launchOptions: { executablePath: process.env.PW_CHROMIUM_PATH } } },
    { name: 'mobile', use: { ...devices['Pixel 7'], launchOptions: { executablePath: process.env.PW_CHROMIUM_PATH } } },
  ],
});
