import { defineConfig } from "@playwright/test";
export default defineConfig({
  testDir: ".",
  testMatch: "*.spec.ts",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  maxFailures: 1,
  timeout: 45000,
  expect: { timeout: 7000 },
  outputDir: "./output/results",
  reporter: [["list"], ["json", { outputFile: "output/results.json" }]],
  use: {
    baseURL: "http://127.0.0.1:4326",
    viewport: { width: 1440, height: 1000 },
    reducedMotion: "reduce",
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
});
