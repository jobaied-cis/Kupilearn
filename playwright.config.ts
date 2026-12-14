import { defineConfig, devices } from "@playwright/test";

/** End-to-end tests (browser-based testing & interface validation). `npm run test:e2e` starts the app automatically. */
export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  use: { baseURL: process.env.E2E_BASE_URL ?? "http://localhost:3000", trace: "retain-on-failure" },
  projects: [
    { name: "desktop-chromium", use: { ...devices["Desktop Chrome"] } },
    { name: "mobile", use: { ...devices["Pixel 7"] } },
  ],
  webServer: process.env.E2E_BASE_URL ? undefined : { command: "npm run dev", url: "http://localhost:3000/docs", timeout: 180_000, reuseExistingServer: true },
});
