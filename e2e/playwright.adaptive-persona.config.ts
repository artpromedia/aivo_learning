import { defineConfig } from "@playwright/test";

/**
 * WS8 — Standalone Playwright config for the Adaptive Persona release gate.
 * Targets staging (`E2E_BASE_URL`), with whatever flag values that deployment
 * runs; does not boot a synthetic dev webServer unless explicitly configured.
 *
 * One public page differs by environment: `/focus` follows the fleet Focus
 * flag, which the staging overlay turns on and the production values keep
 * off. S16 is told which to expect through `E2E_FOCUS_PUBLIC_STATE`
 * (utils/focus-public-state.ts) and fails when it is not set.
 */
export default defineConfig({
  testDir: "./tests",
  testMatch: /adaptive-persona(?:\.service)?\.spec\.ts/,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 90_000,
  expect: { timeout: 15_000 },
  reporter: [
    ["list"],
    ["json", { outputFile: "test-results/adaptive-persona-results.json" }],
  ],
  use: {
    baseURL: process.env.E2E_BASE_URL ?? "http://127.0.0.1:3000",
    trace: "on",
    video: "on",
  },
});
