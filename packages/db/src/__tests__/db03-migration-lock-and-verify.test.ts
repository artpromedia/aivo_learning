/**
 * DB-03: Platform migration locking, timeouts on executing connection,
 * strictly read-only verification, and journal hash + schema object drift
 * detection.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import {
  DEFAULT_ADVISORY_LOCK_KEY,
  runMigrationsLocked,
} from "../migrate.js";
import {
  evaluateExpectClean,
  readJournalTableReadOnly,
  unmatchedRows,
} from "../../scripts/backfill-drizzle-journal.mjs";

interface RecordedOp {
  connId: number;
  kind: "sql" | "unsafe" | "migrate";
  text: string;
}

/**
 * Shared advisory-lock fake Postgres server supporting multiple connections
 * so we can prove lock serialization and session-affinity of timeouts.
 */
function createFakePostgresCluster() {
  const heldLocks = new Map<string, number>();
  const ops: RecordedOp[] = [];
  let nextConnId = 1;

  function makeClient() {
    const connId = nextConnId++;
    const tagFn: any = async (strings: TemplateStringsArray, ...values: unknown[]) => {
      const text = strings.reduce((acc, s, i) => acc + s + (i < values.length ? String(values[i]) : ""), "");
      ops.push({ connId, kind: "sql", text: text.trim() });
      if (text.includes("pg_try_advisory_lock")) {
        const key = String(values[0]);
        if (heldLocks.has(key) && heldLocks.get(key) !== connId) {
          return [{ locked: false }];
        }
        heldLocks.set(key, connId);
        return [{ locked: true }];
      }
      if (text.includes("pg_advisory_unlock")) {
        const key = String(values[0]);
        if (heldLocks.get(key) === connId) {
          heldLocks.delete(key);
          return [{ pg_advisory_unlock: true }];
        }
        return [{ pg_advisory_unlock: false }];
      }
      return [];
    };
    tagFn.unsafe = async (query: string) => {
      ops.push({ connId, kind: "unsafe", text: query.trim() });
      return [];
    };
    tagFn.release = () => {};
    tagFn.end = async () => {};
    tagFn.reserve = async () => tagFn;
    tagFn.options = { parsers: {}, serializers: {} };
    return { client: tagFn, connId };
  }

  return { makeClient, heldLocks, ops };
}

test("DB-03: runMigrationsLocked holds advisory lock and timeouts on the executing connection and serializes concurrent runners", async () => {
  const cluster = createFakePostgresCluster();
  const c1 = cluster.makeClient();
  const c2 = cluster.makeClient();

  let releaseFirstMigration!: () => void;
  const firstInFlight = new Promise<void>((resolve) => {
    releaseFirstMigration = resolve;
  });
  let firstStarted!: () => void;
  const waitFirstStarted = new Promise<void>((resolve) => {
    firstStarted = resolve;
  });

  const runner1 = runMigrationsLocked({
    client: c1.client,
    advisoryLockKey: DEFAULT_ADVISORY_LOCK_KEY,
    lockTimeoutMs: 12_000,
    statementTimeoutMs: 180_000,
    migrateFn: async () => {
      cluster.ops.push({ connId: c1.connId, kind: "migrate", text: "drizzle.migrate" });
      assert.equal(
        cluster.heldLocks.get(DEFAULT_ADVISORY_LOCK_KEY.toString()),
        c1.connId,
        "advisory lock must be held on the exact executing connection during migrate()",
      );
      firstStarted();
      await firstInFlight;
    },
  });

  await waitFirstStarted;

  // Concurrent runner 2 MUST fail closed while runner 1 holds the lock.
  let runner2Migrated = false;
  await assert.rejects(
    runMigrationsLocked({
      client: c2.client,
      advisoryLockKey: DEFAULT_ADVISORY_LOCK_KEY,
      migrateFn: async () => {
        runner2Migrated = true;
      },
    }),
    /holds advisory lock 4242042042/,
  );
  assert.equal(runner2Migrated, false, "second runner must never start migrate() while lock is held");

  // Finish runner 1 -> lock released -> runner 2 can now succeed.
  releaseFirstMigration();
  await runner1;
  assert.equal(cluster.heldLocks.size, 0, "advisory lock must be released after migration completes");

  const c1Ops = cluster.ops.filter((o) => o.connId === c1.connId).map((o) => o.text);
  const lockIdx = c1Ops.findIndex((t) => t.includes("pg_try_advisory_lock"));
  const lockTimeoutIdx = c1Ops.findIndex((t) => t === "SET lock_timeout = '12000ms'");
  const stmtTimeoutIdx = c1Ops.findIndex((t) => t === "SET statement_timeout = '180000ms'");
  const migrateIdx = c1Ops.findIndex((t) => t === "drizzle.migrate");
  const unlockIdx = c1Ops.findIndex((t) => t.includes("pg_advisory_unlock"));

  assert.ok(lockIdx >= 0 && lockTimeoutIdx > lockIdx && stmtTimeoutIdx > lockIdx);
  assert.ok(migrateIdx > lockTimeoutIdx && migrateIdx > stmtTimeoutIdx);
  assert.ok(unlockIdx > migrateIdx);
});

