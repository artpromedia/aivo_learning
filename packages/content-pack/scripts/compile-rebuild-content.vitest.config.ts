// Vitest config for compile-rebuild-content.test.ts. The source repository is
// not installed, so this runs with another checkout's vitest and maps the one
// workspace package the compiler imports to its source. A plain object that
// imports only from Node, so it needs nothing from this repository's node_modules.
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const here = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default {
  // Keep Vite's cache out of the source tree.
  cacheDir: join(tmpdir(), "compile-rebuild-content-vite"),
  resolve: {
    alias: {
      "@aivo/skill-graphs": here("../../skill-graphs/src/index.ts"),
      "@aivo/aivo-intelligence-contracts": here("../../aivo-intelligence-contracts/src/index.ts"),
    },
  },
  test: {
    root: here("."),
    include: ["compile-rebuild-content.test.ts"],
    environment: "node",
    globals: true,
    testTimeout: 120_000,
  },
};
