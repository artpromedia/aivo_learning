/// <reference types="vitest" />
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["src/__tests__/**/*.test.ts", "__tests__/**/*.test.ts"],
    environment: "node",
    setupFiles: ["src/__tests__/setup-outbound-lookup.ts"],
    // The enterprise flags default OFF in production; the suite exercises the
    // enabled workflows, so turn them on here. The off-state (409
    // feature_disabled) is covered explicitly by feature-gates.test.ts, which
    // flips these per test.
    env: {
      AIVO_FEATURE_LTI_13: "true",
      AIVO_FEATURE_SIS_SYNC: "true",
    },
  },
});
