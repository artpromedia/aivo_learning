import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "./tests",
  testMatch: "learning-studio-matrix.spec.ts",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 180_000,
  expect: { timeout: 12_000 },
  reporter: [["list"], ["json", { outputFile: "test-results/ls5-matrix.json" }]],
  use: { baseURL: process.env.E2E_BASE_URL, trace: "off", video: "off", screenshot: "off" },
});
