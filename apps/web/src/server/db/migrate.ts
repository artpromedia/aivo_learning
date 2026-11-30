/**
 * Standalone web BFF database migration & read-only verification entry point (DB-03).
 *
 * Usage:
 *   pnpm --filter @aivo/web run db:migrate          # advisory-locked apply + verify
 *   pnpm --filter @aivo/web run db:migrate:verify   # strictly read-only journal + schema check
 *
 * Guarantees:
 *   - Uses a dedicated web-DB advisory lock key (WEB_ADVISORY_LOCK_KEY, default
 *     4242042043) held on the exact reserved Postgres connection executing the
 *     migrations, alongside lock_timeout and statement_timeout on that session.
 *   - Verification mode (`--verify`) is 100% read-only: it NEVER runs CREATE
 *     SCHEMA / CREATE TABLE, validates every recorded hash against the repo
 *     journal SQL files, confirms zero pending entries, and verifies that every
 *     non-dropped table created by the journal exists in information_schema.
 *   - Separating schema migration from web replica boot prevents concurrent
 *     Next.js cold starts from racing competing DDL against managed Postgres.
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const WEB_ADVISORY_LOCK_KEY = 4242042043n;
export const WEB_DEFAULT_STATEMENT_TIMEOUT_MS = 300_000;
export const WEB_DEFAULT_LOCK_TIMEOUT_MS = 15_000;

export interface WebJournalEntry {
  idx: number;
  tag: string;
  when: number;
  hash: string;
  sql: string;
}

export interface WebVerifyResult {
  clean: boolean;
  tableExists: boolean;
  recordedCount: number;
  journalCount: number;
  pending: string[];
  hashMismatches: Array<{ createdAt: number; hash: string; reason: string }>;
  missingTables: string[];
  reasons: string[];
}

export interface SqlQueryAdapter {
  queryRows<T = Record<string, unknown>>(text: string): Promise<T[]>;
}

export function defaultWebMigrationsDir(): string {
  const here = path.dirname(fileURLToPath(import.meta.url));
  return path.join(here, "migrations");
}

export function parseWebLockKey(raw: string | undefined): bigint {
  if (!raw || !raw.trim()) return WEB_ADVISORY_LOCK_KEY;
  if (!/^-?\d+$/.test(raw.trim())) {
    throw new Error(`[web:db:migrate] invalid WEB_ADVISORY_LOCK_KEY '${raw}'`);
  }
  return BigInt(raw.trim());
}

export function parseWebTimeoutMs(
  name: string,
  raw: string | undefined,
  fallback: number,
): number {
  if (!raw || !raw.trim()) return fallback;
  const n = Number(raw.trim());
  if (!Number.isInteger(n) || n < 1) {
    throw new Error(`[web:db:migrate] invalid ${name} '${raw}'`);
  }
  return n;
}

export function loadWebJournal(migrationsFolder: string = defaultWebMigrationsDir()): WebJournalEntry[] {
  const journalPath = path.join(migrationsFolder, "meta", "_journal.json");
  const raw = JSON.parse(fs.readFileSync(journalPath, "utf8")) as {
    entries: Array<{ idx: number; tag: string; when: number }>;
  };
  return raw.entries.map((entry) => {
    const sqlText = fs.readFileSync(path.join(migrationsFolder, `${entry.tag}.sql`), "utf8");
    const hash = crypto.createHash("sha256").update(sqlText).digest("hex");
    return {
      idx: entry.idx,
      tag: entry.tag,
      when: Number(entry.when),
      hash,
      sql: sqlText,
    };
  });
}

/**
 * Extracts the net set of tables created by the web journal (excluding any
 * table dropped by a later migration) so read-only verification catches schema
 * drift even when `__drizzle_migrations` rows look intact.
 */
export function expectedTablesFromJournal(entries: readonly WebJournalEntry[]): string[] {
  const tables = new Set<string>();
  const createRe = /CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(?:"?(?:public)"?\.)?"?([a-zA-Z_][a-zA-Z0-9_]*)"?/gi;
  const dropRe = /DROP\s+TABLE\s+(?:IF\s+EXISTS\s+)?(?:"?(?:public)"?\.)?"?([a-zA-Z_][a-zA-Z0-9_]*)"?/gi;
  for (const entry of entries) {
    for (const m of entry.sql.matchAll(createRe)) {
      if (m[1]) tables.add(m[1].toLowerCase());
    }
    for (const m of entry.sql.matchAll(dropRe)) {
      if (m[1]) tables.delete(m[1].toLowerCase());
    }
  }
  return [...tables].sort();
}

