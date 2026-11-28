/**
 * playwright.config.ts - settings for the browser tests in e2e/ (npm run e2e).
 *
 * Playwright opens a real browser, clicks through the app like a person would, and checks what it sees.
 * We use Microsoft Edge (already installed on Windows) in a phone-sized window, so no extra browser
 * download is needed. The test starts its own dev server on port 5199.
 */
import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  use: {
    baseURL: "http://localhost:5199",
    channel: "msedge",
    viewport: { width: 400, height: 860 },
    deviceScaleFactor: 2,
    hasTouch: true,
    locale: "en-GB",
    timezoneId: "Europe/Berlin",
  },
  webServer: {
    command: "npx vite --port 5199 --strictPort",
    url: "http://localhost:5199",
    reuseExistingServer: true,
    timeout: 60_000,
  },
});
