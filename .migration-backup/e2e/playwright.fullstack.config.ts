import { defineConfig } from "@playwright/test";

/**
 * Full-stack release-certification config (Prompt 6).
 *
 * NO webServer here: e2e/fullstack/run.sh owns the topology (real
 * Postgres + release migrations + identity/admin/billing/comms as real
 * processes + the PRODUCTION apps/web build) and only then runs this
 * config. Specs read e2e/.fullstack/runtime.json and HARD-FAIL when it is
 * missing — a certification journey is never allowed to self-skip.
 *
 * The JSON reporter output feeds scripts/ci/assert-journeys-ran.mjs (the
 * same anti-silent-skip gate the staging certification lane uses).
 */
const chromiumExecutable = process.env.E2E_CHROMIUM_PATH;

export default defineConfig({
  testDir: "./tests/fullstack",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 120_000,
  expect: { timeout: 15_000 },
  reporter: [
    ["list"],
    ["json", { outputFile: "fullstack-journey-results.json" }],
  ],
  use: {
    trace: "retain-on-failure",
    ...(chromiumExecutable ? { launchOptions: { executablePath: chromiumExecutable } } : {}),
  },
  projects: [{ name: "fullstack-chromium" }],
});
