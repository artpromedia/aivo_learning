/// <reference types="vitest" />
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/__tests__/**/*.test.ts"],
    environment: "node",
    coverage: {
      // MEASURED gate. Run locally with:
      //   pnpm --filter @aivo/events exec vitest run --coverage
      // The @aivo/events surface is almost entirely type-only declarations and
      // const literal arrays, which TypeScript erases — so the v8 instrument only
      // counts the few runtime helpers (idempotencyKeyFor, isLearningEventType,
      // event-builder factories). Measured baseline (2026-06-28, vitest 4.1.9):
      //   Statements 100% (8/8)  Branches 100% (2/2)
      //   Functions  100% (2/2)  Lines    100% (8/8)
      // Floors are set just below the measured numbers so the gate passes today
      // and ratchets UP as the runtime surface grows. Because the runtime surface
      // is tiny, a single uncovered branch is a large percentage swing — that is
      // intentional: any new runtime branch/function must ship with a test.
      provider: "v8",
      include: ["src/**/*.ts"],
      exclude: ["src/__tests__/**"],
      thresholds: {
        lines: 95,
        statements: 95,
        functions: 95,
        branches: 90,
      },
    },
  },
});