test("DB-03: runMigrationsLocked releases advisory lock even when migration fails", async () => {
  const cluster = createFakePostgresCluster();
  const c1 = cluster.makeClient();

  await assert.rejects(
    runMigrationsLocked({
      client: c1.client,
      advisoryLockKey: 9999n,
      migrateFn: async () => {
        throw new Error("boom during DDL");
      },
    }),
    /boom during DDL/,
  );
  assert.equal(cluster.heldLocks.size, 0, "advisory lock must be released in finally on failure");
});

test("DB-03: readJournalTableReadOnly never emits DDL when drizzle.__drizzle_migrations is missing", async () => {
  const queries: string[] = [];
  const fakeSql: any = async (strings: TemplateStringsArray) => {
    const text = strings.join("?").trim();
    queries.push(text);
    if (text.includes("to_regclass")) return [{ exists: false }];
    throw new Error("should not query missing table");
  };

  const result = await readJournalTableReadOnly(fakeSql);
  assert.deepEqual(result, { tableExists: false, rows: [], maxDb: null });
  assert.equal(queries.length, 1);
  assert.ok(queries.every((q) => !/\b(CREATE|ALTER|DROP|INSERT|UPDATE|DELETE)\b/i.test(q)));
});

test("DB-03: evaluateExpectClean catches missing table, pending entries, hash drift, and missing schema objects", () => {
  const entries = [
    { tag: "0001_init", when: 100, hash: "hash-a" },
    { tag: "0002_next", when: 200, hash: "hash-b" },
  ];

  // Clean state
  const clean = evaluateExpectClean({
    tableExists: true,
    entries,
    maxDb: 200,
    unmatched: unmatchedRows(
      [
        { created_at: "100", hash: "hash-a" },
        { created_at: "200", hash: "hash-b" },
      ],
      entries,
    ),
    classified: [
      { tag: "0001_init", missing: [] },
      { tag: "0002_next", missing: [] },
    ],
  });
  assert.equal(clean.clean, true);

  // Hash drift (bookkeeping hash differs from repo SQL file)
  const hashDrift = evaluateExpectClean({
    tableExists: true,
    entries,
    maxDb: 200,
    unmatched: unmatchedRows(
      [
        { created_at: "100", hash: "hash-a" },
        { created_at: "200", hash: "tampered-hash" },
      ],
      entries,
    ),
    classified: [
      { tag: "0001_init", missing: [] },
      { tag: "0002_next", missing: [] },
    ],
  });
  assert.equal(hashDrift.clean, false);
  assert.equal(hashDrift.hashMismatches.length, 1);
  assert.match(hashDrift.reasons.join(" "), /hash/i);

  // Missing schema object even though head matches
  const objectDrift = evaluateExpectClean({
    tableExists: true,
    entries,
    maxDb: 200,
    unmatched: [],
    classified: [
      { tag: "0001_init", missing: [] },
      { tag: "0002_next", missing: ["index idx_retention_policies_global_class"] },
    ],
  });
  assert.equal(objectDrift.clean, false);
  assert.equal(objectDrift.missingObjects.length, 1);
  assert.match(objectDrift.reasons.join(" "), /missing schema objects/i);

  // Missing table
  const missingTable = evaluateExpectClean({
    tableExists: false,
    entries,
    maxDb: null,
    unmatched: [],
    classified: [],
  });
  assert.equal(missingTable.clean, false);
  assert.match(missingTable.reasons.join(" "), /does not exist/i);
});

test("DB-03: migration-preflight.sh passes lock/timeout env vars to MIGRATION_CMD", () => {
  const preflight = fs.readFileSync(
    path.resolve(import.meta.dirname, "../../../../scripts/migrations/migration-preflight.sh"),
    "utf8",
  );
  assert.match(preflight, /ADVISORY_LOCK_KEY="\$\{ADVISORY_LOCK_KEY\}"[\s\S]*run_cmd "migrate \(forward-only\)"/);
  assert.match(preflight, /STATEMENT_TIMEOUT_MS="\$\{STATEMENT_TIMEOUT_MS\}"[\s\S]*run_cmd "migrate \(forward-only\)"/);
  assert.match(preflight, /LOCK_TIMEOUT_MS="\$\{LOCK_TIMEOUT_MS\}"[\s\S]*run_cmd "migrate \(forward-only\)"/);
});
