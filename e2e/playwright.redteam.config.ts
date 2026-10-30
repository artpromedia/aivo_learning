import { defineConfig } from "@playwright/test";

/**
 * D06 red-team real-service contract + journey probes (tests/redteam/). No webServer: every
 * target URL comes from E2E_RT_* env (see docs/backend-redteam-2026-10-29/D06.md). Each test
 * gates on its own prerequisites and reports `blocked` skips; E2E_RT_REQUIRE=1 makes them fail.
 */
const chromiumExecutable = process.env.E2E_CHROMIUM_PATH;

export default defineConfig({
  testDir: "./tests",
  testMatch: /tests[\\/]redteam[\\/].*\.spec\.ts/,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 90_000,
  reporter: [["list"], ["json", { outputFile: process.env.JOURNEY_RESULTS_FILE || "redteam-d06-results.json" }]],
  outputDir: process.env.PLAYWRIGHT_OUTPUT_DIR || "test-results-redteam",
  use: {
    trace: "retain-on-failure",
    ...(chromiumExecutable ? { launchOptions: { executablePath: chromiumExecutable } } : {}),
  },
  projects: [{ name: "redteam-d06" }],
});
