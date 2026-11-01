import { randomBytes } from "node:crypto";
import { defineConfig, devices } from "@playwright/test";

process.env.COOKIE_SECRET = randomBytes(32).toString("hex");

export default defineConfig({
  testDir: "./tests",
  testMatch: /public-enquiry-platform-lead\.e2e\.spec\.ts$/,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: 1,
  timeout: 300_000,
  globalTimeout: 900_000,
  expect: { timeout: 20_000 },
  reporter: [
    ["list"],
    ["json", { outputFile: process.env.JOURNEY_RESULTS_FILE || "journey-results.json" }],
  ],
  outputDir: process.env.PLAYWRIGHT_OUTPUT_DIR || "test-results",
  use: {
    ...devices["Desktop Chrome"],
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    ...(process.env.E2E_CHROMIUM_PATH
      ? { launchOptions: { executablePath: process.env.E2E_CHROMIUM_PATH } }
      : {}),
  },
  projects: [{ name: "public-enquiry-chromium" }],
});
