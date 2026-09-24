/**
 * Real Postgres implementation of `LeaderLock` and `JobLedger` using drizzle's
 * `sql` template + the `daily_job_runs` / `periodic_job_runs` tables.
 *
 * Advisory locks are scoped to the *session* (the backend connection), and a
 * pooled postgres-js client does NOT pin one: consecutive statements rotate
 * across its idle connections. The leader lock therefore never goes through
 * the pool — it runs every lock statement on a dedicated single-connection
 * session (see leader-lock.ts for the full contract). The ledger writes stay
 * on the pool. We hash the job name to a 64-bit integer so callers don't have
 * to maintain a registry of stable lock numbers.
 */
import postgres from "postgres";
import { sql } from "drizzle-orm";
import { dailyJobRuns, periodicJobRuns } from "@aivo/db";
import type { JobLedger, LeaderLock } from "./index.js";
import { createSessionLeaderLock, type AdvisoryLockSession } from "./leader-lock.js";

export type DrizzleLikeDb = {
  /** The underlying driver client (drizzle exposes it as `$client`). */
  $client?: unknown;
  execute: (q: ReturnType<typeof sql>) => Promise<unknown>;
  insert: (table: typeof dailyJobRuns | typeof periodicJobRuns) => {
    values: (v: Record<string, unknown>) => {
      onConflictDoUpdate?: (cfg: {
        target: unknown;
        set: Record<string, unknown>;
      }) => Promise<unknown>;
      onConflictDoNothing?: () => Promise<unknown>;
    } & Promise<unknown>;
  };
};

/** Hash a string to a signed 64-bit integer suitable for `pg_advisory_lock`. */
export function hashJobNameToLockKey(jobName: string): bigint {
  // FNV-1a 64-bit
  let hash = 0xcbf29ce484222325n;
  const prime = 0x100000001b3n;
  for (let i = 0; i < jobName.length; i++) {
    hash ^= BigInt(jobName.charCodeAt(i));
    hash = (hash * prime) & 0xffffffffffffffffn;
  }
  // pg expects a signed bigint; convert by reinterpreting the high bit.
  if (hash >= 0x8000000000000000n) hash -= 0x10000000000000000n;
  return hash;
}

/** The parts of a postgres-js pool (`drizzle(...).$client`) the lock reads. */
type PostgresJsPool = ((...args: never[]) => unknown) & {
  options: Record<string, unknown> & { host: unknown; connection?: Record<string, unknown> };
  unsafe: (...args: never[]) => unknown;
  reserve: (...args: never[]) => unknown;
};

function isPostgresJsPool(client: unknown): client is PostgresJsPool {
  if (typeof client !== "function") return false;
  const c = client as unknown as { unsafe?: unknown; reserve?: unknown; options?: { host?: unknown } | null };
  return (
    typeof c.unsafe === "function" &&
    typeof c.reserve === "function" &&
    typeof c.options === "object" &&
    c.options !== null &&
    Array.isArray(c.options.host)
  );
}

function toPid(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && /^\d+$/.test(value)) return Number(value);
  return null;
}

function firstRow(result: unknown): Record<string, unknown> {
  const rows = Array.isArray(result)
    ? result
    : ((result as { rows?: unknown[] } | null | undefined)?.rows ?? []);
  return (rows[0] ?? {}) as Record<string, unknown>;
}

const TRY_LOCK_SQL = "SELECT pg_try_advisory_lock($1::bigint) AS acquired, pg_backend_pid() AS pid";
const UNLOCK_SQL = "SELECT pg_advisory_unlock($1::bigint) AS released, pg_backend_pid() AS pid";

/**
 * A single-connection postgres-js client with the pool's connection settings
 * (host, database, credentials, TLS, session parameters). Its one connection
 * never idles out or ages out on its own — it may be holding locks — and is
 * closed by the lock as soon as it holds none. If the backend dies anyway,
 * postgres-js reconnects on the next statement; the changed backend pid tells
 * the lock that the locks it held are gone.
 */
function openPostgresJsSession(pool: PostgresJsPool): AdvisoryLockSession {
  const o = pool.options as Record<string, unknown> & { connection?: Record<string, unknown> };
  const appName = typeof o.connection?.application_name === "string" ? o.connection.application_name : "postgres.js";
  const client = postgres({
    host: o.host,
    port: o.port,
    path: o.path || undefined,
    database: o.database,
    user: o.user,
    pass: o.pass,
    ssl: o.ssl,
    target_session_attrs: o.target_session_attrs || undefined,
    connect_timeout: o.connect_timeout,
    keep_alive: o.keep_alive,
    socket: o.socket,
    connection: { ...o.connection, application_name: `${appName} leader-lock`.slice(0, 63) },
    max: 1,
    idle_timeout: 0,
    max_lifetime: 0,
    fetch_types: false,
    prepare: false,
    onnotice: () => {},
  } as unknown as postgres.Options<Record<string, postgres.PostgresType>>);
  return {
    async tryLock(key) {
      const row = firstRow(await client.unsafe(TRY_LOCK_SQL, [key.toString()]));
      return { acquired: row.acquired === true, pid: toPid(row.pid) };
    },
    async unlock(key) {
      const row = firstRow(await client.unsafe(UNLOCK_SQL, [key.toString()]));
      return { released: row.released === true, pid: toPid(row.pid) };
    },
    async end() {
      await client.end({ timeout: 5 });
    },
  };
}

