import fs from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { defineConfig, devices } from "@playwright/test";

process.env.COOKIE_SECRET = process.env.COOKIE_SECRET || randomBytes(32).toString("hex");

const PORT = Number(process.env.E2E_CASE_STUDY_PORT ?? 3215);
const baseURL = process.env.CASE_STUDY_WEB_URL ?? `http://127.0.0.1:${PORT}`;
const repoRoot = path.join(__dirname, "..");

const defaultSystemChromium = fs.existsSync("/usr/bin/chromium")
  ? "/usr/bin/chromium"
  : undefined;
const chromiumExecutable = process.env.E2E_CHROMIUM_PATH ?? defaultSystemChromium;

export default defineConfig({
  testDir: "./tests/investor-case-study",
  testMatch: "**/*.spec.ts",
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  timeout: 90_000,
  expect: { timeout: 20_000 },
  use: {
    baseURL,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    ...devices["Desktop Chrome"],
    ...(chromiumExecutable
      ? {
          launchOptions: {
            executablePath: chromiumExecutable,
            args: ["--no-sandbox", "--disable-dev-shm-usage"],
          },
        }
      : {}),
  },
  projects: [{ name: "investor-case-study-chromium" }],
  ...(process.env.CASE_STUDY_WEB_URL
    ? {}
    : {
        webServer: {
          command: `pnpm --filter @aivo/web exec next dev --hostname 127.0.0.1 --port ${PORT}`,
          cwd: repoRoot,
          url: `${baseURL}/case-study`,
          reuseExistingServer: !process.env.CI,
          timeout: 180_000,
          env: {
            ...process.env,
            TZ: "UTC",
          },
        },
      }),
});
