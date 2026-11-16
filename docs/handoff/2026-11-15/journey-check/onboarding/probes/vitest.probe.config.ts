// Runs probe tests kept OUTSIDE the repo against apps/web's real modules.
// Usage (from apps/web): npx vitest run --config <this file>
import base from "/home/user/AIVO-LEARNING-ENTERPRISE-READY/apps/web/vitest.config.ts";
const b = base as any;
export default {
  ...b,
  root: "/home/user/AIVO-LEARNING-ENTERPRISE-READY/apps/web",
  server: { fs: { strict: false } },
  test: {
    ...b.test,
    globals: true,
    dir: new URL(".", import.meta.url).pathname,
    include: ["**/*.probe.test.ts"],
    maxWorkers: 2,
    minWorkers: 1,
    setupFiles: b.test?.setupFiles,
  },
};
