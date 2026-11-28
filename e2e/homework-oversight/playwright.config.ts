import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "../tests/staging/homework-oversight",
  workers: 1,
  retries: 0,
  timeout: 120_000,
  expect: { timeout: 15_000 },
  use: { baseURL: process.env.E2E_BASE_URL },
});
