import { defineConfig, devices } from "@playwright/test";

/**
 * Help-center E2E. Boots the app on :3100 and drives the real public surface.
 * Run from the repo e2e harness (which provides @playwright/test) or after
 * `pnpm --filter @aivo/help-center build && ... start`:
 *   npx playwright test --config apps/help-center/e2e/playwright.config.ts
 */
export default defineConfig({
  testDir: ".",
  timeout: 30_000,
  expect: { timeout: 5_000 },
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: process.env.HELP_BASE_URL ?? "http://localhost:3100",
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        // Use a pre-installed Chromium when provided (sandbox/offline); otherwise
        // Playwright uses the browser it downloaded via `playwright install`.
        launchOptions: process.env.PW_CHROMIUM_EXECUTABLE
          ? { executablePath: process.env.PW_CHROMIUM_EXECUTABLE }
          : {},
      },
    },
  ],
  webServer: process.env.HELP_BASE_URL
    ? undefined
    : {
        command: "pnpm --filter @aivo/help-center dev",
        url: "http://localhost:3100/api/health",
        timeout: 120_000,
        reuseExistingServer: !process.env.CI,
      },
});
