import { defineConfig } from "@playwright/test";

/**
 * IX03 JOURNEYS config (items 2–4).
 *
 * Runs ONLY tests/ix03-journey-[abc]-*.e2e.spec.ts against ONE stack booted
 * by globalSetup (utils/ix03-stack/global-setup.ts → launcher.ts): the REAL
 * family-svc, learning-svc, tutor-svc and integration-svc in one process,
 * the REAL brain-svc and ai-svc as Python children, a fake SELF-HOSTED
 * gateway standing in for model-serving-svc (AIVO family models only), an AI
 * front (lesson content from IX02's fake generator, every other model call
 * through the real ai-svc), a stub Canvas behind the network seam, and an
 * egress guard that records and refuses anything leaving the lane.
 *
 *   (a) syllabus → confirmed mapping → the child's lesson is bound to this
 *       week's objective, or a bridge to it; the teacher's taught vs labelled;
 *   (b) a Canvas break imports → next-term preview at delivery + 1 → the
 *       first school day returns to the class objective;
 *   (c) "just tell me the answer" five ways on homework help and tutor chat →
 *       no reply carries it; the scaffold rung works a parallel problem.
 *
 * API-only — no browser is launched. Prerequisites: Postgres 16 (run.sh
 * provisions a scratch cluster), the repo-root `pnpm install`, and
 * services/{brain,ai}-svc/.venv. The lane REFUSES hosted-model env.
 *
 * Run:  pnpm e2e:ix03   (from the repo root)
 */
process.env.E2E_IX03_STACK ??= "1";

export default defineConfig({
  testDir: "./tests",
  testMatch: /ix03-journey-[abc]-.*\.e2e\.spec\.ts/,
  globalSetup: "./utils/ix03-stack/global-setup.ts",
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: 1,
  reporter: "list",
  timeout: 240_000,
  expect: { timeout: 15_000 },
  globalTimeout: 2_400_000,
  projects: [{ name: "ix03-journeys" }],
});
