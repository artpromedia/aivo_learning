import { defineConfig } from "@playwright/test";

/**
 * LMS PASSBACK config (IX04).
 *
 * Runs ONLY tests/lms-passback.e2e.spec.ts: "district connects once, any
 * teacher assigns, work lands in the gradebook" against the REAL
 * identity-svc, tenant-svc and integration-svc (utils/lms-stack/launcher.ts)
 * on one scratch Postgres 16 database, with the stub LMS (LTI 1.3 platform +
 * Google Classroom API) as a sidecar behind the network seam. API-only — no
 * browser is launched.
 *
 * Prerequisites: local Postgres 16 (e2e/lms-passback/scripts/run.sh
 * provisions a scratch cluster) and the repo-root `pnpm install`.
 *
 * Run:  pnpm e2e:lms-passback   (from the repo root)
 */
process.env.E2E_LMS_PASSBACK_STACK ??= "1";

export default defineConfig({
  testDir: "./tests",
  testMatch: /lms-passback\.e2e\.spec\.ts/,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: 1,
  reporter: "list",
  // First run migrates the full Drizzle chain.
  timeout: 180_000,
  expect: { timeout: 15_000 },
  globalTimeout: 1_200_000,
  projects: [{ name: "lms-passback" }],
});
