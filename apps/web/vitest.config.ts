import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: {
    alias: { "@": path.resolve(__dirname, "src") },
  },
  test: {
    environment: "node",
    include: ["src/server/**/*.test.ts", "src/i18n/**/*.test.ts", "src/lib/**/*.test.ts", "src/components/**/*.test.{ts,tsx}", "scripts/**/*.test.ts"],
    // DB-backed suites boot a fresh PGlite + full migration chain + seed in
    // their beforeEach; under CI worker contention that setup alone can pass
    // 20s (run #933's single failure was exactly this hook timing out), so
    // the ceilings are sized for the loaded case, not the local one.
    testTimeout: 60000,
    hookTimeout: 60000,
  },
});
