import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests/discovery-ui",
  testMatch: "**/*.spec.ts",
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: 1,
  reporter: "list",
  timeout: 300_000,
  expect: { timeout: 20_000 },
  globalTimeout: 3_600_000,
  use: {
    baseURL: process.env.DISCOVERY_UI_WEB_URL,
    browserName: "chromium",
    headless: true,
    actionTimeout: 20_000,
  },
});
