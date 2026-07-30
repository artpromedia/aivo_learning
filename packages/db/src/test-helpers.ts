import { fileURLToPath } from "node:url";
import path from "node:path";
import postgres from "postgres";
import { migrate } from "drizzle-orm/postgres-js/migrator";
import { createDb, type Database } from "./index.js";

/**
 * Close the underlying postgres client of a Database returned by
 * `createDb` / `provisionTestDatabase`. Tests that omit this leave an
 * open connection pool that prevents `node --test` / `tsx --test` from
 * exiting (Task #190). Best-effort: never throws.
 */
export async function closeDb(db: Database | undefined | null): Promise<void> {
  if (!db) return;
  try {
    await (
      db as unknown as { $client?: { end?: (opts?: unknown) => Promise<void> } }
    ).$client?.end?.({ timeout: 2 });
  } catch {
    /* ignore — teardown is best-effort */
  }
}

export interface ProvisionedTestDatabase {
  db: Database;
  teardown: () => Promise<void>;
}

/**
 * Bootstrap a fully-migrated `@aivo/db` Database against the configured
 * `DATABASE_URL` (or an explicitly supplied URL) for use from a service's
 * test suite. Applies any pending Drizzle migrations from
 * `packages/db/drizzle` so the suite no longer assumes a developer has
 * already run `db:push` / `db:migrate` against the target DB.
 *
 * The returned `teardown` closes the underlying postgres client so the
 * Node test runner can exit instead of hanging on an open pool.
 */
export async function provisionTestDatabase(
  url: string | undefined = process.env.DATABASE_URL,
): Promise<ProvisionedTestDatabase> {
  if (!url) {
    throw new Error(
      "provisionTestDatabase: DATABASE_URL is not set — call this helper " +
        "only when tests are not skipped, or pass the URL explicitly.",
    );
  }
  const db = createDb(url);
  // Resolve `packages/db/drizzle/` whether this file is loaded from
  // `packages/db/dist/` (built) or `packages/db/src/` (tsx).
  const here = path.dirname(fileURLToPath(import.meta.url));
  const migrationsFolder = path.resolve(here, "..", "drizzle");
  // node:test runs test FILES in parallel PROCESSES, so multiple suites can
  // call migrate() against the same (possibly virgin) database concurrently.
  // With ~190 migrations the old "6 × 120ms retry" budget was far too small:
  // on a brand-new DB the losers of the race started inserting fixture rows
  // while the winner was still mid-chain and failed the whole first run.
  // Serialize the migration itself with a session-level Postgres advisory
  // lock held on a DEDICATED single connection (advisory locks are
  // per-connection, and cross-process safe): exactly one suite migrates,
  // every other suite blocks on pg_advisory_lock until the schema is fully
  // in place, then re-runs migrate() as a cheap no-op under the lock.
  const MIGRATE_LOCK_KEY = 761203817; // arbitrary constant shared by all suites
  const lockConn = postgres(url, { max: 1, onnotice: () => {} });
  try {
    await lockConn`SELECT pg_advisory_lock(${MIGRATE_LOCK_KEY})`;
    // Bounded retry retained as belt-and-braces for transient faults that
    // are unrelated to the (now impossible) migration race.
    let lastErr: unknown = null;
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        await migrate(db, { migrationsFolder });
        lastErr = null;
        break;
      } catch (err) {
        lastErr = err;
        await new Promise((r) => setTimeout(r, 250 * (attempt + 1)));
      }
    }
    if (lastErr) throw lastErr;
  } finally {
    try {
      await lockConn`SELECT pg_advisory_unlock(${MIGRATE_LOCK_KEY})`;
    } catch {
      /* connection teardown below releases the lock regardless */
    }
    await lockConn.end({ timeout: 2 });
  }
  return {
    db,
    teardown: () => closeDb(db),
  };
}