export function toQueryAdapter(client: any): SqlQueryAdapter {
  // PGlite client exposes `.query(sql) -> { rows }`.
  if (typeof client?.query === "function" && typeof client?.unsafe !== "function") {
    return {
      async queryRows<T>(text: string): Promise<T[]> {
        const res = await client.query(text);
        return (res?.rows ?? []) as T[];
      },
    };
  }
  // postgres-js client or reserved connection exposes `.unsafe(sql) -> rows[]`.
  if (typeof client?.unsafe === "function") {
    return {
      async queryRows<T>(text: string): Promise<T[]> {
        const rows = await client.unsafe(text);
        return Array.from(rows) as T[];
      },
    };
  }
  throw new Error("[web:db:migrate] unsupported database client for read-only verification");
}

/**
 * Strictly read-only verification of the web BFF database schema and Drizzle
 * journal. Never runs CREATE SCHEMA, CREATE TABLE, or any mutating SQL.
 */
export async function verifyWebSchemaReadOnly(
  client: any,
  migrationsFolder: string = defaultWebMigrationsDir(),
): Promise<WebVerifyResult> {
  const adapter = toQueryAdapter(client);
  const entries = loadWebJournal(migrationsFolder);
  const expectedTables = expectedTablesFromJournal(entries);

  const existsRows = await adapter.queryRows<{ exists: boolean }>(
    `SELECT to_regclass('drizzle.__drizzle_migrations') IS NOT NULL AS exists`,
  );
  const tableExists = Boolean(existsRows[0]?.exists);

  let rows: Array<{ hash: string; created_at: string | number }> = [];
  if (tableExists) {
    rows = await adapter.queryRows<{ hash: string; created_at: string | number }>(
      `SELECT hash, created_at FROM drizzle.__drizzle_migrations ORDER BY created_at`,
    );
  }

  const maxDb = rows.length > 0 ? Number(rows[rows.length - 1]!.created_at) : null;
  const pending = entries
    .filter((e) => maxDb === null || e.when > maxDb)
    .map((e) => e.tag);

  const byWhen = new Map(entries.map((e) => [e.when, e]));
  const hashMismatches: Array<{ createdAt: number; hash: string; reason: string }> = [];
  for (const r of rows) {
    const createdAt = Number(r.created_at);
    const matched = byWhen.get(createdAt);
    if (!matched) {
      hashMismatches.push({
        createdAt,
        hash: String(r.hash),
        reason: "no journal entry has this when",
      });
    } else if (matched.hash !== String(r.hash)) {
      hashMismatches.push({
        createdAt,
        hash: String(r.hash),
        reason: `hash differs from ${matched.tag}`,
      });
    }
  }

  const presentRows = await adapter.queryRows<{ table_name: string }>(
    `SELECT table_name FROM information_schema.tables WHERE table_schema = 'public'`,
  );
  const presentSet = new Set(presentRows.map((r) => String(r.table_name).toLowerCase()));
  const missingTables = expectedTables.filter((t) => !presentSet.has(t));

  const reasons: string[] = [];
  if (!tableExists) reasons.push("drizzle.__drizzle_migrations table does not exist");
  if (pending.length > 0) {
    reasons.push(`${pending.length} pending web migration(s): ${pending.join(", ")}`);
  }
  if (hashMismatches.length > 0) {
    reasons.push(
      `${hashMismatches.length} journal hash mismatch(es): ${hashMismatches
        .map((m) => `created_at=${m.createdAt} (${m.reason})`)
        .join(", ")}`,
    );
  }
  if (missingTables.length > 0) {
    reasons.push(`${missingTables.length} missing web schema table(s): ${missingTables.join(", ")}`);
  }

  return {
    clean: reasons.length === 0,
    tableExists,
    recordedCount: rows.length,
    journalCount: entries.length,
    pending,
    hashMismatches,
    missingTables,
    reasons,
  };
}

export interface RunWebMigrationsOptions {
  url?: string;
  migrationsFolder?: string;
  advisoryLockKey?: bigint;
  statementTimeoutMs?: number;
  lockTimeoutMs?: number;
  /** Optional injected postgres-js client (used by tests and dev runtime). */
  client?: any;
  /** Optional injected migrate runner (used by tests). */
  migrateFn?: (db: any, config: { migrationsFolder: string }) => Promise<void>;
  /** Skip post-migrate read-only verification (default false). */
  skipVerify?: boolean;
}

/**
 * Applies pending web BFF Drizzle migrations on ONE reserved Postgres
 * connection while holding WEB_ADVISORY_LOCK_KEY and session timeouts on that
 * executing connection, then runs read-only verification before releasing.
 */
