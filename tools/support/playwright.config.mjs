import { defineConfig } from '@playwright/test'
const webPort = process.env.SUPPORT_TEST_WEB_PORT || '5174'
export default defineConfig({
  testDir: '.', testMatch: 'browser.spec.mjs', timeout: 180000, workers: 1,
  use: { baseURL: `http://127.0.0.1:${webPort}`, browserName: 'chromium', channel: 'chrome', headless: true },
  webServer: [
    { command: 'py -3.14 browser-server.py', url: 'http://127.0.0.1:8013/docs', reuseExistingServer: false, timeout: 30000 },
    { command: `npm --prefix ../../frontend run dev -- --host 127.0.0.1 --port ${webPort} --strictPort`, url: `http://127.0.0.1:${webPort}/support-local.html`, reuseExistingServer: false, timeout: 30000 },
  ],
})
