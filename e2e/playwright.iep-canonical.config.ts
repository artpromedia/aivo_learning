import { defineConfig } from "@playwright/test";

/**
 * Real-infrastructure canonical IEP legal-record lifecycle config.
 *
 * Runs ONLY tests/iep-canonical.e2e.spec.ts, which drives the REAL iep-svc
 * (spawned as its own `node dist/index.js` OS process — see
 * iep-canonical/launcher.ts) against a REAL, scratch-provisioned PostgreSQL
 * 16 database over real HTTP. There is no webServer block here — apps/web is
 * not under test, and Postgres/iep-svc lifecycle is owned by
 * iep-canonical/scripts/run.sh (which sets DATABASE_URL before invoking this
 * config) rather than by Playwright's own webServer machinery, since this
 * lane also needs a real OS-level Postgres cluster brought up first.
 *
 * Run:  pnpm e2e:iep-canonical   (from the repo root — see
 * iep-canonical/scripts/run.sh, which this config assumes already ran).
 */
export default defineConfig({
  testDir: "./tests",
  testMatch: /iep-canonical\.e2e\.spec\.ts/,
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: 1,
  reporter: "list",
  // One continuous lifecycle flow across ~30 named scenarios against real
  // infra — generous but bounded (suite target: < 10 min total).
  timeout: 120_000,
  expect: { timeout: 15_000 },
  globalTimeout: 9 * 60_000,
  // No baseURL: the spec talks to the sidecar-reported iep-svc port.
  projects: [{ name: "iep-canonical" }],
});
