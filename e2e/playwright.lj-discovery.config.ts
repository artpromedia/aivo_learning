import { defineConfig } from "@playwright/test";

/**
 * LJ wave (docs/redteam-learner-journeys-2026-11-28) acceptance journeys that run
 * on the FD-2 discovery stack: the production web build against the real
 * baseline services and a scratch Postgres 16 (e2e/discovery-ui/launcher.ts).
 *
 * These journeys target UI and service behaviour other lanes are still
 * building, so:
 *   - no CI job runs this config. CI only typechecks the specs
 *     (`npm run typecheck`, tests/**) and `--list` proves they load;
 *   - every test skips unless AIVO_LJ_ACCEPTANCE=1.
 *
 * Run (from the repo root), once the owning lanes have landed:
 *   AIVO_LJ_ACCEPTANCE=1 DISCOVERY_UI_PLAYWRIGHT_CONFIG=playwright.lj-discovery.config.ts \
 *   DISCOVERY_UI_MIN_PASSED=1 pnpm e2e:discovery-ui
 */
export default defineConfig({
  testDir: "./tests/learner-journeys",
  testMatch: /\.discovery\.spec\.ts$/,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: 1,
  reporter: "list",
  timeout: 300_000,
  expect: { timeout: 20_000 },
  use: {
    baseURL: process.env.DISCOVERY_UI_WEB_URL,
    browserName: "chromium",
    headless: true,
    actionTimeout: 20_000,
    trace: "retain-on-failure",
  },
});
