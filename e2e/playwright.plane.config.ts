import { defineConfig, devices } from "@playwright/test";
import path from "node:path";

/**
 * Platform-admin (control plane) browser harness — the plane half of the
 * admin visual/journey matrix (docs 11 + 16), separate from the main config
 * because it boots a DIFFERENT app on a different port.
 *
 * Boots apps/platform-admin's `next dev` on :3200 (both localhost:3200 and
 * 127.0.0.1:3200 sit on the app's default host allowlist; Cloudflare Access
 * enforcement is opt-in via CF_ACCESS_ENFORCE and stays off here — the edge
 * layer is Cloudflare's to test). Sessions are minted platform cookies
 * (utils/plane-session.ts), same doctrine as the customer harness: these
 * journeys assert the plane's chrome, navigation ladder and role gates, not
 * the login form. Backend reads 401/empty without services — the shell, nav,
 * banner and env chip render regardless, which is exactly what ANAV-01
 * measures.
 *
 * Run: npx playwright test -c playwright.plane.config.ts
 */
const PORT = Number(process.env.E2E_PLANE_PORT ?? 3200);
const baseURL = `http://127.0.0.1:${PORT}`;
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
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    ...devices["Desktop Chrome"],
    ...browserLaunch,
  },
  webServer: {
    command: `pnpm --filter @aivo/platform-admin dev`,
    cwd: repoRoot,
    port: PORT,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
