import { defineConfig } from "@playwright/test";

// A disposable synthetic parent has one paid test learner and a sibling. Use
// an isolated staging tenant: this journey submits, then withdraws, a request.
export default defineConfig({
  testDir: ".",
  testMatch: "parent-privacy.spec.ts",
  workers: 1,
  retries: 0,
  timeout: 90_000,
  use: {
    baseURL: process.env.E2E_BASE_URL,
    storageState: process.env.E2E_PARENT_STORAGE_STATE,
    launchOptions: process.env.E2E_CHROMIUM_PATH
      ? { executablePath: process.env.E2E_CHROMIUM_PATH }
      : {},
  },
});
