import { defineConfig } from "@playwright/test";

/**
 * LJ wave (docs/redteam-learner-journeys-2026-11-28) acceptance journeys that run
 * against a staging deployment with production flag values and the seeded
 * synthetic personas (scripts/ops/seed-staging-personas*.mjs).
 *
 * These journeys target behaviour other lanes are still building, so:
 *   - no CI job runs this config. CI only typechecks the specs
 *     (`npm run typecheck`, tests/**) and `--list` proves they load;
 *   - every test skips unless AIVO_LJ_ACCEPTANCE=1.
 *
 * Run (from e2e/):
 *   AIVO_LJ_ACCEPTANCE=1 E2E_BASE_URL=https://staging.aivolearning.com \
 *   AIVO_LJ_FIXTURES_JSON="$(cat lj-fixtures.json)" \
 *   npx playwright test --config playwright.lj-staging.config.ts
 */
export default defineConfig({
  testDir: "./tests/learner-journeys",
  testMatch: /\.staging\.spec\.ts$/,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  workers: 1,
  retries: 0,
  timeout: 240_000,
  expect: { timeout: 20_000 },
  reporter: [["list"], ["json", { outputFile: "test-results/lj-staging-results.json" }]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://127.0.0.1:3000",
    browserName: "chromium",
    headless: true,
    trace: "retain-on-failure",
    video: "retain-on-failure",
  },
});
