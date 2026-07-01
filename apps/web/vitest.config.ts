import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: {
    alias: { "@": path.resolve(__dirname, "src") },
  },
  test: {
    environment: "node",
    include: ["src/server/**/*.test.ts", "src/i18n/**/*.test.ts", "src/lib/**/*.test.ts", "src/components/**/*.test.{ts,tsx}", "scripts/**/*.test.ts"],
    testTimeout: 20000,
    hookTimeout: 20000,
  },
});
