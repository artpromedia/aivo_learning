import { defineConfig, devices } from "@playwright/test";
import path from "node:path";
import { e2eDbDataDir } from "./utils/db-namespace";

/**
 * Family onboarding-to-Today end-to-end browser journey (workstream D).
 *
 * Covers the full family flow in a real Chromium browser:
 *   parent assessment submit → /onboarding/contributors ("Who should contribute?") →
 *   teacher invite → continue → child Discovery to completion → profile review &
 *   brain approval → child PIN sign-in → Today primary card → Start lands on a
 *   rendered page (status < 400, no 404 card) → signed-in learner 404 "Go home"
 *   returns to /learner.
 *
 * Run locally:
 *   cd e2e && npx playwright test --config=playwright.family-journey.config.ts
 *
 * Or against an already-running server:
 *   cd e2e && E2E_BASE_URL=http://127.0.0.1:3000 npx playwright test --config=playwright.family-journey.config.ts
 */
const PORT = Number(process.env.E2E_PORT ?? 3105);
const EXTERNAL_BASE = process.env.E2E_BASE_URL;
const baseURL = EXTERNAL_BASE ?? `http://127.0.0.1:${PORT}`;
const repoRoot = path.join(__dirname, "..");

const chromiumExecutable = process.env.E2E_CHROMIUM_PATH;
const browserLaunch = chromiumExecutable
  ? { launchOptions: { executablePath: chromiumExecutable } }
  : {};

export default defineConfig({
  testDir: "./tests",
  testMatch: /tests[\\/]learner-journeys[\\/]family-onboarding-to-today\.spec\.ts$/,
  globalSetup: "./global-setup.ts",
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: 1,
  reporter: "list",
  timeout: 240_000,
  expect: { timeout: 20_000 },
  use: {
    ...devices["Desktop Chrome"],
    baseURL,
    extraHTTPHeaders: {},
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    ...browserLaunch,
  },
  webServer: EXTERNAL_BASE
    ? undefined
    : {
        command: process.env.E2E_WEB_CMD ?? "pnpm --filter @aivo/web exec next dev --turbopack",
        cwd: repoRoot,
        url: `${baseURL}/api/health`,
        reuseExistingServer: !process.env.CI,
        timeout: 180_000,
        stdout: "pipe",
        stderr: "pipe",
        env: {
          ...(process.env as Record<string, string>),
          PORT: String(PORT),
          PGLITE_DATA_DIR: e2eDbDataDir(),
          NODE_OPTIONS: "--max-old-space-size=6144",
        },
      },
});
