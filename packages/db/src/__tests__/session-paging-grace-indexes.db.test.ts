/**
 * Migration 0410 (D1 + D14) against REAL Postgres.
 *
 * Pinned guarantees:
 *   immutable  lesson_sessions.started_at is timestamp WITHOUT time zone and
 *              date_trunc(text, timestamp) is IMMUTABLE, so the expression
 *              index exists and does not depend on the session TimeZone;
 *   paging     the family sessions page (services/family-svc
 *              src/routes/reports-recs.ts, lib/session-page.ts), first page
 *              and cursor page, is an index scan on
 *              lesson_sessions_learner_started_ms_id_idx with no Sort node:
 *              the cursor row comparison is an index condition;
 *   grace      the add-on grace-expiry read (billing-svc
 *              jobs/addon-grace-expiry.ts) is served by the partial
 *              tutor_subs_grace_expiry_idx;
 *   down       the down file drops both and the paging plan falls back to a
 *              Sort (what the database had before 0410).
 *
 * The queries are built with drizzle from the package schema, with the same
 * expressions the route emits. Every case runs in a rolled-back transaction
 * with sequential scans disabled (the tables may be empty, so the planner
 * would otherwise prefer a scan whatever indexes exist).
 *
 * Needs a MIGRATED database: AIVO_TEST_DATABASE_URL first, then DATABASE_URL.
 * Skips with neither on ordinary runs; under AIVO_REQUIRE_DB_CERTIFICATION=1 a
 * missing database FAILS instead of skipping.
 */
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import postgres, { type Sql, type TransactionSql } from "postgres";
import { and, desc, eq, isNotNull, lte, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import { lessonSessions } from "../schema/learning.js";
import { tutorSubscriptions } from "../schema/billing.js";

const url = process.env.AIVO_TEST_DATABASE_URL || process.env.DATABASE_URL;
if (!url && process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1") {
  throw new Error(
    "AIVO_REQUIRE_DB_CERTIFICATION=1 but neither AIVO_TEST_DATABASE_URL nor DATABASE_URL is set — the 0410 index suite must execute, not skip",
  );
}

const DB_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const DOWN = readFileSync(
  path.join(DB_ROOT, "drizzle/down/0410_session_paging_grace_expiry_indexes.down.sql"),
  "utf8",
);
const PAGING_INDEX = "lesson_sessions_learner_started_ms_id_idx";
const GRACE_INDEX = "tutor_subs_grace_expiry_idx";

const builder = drizzle.mock();

/** The route's query (reports-recs.ts GET .../sessions), rendered to SQL + params. */
function sessionsPageQuery(learnerId: string, cursor: { before: Date; beforeId: string } | null) {
  const startedMs = sql`date_trunc('milliseconds', ${lessonSessions.startedAt})`;
  const olderThanCursor = cursor
    ? sql`(${startedMs}, ${lessonSessions.id}) < (${cursor.before.toISOString()}::timestamp, ${cursor.beforeId}::uuid)`
    : undefined;
  const q = builder
    .select()
    .from(lessonSessions)
    .where(and(eq(lessonSessions.learnerId, learnerId), olderThanCursor))
    .orderBy(sql`${startedMs} desc`, desc(lessonSessions.id))
    .limit(20);
  return q.toSQL();
}

/**
 * The job's candidate read (addon-grace-expiry.ts graceEndedWhere), built as
 * the job builds it: the status is a BOUND parameter, not a literal. An
 * unnamed statement with parameters is planned with their values (a custom
 * plan), which is how the job's read reaches the database, so the partial
 * index must match with the parameter.
 */
function graceQuery(now: Date) {
  const q = builder
    .selectDistinct({ tenantId: tutorSubscriptions.tenantId })
    .from(tutorSubscriptions)
    .where(
      and(
        eq(tutorSubscriptions.status, "grace_period"),
        isNotNull(tutorSubscriptions.graceEndsAt),
        lte(tutorSubscriptions.graceEndsAt, now),
      ),
    );
  return q.toSQL();
}

const ROLLBACK = new Error("rollback (test)");
async function rolledBack(db: Sql, fn: (tx: TransactionSql) => Promise<void>): Promise<void> {
  try {
    await db.begin(async (tx) => {
      await fn(tx);
      throw ROLLBACK;
    });
  } catch (err) {
    if (err !== ROLLBACK) throw err;
  }
}

async function plan(tx: TransactionSql, q: { sql: string; params: unknown[] }): Promise<string> {
  await tx.unsafe("SET LOCAL enable_seqscan = off");
  const rows = await tx.unsafe(`EXPLAIN (COSTS OFF) ${q.sql}`, q.params as never[]);
  return rows.map((r: Record<string, string>) => r["QUERY PLAN"]).join("\n");
}

describe.skipIf(!url)("0410 session paging + grace expiry indexes (real Postgres)", () => {
  let db: Sql;
  beforeAll(() => {
    db = postgres(url!, { max: 1, onnotice: () => {} });
  });
  afterAll(async () => {
    await db?.end({ timeout: 5 });
  });

  it("indexes an IMMUTABLE expression on a timestamp-without-time-zone column", async () => {
    const [col] = await db`
      SELECT data_type FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = 'lesson_sessions' AND column_name = 'started_at'`;
    expect(col.data_type).toBe("timestamp without time zone");
    const [fn] = await db`
      SELECT provolatile FROM pg_proc
      WHERE oid = 'date_trunc(text, timestamp without time zone)'::regprocedure`;
    expect(fn.provolatile).toBe("i");
    const defs = await db`
      SELECT indexname, indexdef FROM pg_indexes
      WHERE indexname IN (${PAGING_INDEX}, ${GRACE_INDEX}) ORDER BY indexname`;
    expect(defs.map((d) => d.indexname)).toEqual([PAGING_INDEX, GRACE_INDEX]);
    expect(defs[0].indexdef).toContain("(learner_id, date_trunc('milliseconds'::text, started_at) DESC, id DESC)");
    expect(defs[1].indexdef).toContain("(grace_ends_at) WHERE ((status)::text = 'grace_period'::text)");
  });

  it("serves the first sessions page and a cursor page from the index without a Sort", async () => {
    await rolledBack(db, async (tx) => {
      // A non-UTC session TimeZone must not matter (the expression is immutable).
      await tx.unsafe("SET LOCAL TimeZone = 'America/Los_Angeles'");
      const first = await plan(tx, sessionsPageQuery(randomUUID(), null));
      expect(first).toContain(`Index Scan using ${PAGING_INDEX}`);
      expect(first).not.toMatch(/\bSort\b/);
      const next = await plan(
        tx,
        sessionsPageQuery(randomUUID(), { before: new Date("2026-11-01T12:00:00.123Z"), beforeId: randomUUID() }),
      );
      expect(next).toContain(`Index Scan using ${PAGING_INDEX}`);
      expect(next).toMatch(/Index Cond: .*ROW\(date_trunc\('milliseconds'::text, .*started_at\), .*id\) < ROW\(/);
      expect(next).not.toMatch(/\bSort\b/);
    });
  });

  it("serves the grace-expiry read from the partial index", async () => {
    await rolledBack(db, async (tx) => {
      const read = graceQuery(new Date());
      expect(read.params).toContain("grace_period"); // bound, as the job sends it
      expect(await plan(tx, read)).toContain(GRACE_INDEX);
    });
  });

  it("down drops both indexes and the page goes back to sorting", async () => {
    await rolledBack(db, async (tx) => {
      await tx.unsafe(DOWN);
      const [{ n }] = await tx`
        SELECT count(*)::int AS n FROM pg_class WHERE relname IN (${PAGING_INDEX}, ${GRACE_INDEX})`;
      expect(n).toBe(0);
      expect(await plan(tx, sessionsPageQuery(randomUUID(), null))).toMatch(/\bSort\b/);
      expect(await plan(tx, graceQuery(new Date()))).not.toContain(GRACE_INDEX);
    });
  });
});
