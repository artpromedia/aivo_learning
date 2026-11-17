import { defineConfig } from "@playwright/test";

/**
 * LEARNING LOOP config (IX02).
 *
 * Runs the baseline learning-loop and learner-stage-v1 browser specs: the product promise walked
 * end-to-end against the real services — the golden-journey baseline stack
 * (utils/baseline-stack/launcher.ts) extended with engagement-svc (BX04) and
 * a LOCAL ai-svc double (fake generator, model "aivo-educore") — one shared
 * scratch Postgres 16 stack, ONE family, ten serial named tests from
 * provisioning to the Pixel placement probe. One screenshot per test lands in
 * e2e/learning-loop/output/ (payloads rendered via page.setContent — the
 * journey itself is API-driven).
 *
 * Prerequisites: local Postgres 16 (see e2e/learning-loop/scripts/run.sh,
 * which provisions a scratch cluster), repo-root `pnpm install`, and
 * services/brain-svc/.venv. The spec REFUSES to run with any hosted-model
 * env configured (ANTHROPIC/OPENAI/GEMINI/GOOGLE/GROQ keys).
 *
 * Run:  pnpm e2e:learning-loop   (from the repo root)
 */
process.env.E2E_LEARNING_LOOP_STACK ??= "1";

export default defineConfig({
  testDir: "./tests",
  outputDir: "./test-results/learning-loop",
  testMatch: ["learning-loop.e2e.spec.ts", "learning-loop/learner-stage-v1.e2e.spec.ts"],
  use: { launchOptions: process.env.E2E_CHROMIUM_PATH ? { executablePath: process.env.E2E_CHROMIUM_PATH } : {} },
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: 1,
  reporter: "list",
  // First run migrates the full Drizzle chain + imports the v2 bank.
  timeout: 300_000,
  expect: { timeout: 15_000 },
  globalTimeout: 2_400_000,
  projects: [{ name: "learning-loop" }],
});
