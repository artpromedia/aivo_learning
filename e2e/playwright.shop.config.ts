import { defineConfig, devices } from "@playwright/test";
import path from "node:path";
import { shopBaseURL, shopCookieSecret, shopDatabaseURL, shopPort } from "./utils/shop";

export default defineConfig({
  testDir: "./tests/shop",
  globalSetup: "./utils/shop-global-setup.ts",
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 15_000 },
  reporter: "list",
  outputDir: "test-results/shop",
  use: {
    ...devices["Desktop Chrome"],
    baseURL: shopBaseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    ...(process.env.E2E_CHROMIUM_PATH
      ? { launchOptions: { executablePath: process.env.E2E_CHROMIUM_PATH } }
      : {}),
  },
  webServer: {
    command: `pnpm exec next dev --hostname 127.0.0.1 --port ${shopPort}`,
    cwd: path.join(__dirname, "../apps/shop"),
    url: shopBaseURL,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    env: {
      ...process.env,
      AIVO_DEV_SERVER: "0",
      SHOP_DATABASE_URL: shopDatabaseURL,
      PGSSLMODE: "disable",
      STRIPE_SECRET_KEY: shopCookieSecret,
      NEXT_TELEMETRY_DISABLED: "1",
    },
  },
});
