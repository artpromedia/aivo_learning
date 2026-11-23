import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    // @aivo/content-pack's dist is ~126 MB of generated seed modules. A
    // workspace package resolves outside node_modules, so Vitest would
    // transform all of it in every worker (~2.5 GB, ~35 s per file); three
    // such suites in CI shard misc-3 exhausted the runner and hung it past
    // the 40-minute limit (CI #4307, #4309). Load the prebuilt dist natively.
    server: { deps: { external: [/\/packages\/content-pack\/dist\//] } },
  },
});
