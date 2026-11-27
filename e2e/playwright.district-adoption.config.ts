import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  testMatch: /district-learner-adoption\.spec\.ts$/,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 60_000,
  reporter: [["list"], ["json", { outputFile: "test-results/district-adoption-results.json" }]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "https://staging.aivolearning.com",
    extraHTTPHeaders: { "content-type": "application/json" },
  },
});
