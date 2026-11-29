import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: ".",
  testMatch: "shop-*.spec.ts",
  timeout: 90_000,
  use: {
    ...devices["Desktop Chrome"],
    baseURL: process.env.E2E_SHOP_BASE_URL ?? "http://localhost:3300",
    launchOptions: process.env.E2E_CHROMIUM_PATH
      ? { executablePath: process.env.E2E_CHROMIUM_PATH }
      : {},
  },
});