/**
 * Lock statements through `db.execute` — correct ONLY for a driver whose
 * client is one connection (PGlite, test doubles). A postgres-js pool never
 * takes this path.
 */
function executeSession(db: DrizzleLikeDb): AdvisoryLockSession {
  return {
    async tryLock(key) {
      const row = firstRow(
        await db.execute(sql`SELECT pg_try_advisory_lock(${key.toString()}::bigint) AS acquired, pg_backend_pid() AS pid`),
      );
      return { acquired: row.acquired === true, pid: toPid(row.pid) };
    },
    async unlock(key) {
      const row = firstRow(
        await db.execute(sql`SELECT pg_advisory_unlock(${key.toString()}::bigint) AS released, pg_backend_pid() AS pid`),
      );
      return { released: row.released === true, pid: toPid(row.pid) };
    },
    async end() {
      /* the caller owns this connection */
    },
  };
}

/** One lock (one session, one in-process registry) per underlying client. */
const locksByClient = new WeakMap<object, LeaderLock>();

/**
 * The fleet-wide leader lock for `startSafeCron`. Every lock created over the
 * same client shares one lock session and one in-process registry, so jobs
 * of one process never double-hold a job's lock through session re-entrancy,
 * and the process adds one connection to its pool, open only while a tick
 * is taking or holding a lock (none between ticks).
 */
export function createDrizzleAdvisoryLock(db: DrizzleLikeDb): LeaderLock {
  const client = db.$client;
  const owner = (isPostgresJsPool(client) ? client : db) as object;
  const existing = locksByClient.get(owner);
  if (existing) return existing;
  const lock = createSessionLeaderLock(
    isPostgresJsPool(client) ? () => openPostgresJsSession(client) : () => executeSession(db),
    hashJobNameToLockKey,
  );
  locksByClient.set(owner, lock);
  return lock;
}

export function createDrizzleLedger(
  db: DrizzleLikeDb,
  opts: { historyLimitPerJob?: number } = {},
): JobLedger {
  const limit = opts.historyLimitPerJob ?? 50;
  return {
    async getLastRunAt(jobName) {
      const result = (await db.execute(
        sql`SELECT last_run_at FROM daily_job_runs WHERE job_name = ${jobName}`,
      )) as
        | { rows?: Array<{ last_run_at: string | Date }> }
        | Array<{ last_run_at: string | Date }>;
      const rows = Array.isArray(result) ? result : (result.rows ?? []);
      const v = rows[0]?.last_run_at;
      if (!v) return null;
      return v instanceof Date ? v : new Date(v);
    },

    async markStarted({ jobName, runAt, replicaId }) {
      // postgres-js 3.4.5 rejects Date params; pass ISO strings (#190).
      const runAtIso = runAt instanceof Date ? runAt.toISOString() : runAt;
      await db.execute(sql`
        INSERT INTO daily_job_runs (job_name, last_run_at, last_replica_id, last_status, updated_at)
        VALUES (${jobName}, ${runAtIso}, ${replicaId}, 'running', NOW())
        ON CONFLICT (job_name) DO UPDATE SET
          last_run_at = EXCLUDED.last_run_at,
          last_replica_id = EXCLUDED.last_replica_id,
          last_status = 'running',
          last_finished_at = NULL,
          last_sent = NULL,
          last_failed = NULL,
          last_error = NULL,
          updated_at = NOW()
      `);
    },

    async markFinished({ jobName, finishedAt, status, sent, failed, error }) {
      const finishedAtIso = finishedAt instanceof Date ? finishedAt.toISOString() : finishedAt;
      await db.execute(sql`
        UPDATE daily_job_runs
        SET last_finished_at = ${finishedAtIso},
            last_status = ${status},
            last_sent = ${sent ?? null},
            last_failed = ${failed ?? null},
            last_error = ${error ?? null},
            updated_at = NOW()
        WHERE job_name = ${jobName}
      `);
    },

    async appendHistory({ jobName, runAt, finishedAt, replicaId, status, durationMs, error }) {
      const runAtIso = runAt instanceof Date ? runAt.toISOString() : runAt;
      const finishedAtIso = finishedAt instanceof Date ? finishedAt.toISOString() : finishedAt;
      await db.execute(sql`
        INSERT INTO periodic_job_runs (job_name, run_at, finished_at, replica_id, status, duration_ms, error)
        VALUES (${jobName}, ${runAtIso}, ${finishedAtIso}, ${replicaId}, ${status}, ${durationMs}, ${error ?? null})
      `);
      // Best-effort prune so the history table stays bounded.
      try {
        await db.execute(sql`
          DELETE FROM periodic_job_runs
          WHERE job_name = ${jobName}
            AND id NOT IN (
              SELECT id FROM periodic_job_runs
              WHERE job_name = ${jobName}
              ORDER BY run_at DESC
              LIMIT ${limit}
            )
        `);
      } catch {
        /* swallowed: a backup janitor (Task #178) handles unbounded growth. */
      }
    },
  };
}
