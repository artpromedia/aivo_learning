import { defineConfig } from "@playwright/test";

/**
 * CC-1 / E2E-02 Homework Helper journeys, run by the lead against the staging
 * candidate (never production). Each spec reads its own synthetic fixtures
 * from the environment and fails with the missing variable's name.
 *
 *   npx playwright test --config homework-helper/playwright.config.ts
 */
export default defineConfig({
  testDir: ".",
  testMatch: /.*\.spec\.ts$/,
  workers: 1,
  retries: 0,
  timeout: 180_000,
  expect: { timeout: 20_000 },
  reporter: process.env.CI
    ? [["list"], ["json", { outputFile: process.env.JOURNEY_RESULTS_FILE || "homework-helper-results.json" }]]
    : "list",
  use: {
    baseURL: process.env.E2E_BASE_URL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
});
