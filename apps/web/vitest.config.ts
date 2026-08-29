import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
      // The `server-only` marker throws under any non-react-server condition,
      // which vitest's node environment is. Map it to its own no-op build so
      // server-module suites (admin-dashboard sources) can import the real
      // code they test.
      "server-only": path.resolve(__dirname, "src/test/server-only-stub.ts"),
    },
  },
  // Match the Next.js build: the automatic JSX runtime. Under esbuild's default
  // ("transform") every JSX-bearing module needs React in lexical scope, so a
  // server component that renders JSX without importing React — exactly what
  // Next expects you to write — threw "React is not defined" when a test
  // imported it.
  // jsxDev:false pins the stable `react/jsx-runtime` entry point; the dev
  // variant expects a jsxDEV export the test runtime does not provide here.
  esbuild: { jsx: "automatic", jsxDev: false },
  test: {
    environment: "node",
    // {ts,tsx} everywhere: these globs used to accept .tsx only under
    // src/components, so a server/lib/i18n test written as .tsx was collected
    // by nothing and reported no failures — a silently green non-test.
    include: ["src/server/**/*.test.{ts,tsx}", "src/i18n/**/*.test.{ts,tsx}", "src/lib/**/*.test.{ts,tsx}", "src/components/**/*.test.{ts,tsx}", "src/hooks/**/*.test.{ts,tsx}", "src/app/**/__tests__/*.test.{ts,tsx}", "scripts/**/*.test.{ts,tsx}"],
    // DB-backed suites boot a fresh PGlite + full migration chain + seed in
    // their beforeEach; under CI worker contention that setup alone can pass
    // 20s (run #933's single failure was exactly this hook timing out), so
    // the ceilings are sized for the loaded case, not the local one.
    testTimeout: 60000,
    hookTimeout: 60000,
  },
});
