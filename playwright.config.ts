import { defineConfig } from '@playwright/test';

const chromium = process.env.CHROMIUM_PATH;
export default defineConfig({
  testDir: 'tests/browser',
  workers: 1,
  use: {
    viewport: { width: 1440, height: 900 },
    locale: 'ru-RU',
    ...(chromium ? { launchOptions: { executablePath: chromium } } : {}),
  },
});
