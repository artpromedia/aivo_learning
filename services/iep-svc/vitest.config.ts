/// <reference types="vitest" />
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/*.test.ts"],
    environment: "node",
    // Migrates AIVO_TEST_DATABASE_URL exactly once, before any test file's
    // own beforeAll runs — see the file's own doc comment for why (test
    // files run concurrently by default and share one scratch database).
    globalSetup: ["./src/routes/__tests__/global-setup.ts"],
  },
});
