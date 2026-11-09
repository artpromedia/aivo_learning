import { defineConfig } from "@playwright/test";

/**
 * Real-service baseline-readiness config (Phase 13, ADR 0014).
 *
 * Runs ONLY tests/baseline-readiness.e2e.spec.ts, which stands up the REAL
 * assessment-svc + family-svc + data-governance-svc Fastify apps (via their
 * own buildApp factories, in a child tsx process — see
 * utils/baseline-stack/launcher.ts) against a REAL local Postgres 16, then
 * drives them over real HTTP. Deliberately NO webServer block: apps/web is
 * not under test here and booting it would only slow the gate down.
 *
 * Prerequisites: local Postgres 16 (postgres/postgres superuser) and a
 * repo-root `pnpm install` (the launcher runs under
 * packages/db/node_modules/.bin/tsx). The launcher auto-creates + migrates
 * the database and imports the frozen assessment bank
 * (`pnpm assessment:bank:import` equivalent). Override the database with
 * E2E_BASELINE_DATABASE_URL.
 *
 * Run:  npm run test:baseline-readiness   (from e2e/)
 */
process.env.E2E_BASELINE_STACK ??= "1";

export default defineConfig({
  testDir: "./tests",
  testMatch: /baseline-readiness\.e2e\.spec\.ts/,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: 1,
  reporter: "list",
  // First run migrates ~190 Drizzle migrations before the stack is up.
  timeout: 240_000,
  expect: { timeout: 15_000 },
  globalTimeout: 1_800_000,
  // No baseURL: the spec talks to per-service ports the launcher chose.
  projects: [{ name: "baseline-readiness" }],
});
