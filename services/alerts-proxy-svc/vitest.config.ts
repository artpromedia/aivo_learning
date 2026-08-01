/// <reference types="vitest" />
import { defineConfig } from "vitest/config";

/**
 * The SLO suites boot a fresh in-memory PGlite (WASM Postgres) per test, which
 * is fast in isolation and slow under contention. Measured on the same commit:
 * the whole package runs in ~14s locally, and took 339.76s in CI, where turbo
 * schedules a dozen other test tasks onto the same 4-core runner. One
 * `beforeEach` crossed its 30s budget there and failed the job with
 * "Hook timed out in 30000ms" — a resource artifact, not a broken assertion.
 *
 * So the hook budget is sized for the loaded case, not the quiet one. These are
 * ceilings that catch a genuine hang, not expected durations; nothing here waits
 * on them when the runner is idle.
 */
export default defineConfig({
  test: {
    environment: "node",
    hookTimeout: 120_000,
    testTimeout: 60_000,
  },
});
