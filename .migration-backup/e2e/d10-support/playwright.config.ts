import { defineConfig } from "@playwright/test";
import path from "node:path";

// Deliberately isolated from e2e/tests and unrelated API CI discovery.
// Invoke explicitly: cd e2e && npx playwright test -c d10-support/playwright.config.ts
const root = path.resolve(__dirname, "../..");
const port = process.env.D10_WEB_PORT ?? "3310";
const fixturePort = process.env.D10_FIXTURE_PORT ?? "4311";
const baseURL = `http://127.0.0.1:${port}`;
const fixtureURL = `http://127.0.0.1:${fixturePort}`;
export default defineConfig({
  testDir: __dirname,
  outputDir: "./output/results",
  testMatch: /recovery\.spec\.ts/,
  fullyParallel: false, workers: 1, retries: 0,
  timeout: 90_000, expect: { timeout: 15_000 },
  reporter: [["list"], ["json", { outputFile: path.join(__dirname, "output/results.json") }]],
  use: { baseURL, trace: "retain-on-failure", screenshot: "only-on-failure", reducedMotion: "reduce" },
  projects: [
    { name: "phone390", testMatch: /(?:recovery|deadline)\.spec\.ts/, use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
    { name: "phone360", use: { viewport: { width: 360, height: 800 }, isMobile: true, hasTouch: true } },
    { name: "tablet834", use: { viewport: { width: 834, height: 1112 }, hasTouch: true } },
    { name: "desktop1440", use: { viewport: { width: 1440, height: 1000 } } },
  ],
  webServer: [
    {
      command: "node d10-support/fixture.mjs", cwd: path.join(root, "e2e"),
      url: `${fixtureURL}/__control`, reuseExistingServer: true,
      env: { D10_FIXTURE_PORT: fixturePort },
    },
    {
      command: `pnpm exec next dev --hostname 127.0.0.1 --port ${port}`,
      cwd: path.join(root, "apps/web"), url: `${baseURL}/signin`,
      reuseExistingServer: true, timeout: 180_000,
      env: {
        AIVO_FEATURE_LEARNER_VOICE: "true", FAMILY_SVC_URL: fixtureURL,
        AUTH_PROVIDER: "legacy", NEXT_PUBLIC_AUTH_PROVIDER: "legacy",
        NEXT_PUBLIC_ALLOW_FIXTURE_FALLBACK: "false",
        PGLITE_DATA_DIR: "/tmp/aivo-d10-browser-db", NODE_OPTIONS: "--max-old-space-size=6144",
      },
    },
  ],
});
