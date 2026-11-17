import { spawnSync } from "node:child_process";

if (!process.env.DATABASE_URL) throw new Error("Set DATABASE_URL to a migrated disposable local database");
const runs = Number(process.env.P06_MEASURE_RUNS ?? 200);
if (!Number.isInteger(runs) || runs < 200 || runs > 1000) throw new Error("P06_MEASURE_RUNS must be 200..1000");
const result = spawnSync("pnpm", ["exec", "tsx", "--test", "--test-name-pattern", "P06 support-delivery measurement", "tests/a06-adaptive-actions.integration.test.ts"], {
  cwd: new URL("..", import.meta.url),
  env: { ...process.env, NODE_ENV: "test", P06_MEASURE_RUNS: String(runs) },
  stdio: "inherit",
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
