/**
 * CLI entrypoint for `pnpm --filter @aivo/db run db:migrate`.
 *
 * Applies any pending Drizzle migrations from `packages/db/drizzle` to
 * the database identified by `DATABASE_URL`, then exits. The drizzle
 * migrator records applied migrations in the `__drizzle_migrations`
 * table, so this is safe to re-run; with the early migrations now
 * idempotent (see Task #181), it is also safe against dev DBs that
 * were originally bootstrapped via `db:push`.
 *
 * DB-03 locking and timeout guarantees:
 *   - Reserves ONE dedicated PostgreSQL backend connection for the entire run.
 *   - Acquires `pg_try_advisory_lock(ADVISORY_LOCK_KEY)` on that executing
 *     connection and fails closed if another migration or rollback runner
 *     already holds the lock.
 *   - Applies `lock_timeout` and `statement_timeout` on that SAME connection
 *     before running Drizzle `migrate()`, so lock contention or runaway DDL
 *     cannot wedge production connections.
 *   - Always releases `pg_advisory_unlock(ADVISORY_LOCK_KEY)` and closes the
 *     connection in `finally`.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postgres from "postgres";
import { drizzle } from "drizzle-orm/postgres-js";
import { migrate } from "drizzle-orm/postgres-js/migrator";

export const DEFAULT_ADVISORY_LOCK_KEY = 4242042042n;
export const DEFAULT_STATEMENT_TIMEOUT_MS = 300_000;
export const DEFAULT_LOCK_TIMEOUT_MS = 15_000;

export function parseAdvisoryLockKey(raw: string | undefined): bigint {
  if (!raw || !raw.trim()) return DEFAULT_ADVISORY_LOCK_KEY;
  if (!/^-?\d+$/.test(raw.trim())) {
    throw new Error(`[db:migrate] invalid ADVISORY_LOCK_KEY '${raw}' (must be an integer)`);
  }
  return BigInt(raw.trim());
}

export function parseTimeoutMs(
  name: string,
  raw: string | undefined,
  fallback: number,
): number {
  if (!raw || !raw.trim()) return fallback;
  const parsed = Number(raw.trim());
  if (!Number.isInteger(parsed) || parsed < 1) {
    throw new Error(`[db:migrate] invalid ${name} '${raw}' (must be a positive integer in ms)`);
  }
  return parsed;
}

export interface LockedMigrateOptions {
  url?: string;
  migrationsFolder?: string;
  advisoryLockKey?: bigint;
  statementTimeoutMs?: number;
  lockTimeoutMs?: number;
  /** Optional injected postgres-js client (used by unit tests). */
  client?: any;
  /** Optional injected migrate runner (used by unit tests). */
  migrateFn?: (db: any, config: { migrationsFolder: string }) => Promise<void>;
}

/**
 * Runs Drizzle migrations on a single reserved PostgreSQL connection while
 * holding the cluster-wide advisory lock and session timeouts on that exact
 * executing connection.
 */
export async function runMigrationsLocked(
  options: LockedMigrateOptions = {},
): Promise<{ skipped: boolean; lockKey: bigint; statementTimeoutMs: number; lockTimeoutMs: number }> {
  const advisoryLockKey =
    options.advisoryLockKey ?? parseAdvisoryLockKey(process.env.ADVISORY_LOCK_KEY);
  const statementTimeoutMs =
    options.statementTimeoutMs ??
    parseTimeoutMs("STATEMENT_TIMEOUT_MS", process.env.STATEMENT_TIMEOUT_MS, DEFAULT_STATEMENT_TIMEOUT_MS);
  const lockTimeoutMs =
    options.lockTimeoutMs ??
    parseTimeoutMs("LOCK_TIMEOUT_MS", process.env.LOCK_TIMEOUT_MS, DEFAULT_LOCK_TIMEOUT_MS);

  const url = options.url ?? process.env.DATABASE_URL;
  if (!options.client && !url) {
    // Don't crash CI/test pipelines that legitimately have no DB; just
    // emit a clear message and exit 0.
    console.warn("[db:migrate] DATABASE_URL is not set; skipping.");
    return { skipped: true, lockKey: advisoryLockKey, statementTimeoutMs, lockTimeoutMs };
  }

  const here = path.dirname(fileURLToPath(import.meta.url));
  const migrationsFolder = options.migrationsFolder ?? path.resolve(here, "..", "drizzle");
  const ownsClient = !options.client;
  // A dedicated single-connection pool (max: 1) guarantees the advisory lock,
  // lock_timeout, statement_timeout, and every Drizzle migration statement run
  // on the exact same PostgreSQL backend session while retaining `.options`
  // required by drizzle-orm/postgres-js.
  const client = options.client ?? postgres(url!, { max: 1 });
  const runMigrate = options.migrateFn ?? ((db, cfg) => migrate(db, cfg));

  let lockHeld = false;
  try {
    const lockRows = await client`SELECT pg_try_advisory_lock(${advisoryLockKey.toString()}::bigint) AS locked`;
    const locked = Boolean(lockRows?.[0]?.locked);
    if (!locked) {
      throw new Error(
        `[db:migrate] another migration runner holds advisory lock ${advisoryLockKey.toString()} — refusing to run concurrently`,
      );
    }
    lockHeld = true;

    // Bind timeouts to the exact backend session executing the migration DDL.
    await client.unsafe(`SET lock_timeout = '${lockTimeoutMs}ms'`);
    await client.unsafe(`SET statement_timeout = '${statementTimeoutMs}ms'`);

    const db = drizzle(client);
    await runMigrate(db, { migrationsFolder });
    console.log(
      `[db:migrate] migrations applied (or already up-to-date) under advisory lock ${advisoryLockKey.toString()}.`,
    );
    return { skipped: false, lockKey: advisoryLockKey, statementTimeoutMs, lockTimeoutMs };
  } finally {
    if (lockHeld) {
      try {
        await client`SELECT pg_advisory_unlock(${advisoryLockKey.toString()}::bigint)`;
      } catch (unlockErr) {
        console.error("[db:migrate] warning: failed to explicitly release advisory lock:", unlockErr);
      }
    }
    if (ownsClient && typeof client.end === "function") {
      await client.end({ timeout: 5 });
    }
  }
}

async function main(): Promise<void> {
  await runMigrationsLocked();
}

const invokedAs = process.argv[1] ? fs.realpathSync(path.resolve(process.argv[1])) : null;
if (invokedAs === fs.realpathSync(fileURLToPath(import.meta.url))) {
  main().catch((err) => {
    console.error("[db:migrate] failed:", err);
    process.exit(1);
  });
}
