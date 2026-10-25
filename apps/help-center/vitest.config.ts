import { defineConfig } from "vitest/config";
import path from "node:path";

/**
 * Unit tests run in Node. The canonical-registry drift gates import the AIVO
 * source-of-truth packages directly from their TypeScript SOURCE (not built
 * dist), so the gates run without a prior package build and fail loudly on any
 * drift. The help-center app itself never imports these at runtime — it uses a
 * locally-snapshotted registry that these gates validate.
 */
export default defineConfig({
  esbuild: { jsx: "automatic" },
  test: {
    include: ["src/**/*.test.{ts,tsx}", "scripts/**/*.test.ts"],
    environment: "node",
    testTimeout: 20000,
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
      "@aivo/billing-entitlements": path.resolve(__dirname, "../../packages/billing-entitlements/src/index.ts"),
      "@aivo/brand/tutors": path.resolve(__dirname, "../../packages/brand/src/tutors.ts"),
      "@aivo/security/roles": path.resolve(__dirname, "../../packages/security/src/roles.ts"),
    },
  },
});
