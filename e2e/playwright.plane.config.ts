import { defineConfig, devices } from "@playwright/test";
import path from "node:path";

/**
 * Platform-admin (control plane) browser harness — the plane half of the
 * admin visual/journey matrix (docs 11 + 16), separate from the main config
 * because it boots a DIFFERENT app on a different port.
 *
 * TWO servers, two projects (command-center spec, Phase 8):
 *
 *   `plane`          :3200, NEXT_PUBLIC_PLATFORM_FIXTURES=true — deterministic
 *                    fixture data so the role dashboards render fully. Fixture
 *                    substitution exists ONLY in this dev harness; the
 *                    production build refuses fixtures regardless of env
 *                    (enforced by check-platform-admin-no-fixtures.mjs).
 *   `plane-degraded` :3201, fixtures OFF and no backends — every source read
 *                    fails, which is precisely the state the truthfulness
 *                    suite pins: Unavailable everywhere, never a zero.
 *
 * Sessions are minted platform cookies (utils/plane-session.ts), same
 * doctrine as the customer harness. IMPORTANT: webServer.env spreads
 * process.env so the cookie-signing key stays shared with the test runner.
 *
 * Run: npx playwright test -c playwright.plane.config.ts
 */
const PORT = Number(process.env.E2E_PLANE_PORT ?? 3200);
const DEGRADED_PORT = Number(process.env.E2E_PLANE_DEGRADED_PORT ?? 3201);
const baseURL = `http://127.0.0.1:${PORT}`;
const degradedURL = `http://127.0.0.1:${DEGRADED_PORT}`;
const repoRoot = path.join(__dirname, "..");

const chromiumExecutable = process.env.E2E_CHROMIUM_PATH;
const browserLaunch = chromiumExecutable
  ? { launchOptions: { executablePath: chromiumExecutable } }
  : {};

export default defineConfig({
  testDir: "./tests/plane",
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  timeout: 60_000,
  expect: { timeout: 15_000 },
  use: {
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    ...devices["Desktop Chrome"],
    ...browserLaunch,
  },
  projects: [
    {
      name: "plane",
      testIgnore: /plane-overview-degraded/,
      use: { baseURL },
    },
    {
      name: "plane-degraded",
      testMatch: /plane-overview-degraded/,
      use: { baseURL: degradedURL },
    },
  ],
  webServer: [
    {
      command: `pnpm --filter @aivo/platform-admin dev`,
      cwd: repoRoot,
      port: PORT,
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
      env: {
        ...process.env,
        NEXT_PUBLIC_PLATFORM_FIXTURES: "true",
        TZ: "UTC",
      },
    },
    {
      command: `pnpm --filter @aivo/platform-admin exec next dev --port ${DEGRADED_PORT}`,
      cwd: repoRoot,
      port: DEGRADED_PORT,
      reuseExistingServer: !process.env.CI,
      timeout: 180_000,
      env: {
        ...process.env,
        NEXT_PUBLIC_PLATFORM_FIXTURES: "false",
        TZ: "UTC",
        // Own build dir — two `next dev` processes must never share .next.
        NEXT_DIST_DIR: ".next-degraded",
        // The degraded server must be on the host allowlist for its port.
        PLATFORM_ADMIN_ALLOWED_HOSTS: `admin.aivolearning.com,localhost:${DEGRADED_PORT},127.0.0.1:${DEGRADED_PORT}`,
      },
    },
  ],
});
