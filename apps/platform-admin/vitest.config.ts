import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "./src"),
    },
  },
  // .tsx tests use the automatic JSX runtime (no manual React import).
  esbuild: { jsx: "automatic" },
  test: {
    environment: "node",
    // .tsx tests render server components to static markup (node env, no DOM)
    // — the dashboard/chart accessibility + parity suites live there.
    include: [
      "src/**/__tests__/**/*.test.{ts,tsx}",
      "src/app/platform/leads/district-launch/**/*.test.{ts,tsx}",
    ],
  },
});
