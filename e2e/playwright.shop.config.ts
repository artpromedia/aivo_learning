import { defineConfig, devices } from "@playwright/test";
import path from "node:path";
import { shopBaseURL, shopCookieSecret, shopDatabaseURL, shopPort } from "./utils/shop";

const unavailablePort = Number(process.env.E2E_SHOP_UNAVAILABLE_PORT ?? shopPort + 1);
const unavailableURL = `http://127.0.0.1:${unavailablePort}`;

function shopServer(port: number, databaseURL: string, distDir: string) {
  return {
    command: `pnpm exec next dev --hostname 127.0.0.1 --port ${port}`,
    cwd: path.join(__dirname, "../apps/shop"),
    url: `http://127.0.0.1:${port}`,
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
    env: {
      ...process.env,
      AIVO_DEV_SERVER: "0",
      NEXT_DIST_DIR: distDir,
      SHOP_DATABASE_URL: databaseURL,
      PGSSLMODE: "disable",
      STRIPE_SECRET_KEY: shopCookieSecret,
      NEXT_TELEMETRY_DISABLED: "1",
    },
  };
}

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
  projects: [
    { name: "shop", testIgnore: /order-unavailable\.spec\.ts$/ },
    { name: "shop-unavailable", testMatch: /order-unavailable\.spec\.ts$/, use: { baseURL: unavailableURL } },
  ],
  webServer: [
    shopServer(shopPort, shopDatabaseURL, ".next-shop-e2e"),
    shopServer(unavailablePort, shopDatabaseURL + "_missing", ".next-shop-unavailable"),
  ],
});
