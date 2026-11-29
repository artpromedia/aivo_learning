import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./learner-journeys",
  testMatch: "generated-lesson.spec.ts",
  timeout: 180_000,
  use: {
    baseURL: process.env.E2E_BASE_URL,
    launchOptions: process.env.E2E_CHROMIUM_PATH
      ? { executablePath: process.env.E2E_CHROMIUM_PATH }
      : {},
  },
});
