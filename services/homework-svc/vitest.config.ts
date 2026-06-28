/// <reference types="vitest" />
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/**/__tests__/**/*.test.ts"],
    environment: "node",
    coverage: {
      // MEASURED gate. Run locally with:
      //   pnpm --filter @aivo/homework-svc exec vitest run --coverage
      // Measured baseline (2026-06-28, vitest 4.1.9, v8 provider, 55 tests),
      // measured with EXACTLY the include/exclude scope below so CI reproduces it:
      //   Statements 56.79% (305/537)  Branches 49.76% (214/430)
      //   Functions  60.41% (58/96)    Lines    59.83% (283/473)
      // Floors are pinned JUST BELOW the measured numbers: the gate passes today
      // and is a ratchet — raise these as the OCR / routes / session-store paths
      // gain tests. The scope below (src minus __tests__) is exactly what produced
      // the baseline above; keep it in sync so the number stays reproducible.
      provider: "v8",
      include: ["src/**/*.ts"],
      exclude: ["src/**/__tests__/**"],
      thresholds: {
        lines: 58,
        statements: 55,
        functions: 58,
        branches: 48,
      },
    },
  },
});
