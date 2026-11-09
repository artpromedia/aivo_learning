import { defineConfig } from "@playwright/test";

/**
 * Family adaptive-learning GOLDEN JOURNEY config (WS12).
 *
 * Runs ONLY tests/family-golden-journey.e2e.spec.ts, which extends the
 * baseline-readiness real-service stack with learning-svc and
 * recommendation-svc (utils/baseline-stack/launcher.ts, goldenJourney mode)
 * against a REAL local Postgres 16 and the human-review-approved v2
 * assessment bank, then drives the full family journey over real HTTP:
 * second-parent seat → official record → deterministic baseline → guardian
 * acknowledgement → revision-pinned brain approval → adapted ELA lesson →
 * recommendation loop → new revision pinned by the next lesson. No mocked
 * success envelopes anywhere.
 *
 * Prerequisites: local Postgres 16 (postgres superuser), repo-root
 * `pnpm install`, and services/brain-svc/.venv (see launcher). Override the
 * database with E2E_BASELINE_DATABASE_URL.
 *
 * Run:  npm run test:golden-journey   (from e2e/)
 */
process.env.E2E_GOLDEN_STACK ??= "1";

export default defineConfig({
  testDir: "./tests",
  testMatch: /family-golden-journey\.e2e\.spec\.ts/,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: 1,
  reporter: "list",
  // First run migrates the full Drizzle chain + imports the v2 bank.
  timeout: 300_000,
  expect: { timeout: 15_000 },
  globalTimeout: 1_800_000,
  projects: [{ name: "family-golden-journey" }],
});
