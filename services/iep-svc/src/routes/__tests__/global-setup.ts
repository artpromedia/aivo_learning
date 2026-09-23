/**
 * Vitest `globalSetup` — runs exactly ONCE in the main process before any
 * test file/worker starts (unlike a per-file `beforeAll`, which vitest runs
 * concurrently across files by default). Route tests backed by
 * `AIVO_TEST_DATABASE_URL` (see `helpers.ts#setupTestStack`) all share the
 * SAME scratch database; migrating it independently from each file's own
 * `beforeAll` raced multiple concurrent `db:migrate` processes against
 * un-guarded `CREATE TYPE` statements (Postgres has no `IF NOT EXISTS` for
 * enum types) and failed with duplicate-key errors. Migrating once, here,
 * before any file's `beforeAll` runs, makes every later `db:migrate` call
 * (this file's own callers may still invoke it defensively) a safe,
 * already-applied no-op.
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

export default async function globalSetup(): Promise<void> {
  const url = process.env.AIVO_TEST_DATABASE_URL;
  if (!url) {
    // Ordinary development runs skip the real-Postgres suites (each file's
    // own `ctx.skip`). The CI DB-certification job sets
    // AIVO_REQUIRE_DB_CERTIFICATION=1: there a missing database is a
    // FAILURE of the whole run — never 159 quietly skipped cases (green CI
    // run 35805408452 / job 107004991344 skipped every one of them).
    if (process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1") {
      throw new Error(
        "AIVO_REQUIRE_DB_CERTIFICATION=1 but AIVO_TEST_DATABASE_URL is not set — the real-Postgres IEP suites must execute in this run, not skip",
      );
    }
    return;
  }
  const here = path.dirname(fileURLToPath(import.meta.url));
  const dbPackageDir = path.resolve(here, "..", "..", "..", "..", "..", "packages", "db");
  execFileSync("pnpm", ["run", "db:migrate"], {
    cwd: dbPackageDir,
    env: { ...process.env, DATABASE_URL: url },
    stdio: "pipe",
  });
}
