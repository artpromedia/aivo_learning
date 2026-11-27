import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: ".",
  testMatch: "evaluator-outage.spec.ts",
  workers: 1,
  retries: 0,
  timeout: 120_000,
  expect: { timeout: 15_000 },
  use: {
    baseURL: process.env.E2E_BASE_URL,
    storageState: process.env.E2E_HOMEWORK_LEARNER_STORAGE_STATE,
  },
});
