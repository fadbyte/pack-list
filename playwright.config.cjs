// E2E at 390x844 @2x on both engines. BASE_URL=https://fadbyte.github.io/pack-list/ runs against the live site.
const { defineConfig, devices } = require('@playwright/test');
const BASE = process.env.BASE_URL || 'http://localhost:4173/pack-list/';
const mobile = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme: 'light', serviceWorkers: 'allow' };
module.exports = defineConfig({
  testDir: './tests/e2e',
  timeout: 60000,
  retries: process.env.CI ? 1 : 0,
  workers: 2,
  reporter: [['list'], ['json', { outputFile: process.env.PW_JSON || 'test-results/results.json' }]],
  use: { baseURL: BASE, trace: 'retain-on-failure' },
  projects: [
    { name: 'chromium-android', use: { ...devices['Pixel 7'], browserName: 'chromium', ...mobile,
      userAgent: 'Mozilla/5.0 (Linux; Android 14; CPH2581) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36' } },
    { name: 'webkit-iphone', use: { ...devices['iPhone 14'], browserName: 'webkit', ...mobile } },
  ],
  webServer: process.env.BASE_URL ? undefined : { command: 'node scripts/serve.cjs', url: 'http://localhost:4173/pack-list/', reuseExistingServer: true },
});
