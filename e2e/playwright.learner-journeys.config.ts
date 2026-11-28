import { defineConfig, devices } from "@playwright/test";

/**
 * LJ WS6 learner-journey acceptance (STU-01 Today tiles, subject matrix).
 * Every spec here is gated by AIVO_LJ_ACCEPTANCE=1 and targets the synthetic
 * staging deployment (E2E_BASE_URL); no local web server is booted. Without
 * the variable the specs are collected (`--list`) and skipped.
 */
export default defineConfig({
  testDir: "./tests",
  testMatch: /tests[\\/]learner-journeys[\\/].*\.spec\.ts$/,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 180_000,
  expect: { timeout: 15_000 },
  reporter: [["list"], ["json", { outputFile: "test-results/learner-journeys.json" }]],
  use: {
    ...devices["Desktop Chrome"],
    baseURL: process.env.E2E_BASE_URL,
    trace: "retain-on-failure",
    video: "retain-on-failure",
    screenshot: "only-on-failure",
    ...(process.env.E2E_CHROMIUM_PATH ? { launchOptions: { executablePath: process.env.E2E_CHROMIUM_PATH } } : {}),
  },
});
