import { defineConfig, devices } from "@playwright/test";

/**
 * LJ WS7: scrap pad turn-in acceptance (tests/lj/scratchpad-turnin.spec.ts).
 *
 * Runs against a deployed target (E2E_BASE_URL, staging) with synthetic
 * persona fixtures. It boots no dev server. Every test is skipped unless
 * AIVO_LJ_ACCEPTANCE=1, because the pad UI and the turn-in route are still
 * being built in other lanes; until then CI only typechecks and lists it:
 *   npx playwright test --config=playwright.lj-scratchpad-turnin.config.ts --list
 */
const chromiumExecutable = process.env.E2E_CHROMIUM_PATH;

export default defineConfig({
  testDir: "./tests",
  testMatch: /tests[\\/]lj[\\/]scratchpad-turnin\.spec\.ts$/,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 180_000,
  expect: { timeout: 20_000 },
  reporter: [["list"], ["json", { outputFile: "test-results/lj-scratchpad-turnin-results.json" }]],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://127.0.0.1:3000",
    trace: "retain-on-failure",
    video: "retain-on-failure",
  },
  projects: [
    {
      name: "lj-turnin-chromium",
      use: {
        ...devices["Desktop Chrome"],
        // Touch must be enabled for the palm-rejection step's CDP touch events.
        hasTouch: true,
        ...(chromiumExecutable ? { launchOptions: { executablePath: chromiumExecutable } } : {}),
      },
    },
  ],
});
