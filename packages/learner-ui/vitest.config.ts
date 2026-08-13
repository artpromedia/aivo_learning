import { defineConfig } from "vitest/config";

export default defineConfig({
  // Automatic JSX runtime, matching apps/web's vitest setup (stable
  // react/jsx-runtime entry point; the dev variant expects jsxDEV).
  esbuild: { jsx: "automatic", jsxDev: false },
  test: {
    environment: "jsdom",
    include: ["src/**/*.test.{ts,tsx}"],
  },
});