export async function runWebMigrationsLocked(
  options: RunWebMigrationsOptions = {},
): Promise<{
  lockKey: bigint;
  statementTimeoutMs: number;
  lockTimeoutMs: number;
  verification: WebVerifyResult | null;
}> {
  const advisoryLockKey =
    options.advisoryLockKey ?? parseWebLockKey(process.env.WEB_ADVISORY_LOCK_KEY ?? process.env.ADVISORY_LOCK_KEY);
  const statementTimeoutMs =
    options.statementTimeoutMs ??
    parseWebTimeoutMs("STATEMENT_TIMEOUT_MS", process.env.STATEMENT_TIMEOUT_MS, WEB_DEFAULT_STATEMENT_TIMEOUT_MS);
  const lockTimeoutMs =
    options.lockTimeoutMs ??
    parseWebTimeoutMs("LOCK_TIMEOUT_MS", process.env.LOCK_TIMEOUT_MS, WEB_DEFAULT_LOCK_TIMEOUT_MS);

  const migrationsFolder = options.migrationsFolder ?? defaultWebMigrationsDir();
  const url = options.url ?? process.env.WEB_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!options.client && !url) {
    throw new Error(
      "[web:db:migrate] WEB_DATABASE_URL or DATABASE_URL must be set to migrate the web database.",
    );
  }

  const ownsClient = !options.client;
  const postgres = ownsClient ? (await import("postgres")).default : null;
  const client = options.client ?? postgres!(url!, { max: 1 });
  const { drizzle } = await import("drizzle-orm/postgres-js");
  const { migrate } = await import("drizzle-orm/postgres-js/migrator");
  const runMigrate = options.migrateFn ?? ((db, cfg) => migrate(db, cfg));

  const reserved = typeof client.reserve === "function" ? await client.reserve() : client;
  let lockHeld = false;
  try {
    const lockRows = await reserved`SELECT pg_try_advisory_lock(${advisoryLockKey.toString()}::bigint) AS locked`;
    if (!Boolean(lockRows?.[0]?.locked)) {
      throw new Error(
        `[web:db:migrate] another web migration runner holds advisory lock ${advisoryLockKey.toString()} — refusing to run concurrently`,
      );
    }
    lockHeld = true;

    await reserved.unsafe(`SET lock_timeout = '${lockTimeoutMs}ms'`);
    await reserved.unsafe(`SET statement_timeout = '${statementTimeoutMs}ms'`);

    const db = drizzle(reserved);
    await runMigrate(db, { migrationsFolder });

    let verification: WebVerifyResult | null = null;
    if (!options.skipVerify) {
      verification = await verifyWebSchemaReadOnly(reserved, migrationsFolder);
      if (!verification.clean) {
        throw new Error(
          `[web:db:migrate] post-migration verification failed: ${verification.reasons.join("; ")}`,
        );
      }
    }
    return { lockKey: advisoryLockKey, statementTimeoutMs, lockTimeoutMs, verification };
  } finally {
    if (lockHeld) {
      try {
        await reserved`SELECT pg_advisory_unlock(${advisoryLockKey.toString()}::bigint)`;
      } catch (unlockErr) {
        console.error("[web:db:migrate] warning: failed to release advisory lock:", unlockErr);
      }
    }
    if (reserved !== client && typeof reserved.release === "function") {
      reserved.release();
    }
    if (ownsClient && typeof client.end === "function") {
      await client.end({ timeout: 5 });
    }
  }
}

async function main(): Promise<void> {
  const args = new Set(process.argv.slice(2));
  const verifyOnly = args.has("--verify") || args.has("--expect-clean");
  const url = process.env.WEB_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!url) {
    throw new Error("[web:db:migrate] WEB_DATABASE_URL or DATABASE_URL is required.");
  }

  if (verifyOnly) {
    const postgres = (await import("postgres")).default;
    const client = postgres(url, { max: 1 });
    try {
      const result = await verifyWebSchemaReadOnly(client);
      if (!result.clean) {
        for (const reason of result.reasons) {
          console.error(`[web:db:migrate:verify] NOT CLEAN: ${reason}`);
        }
        process.exitCode = 1;
        return;
      }
      console.log(
        `[web:db:migrate:verify] clean: ${result.recordedCount}/${result.journalCount} web migrations verified with matching hashes and schema tables.`,
      );
    } finally {
      await client.end({ timeout: 5 });
    }
    return;
  }

  const res = await runWebMigrationsLocked({ url });
  console.log(
    `[web:db:migrate] applied and verified web migrations under advisory lock ${res.lockKey.toString()}.`,
  );
}

const invokedAs = process.argv[1] ? fs.realpathSync(path.resolve(process.argv[1])) : null;
if (invokedAs === fs.realpathSync(fileURLToPath(import.meta.url))) {
  main().catch((err) => {
    console.error("[web:db:migrate] failed:", err);
    process.exit(1);
  });
}
