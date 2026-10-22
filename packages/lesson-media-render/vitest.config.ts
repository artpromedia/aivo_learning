import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
    // Real FFmpeg renders run in these tests; give them room.
    testTimeout: 180_000,
  },
});
