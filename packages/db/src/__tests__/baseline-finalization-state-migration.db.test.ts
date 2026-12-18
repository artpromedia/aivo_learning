/**
 * Migration 0394 (discovery run: durable awaiting-finalization state, one
 * unfinished run per learner, consent gate) against REAL Postgres.
 *
 * Pinned guarantees:
 *   forward   the legacy mapping is DETERMINISTIC and fully recorded:
 *               - a server-scored run left 'completed' with no finalized_at
 *                 becomes 'awaiting_finalization';
 *               - of several unfinished runs the learner's most recently
 *                 active one stays (migration 0297's rule) and the others
 *                 become 'abandoned';
 *               - a completed run that a LATER-COMPLETED finalized run
 *                 superseded becomes 'abandoned' (finalizing it would write
 *                 older evidence over a newer revision) — but a finalized
 *                 run whose own completion is EARLIER supersedes nothing;
 *               - a client-authoritative completion (no pinned bank) and
 *                 the sessions of a learner under an erasure fence are left
 *                 exactly as they are;
 *               - every changed row is in
 *                 adaptive_baseline_session_state_reconciliations with its
 *                 previous status, the kept run, the reason and the source;
 *             afterwards the unique index — under its ORIGINAL name — refuses
 *             a second unfinished run, the status / hold / assent / outcome
 *             vocabularies are enforced, and a consent change for
 *             child_data_collection takes the learner's consent gate lock
 *             (another purpose does not).
 *   down      every awaiting run goes back to 'completed' — including a
 *             fenced learner's, since varchar(16) cannot hold the new value —
 *             abandoned runs are NOT re-opened, the 0297 index and column
 *             width return, the trigger and the new columns are gone, and the
 *             ledger is named for export.
 *   round     down then forward again restores the 0394 state.
 *
 * Every case runs inside a transaction that is rolled back, so the suite
 * leaves no rows and no schema change behind.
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
import { getTableConfig } from "drizzle-orm/pg-core";
import postgres, { type Sql, type TransactionSql } from "postgres";
import { splitSqlStatements } from "../sql-statements.js";
import {
  adaptiveBaselineSessions,
  BASELINE_ASSESSMENT_CAPABILITIES,
  BASELINE_COLLECTION_HOLD_REASONS,
  BASELINE_FINALIZE_OUTCOMES,
  BASELINE_SESSION_STATUSES,
  BASELINE_UNFINISHED_STATUSES,
} from "../schema/assessments.js";

const url = process.env.AIVO_TEST_DATABASE_URL || process.env.DATABASE_URL;
if (!url && process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1") {
  throw new Error(
    "AIVO_REQUIRE_DB_CERTIFICATION=1 but neither AIVO_TEST_DATABASE_URL nor DATABASE_URL is set — the 0394 migration suite must execute, not skip",
  );
}

const DB_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (rel: string) => readFileSync(path.join(DB_ROOT, rel), "utf8");
const TAG = "0394_baseline_finalization_state";
const INDEX = "adaptive_baseline_sessions_one_in_progress_uq";
const SERVER_SCORED = { bankRef: { bankId: "baseline-core", bankVersion: "v2.0.0", itemPoolSnapshotHash: "sha256:x" }, run: {} };
const CLIENT_AUTHORITATIVE = { theta: 0, infoSum: 0, administered: [] };

const ROLLBACK = new Error("rollback (test)");
async function rolledBack(sql: Sql, fn: (tx: TransactionSql) => Promise<void>): Promise<void> {
  try {
    await sql.begin(async (tx) => {
      // These transactions take ACCESS EXCLUSIVE locks on tables that hang off
      // tenants, users and learners (adaptive_baseline_sessions,
      // baseline_requirement_sets, consents, privacy_erasure_fences). A
      // parallel suite deleting a user or tenant holds the parent, then
      // cascades into those tables, so the two deadlocked (CI 50351298420,
      // migration-cycle). Lock the parents first, in the order the sibling
      // suites use: a delete then finishes before this starts, or waits.
      await tx`LOCK TABLE tenants, users, learners IN SHARE ROW EXCLUSIVE MODE`;
      await fn(tx);
      throw ROLLBACK;
    });
  } catch (err) {
    if (err !== ROLLBACK) throw err;
  }
}

async function pgError(
  tx: TransactionSql,
  fn: (sp: TransactionSql) => Promise<unknown>,
): Promise<{ code: string; message: string; constraint_name?: string }> {
  try {
    await tx.savepoint(async (sp) => {
      await fn(sp);
    });
  } catch (err) {
    return err as { code: string; message: string; constraint_name?: string };
  }
  throw new Error("expected the statement to be refused by the database");
}

interface Who {
  tenantId: string;
  learnerId: string;
}

async function seedLearner(tx: TransactionSql): Promise<Who> {
  const [tenant] = await tx`INSERT INTO tenants (name) VALUES (${`mig-0394-${randomUUID()}`}) RETURNING id`;
  const [parent] = await tx`INSERT INTO users (tenant_id, name, role) VALUES (${tenant.id}, 'Parent', 'PARENT') RETURNING id`;
  const [kid] = await tx`INSERT INTO users (tenant_id, name, role) VALUES (${tenant.id}, 'Kid', 'LEARNER') RETURNING id`;
  const [learner] = await tx`
    INSERT INTO learners (tenant_id, user_id, parent_id, name) VALUES (${tenant.id}, ${kid.id}, ${parent.id}, 'Kid')
    RETURNING id`;
  return { tenantId: tenant.id, learnerId: learner.id };
}

/** A session row as a pre-0394 image left it. `at` is its last activity (updated_at). */
async function insertSession(
  tx: TransactionSql,
  who: Who,
  fields: {
    status: string;
    at: string;
    state?: Record<string, unknown>;
    completedAt?: string | null;
    finalizedAt?: string | null;
  },
): Promise<string> {
  const [row] = await tx`
    INSERT INTO adaptive_baseline_sessions
      (tenant_id, learner_id, status, state, started_at, updated_at, completed_at, finalized_at)
    VALUES
      (${who.tenantId}, ${who.learnerId}, ${fields.status}, ${tx.json((fields.state ?? SERVER_SCORED) as any)},
       ${fields.at}, ${fields.at}, ${fields.completedAt ?? null}, ${fields.finalizedAt ?? null})
    RETURNING id`;
  return row.id;
}

/** Put a learner under an erasure fence (no running job holds its lease). */
async function fence(tx: TransactionSql, who: Who): Promise<void> {
  await tx`INSERT INTO privacy_erasure_fences (tenant_id, subject_id, job_id) VALUES (${who.tenantId}, ${who.learnerId}, ${randomUUID()})`;
}

// `status::text`: the column's width changes inside the down/forward round
// trip, and a prepared statement may not change its result type.
const statusOf = async (tx: TransactionSql, ids: string[]) =>
  Object.fromEntries(
    (await tx`SELECT id, status::text AS status FROM adaptive_baseline_sessions WHERE id IN ${tx(ids)}`).map((r) => [r.id, r.status]),
  );

describe("migration 0394 — files and schema declarations", () => {
  const journal = JSON.parse(read("drizzle/meta/_journal.json")) as { entries: Array<{ idx: number; tag: string; when: number }> };

  it("is journaled last-but-in-order with a strictly increasing `when`, and has a down file", () => {
    const at = journal.entries.findIndex((e) => e.tag === TAG);
    expect(at).toBeGreaterThan(0);
    expect(journal.entries[at].idx).toBe(394);
    expect(journal.entries[at - 1].tag).toBe("0393_studio_practice_review_kinds");
    expect(journal.entries[at].when).toBeGreaterThan(journal.entries[at - 1].when);
    expect(read(`drizzle/down/${TAG}.down.sql`)).toMatch(/DOWN migration for journaled migration 0394_baseline_finalization_state/);
  });

  it("the down keeps abandoned runs abandoned, names the ledger for export, and exports what it destroys", () => {
    const down = read(`drizzle/down/${TAG}.down.sql`);
    expect(down).toMatch(/^-- IRREVERSIBLE: .*Restore path: .*adaptive_baseline_session_state_reconciliations/m);
    expect(down).not.toMatch(/SET\s+"?status"?\s*=\s*'in_progress'/i);
    const exportsList = JSON.parse(read("drizzle/down/destructive-exports.json"))[TAG] as Array<{ table: string }>;
    expect(exportsList.map((e) => e.table).sort()).toEqual([
      "adaptive_baseline_session_state_reconciliations",
      "adaptive_baseline_sessions",
      "baseline_generated_items",
      "baseline_requirement_sets",
    ]);
  });

  it("the forward migration keeps the index NAME (an image built before 0394 recognises the violation by it)", () => {
    const forward = read(`drizzle/${TAG}.sql`);
    expect(forward).toMatch(new RegExp(`DROP INDEX IF EXISTS "${INDEX}"`));
    expect(forward).toMatch(new RegExp(`CREATE UNIQUE INDEX IF NOT EXISTS "${INDEX}"[\\s\\S]*'in_progress', 'awaiting_finalization'`));
    expect(forward).toMatch(/APP ROLLBACK UNSAFE/);
  });

  it("the Drizzle schema declares the widened index and the vocabularies the checks enforce", () => {
    const cfg = getTableConfig(adaptiveBaselineSessions);
    expect(cfg.indexes.map((i) => i.config.name)).toEqual(
      expect.arrayContaining([INDEX, "adaptive_baseline_sessions_awaiting_finalization_idx"]),
    );
    expect([...BASELINE_SESSION_STATUSES]).toEqual(["in_progress", "awaiting_finalization", "completed", "abandoned"]);
    expect([...BASELINE_UNFINISHED_STATUSES]).toEqual(["in_progress", "awaiting_finalization"]);
    const forward = read(`drizzle/${TAG}.sql`);
    for (const value of [
      ...BASELINE_SESSION_STATUSES,
      ...BASELINE_FINALIZE_OUTCOMES,
      ...BASELINE_COLLECTION_HOLD_REASONS,
      ...BASELINE_ASSESSMENT_CAPABILITIES,
    ]) {
      expect(forward, value).toContain(`'${value}'`);
    }
  });
});

describe.runIf(!!url)("migration 0394 (live Postgres)", () => {
  let sql: Sql;
  const forward = splitSqlStatements(read(`drizzle/${TAG}.sql`));
  const down = splitSqlStatements(read(`drizzle/down/${TAG}.down.sql`));

  beforeAll(() => {
    sql = postgres(url!, { max: 2, onnotice: () => {} });
  });

  afterAll(async () => {
    await sql?.end({ timeout: 2 });
  });

  /** The pre-0394 state, inside this transaction only: the 0297 index and no fence FKs. */
  async function pre0394(tx: TransactionSql): Promise<void> {
    await tx.unsafe(`DROP INDEX ${INDEX}`);
    await tx`CREATE UNIQUE INDEX ${tx(INDEX)} ON adaptive_baseline_sessions (learner_id) WHERE status = 'in_progress'`;
    // The fence rows of this suite reference no real erasure job.
    await tx`ALTER TABLE privacy_erasure_fences DROP CONSTRAINT privacy_erasure_fences_job_id_fkey`;
  }

  it("forward: the legacy mapping is deterministic, leaves finished and fenced runs alone, and records every change", async () => {
    await rolledBack(sql, async (tx) => {
      await pre0394(tx);
      const a = await seedLearner(tx); // one completed-unfinalized run
      const b = await seedLearner(tx); // older completed-unfinalized + newer in-progress
      const c = await seedLearner(tx); // older in-progress + newer completed-unfinalized
      const d = await seedLearner(tx); // completed-unfinalized superseded by a later-completed finalized run
      const e = await seedLearner(tx); // completed-unfinalized NEWER than the finalized run's own completion
      const f = await seedLearner(tx); // a client-authoritative completion
      const g = await seedLearner(tx); // two completed-unfinalized runs
      const h = await seedLearner(tx); // under an erasure fence

      const aRun = await insertSession(tx, a, { status: "completed", at: "2026-09-01T10:00:00Z", completedAt: "2026-09-01T10:00:00Z" });
      const bDone = await insertSession(tx, b, { status: "completed", at: "2026-09-01T10:00:00Z", completedAt: "2026-09-01T10:00:00Z" });
      const bLive = await insertSession(tx, b, { status: "in_progress", at: "2026-09-02T10:00:00Z" });
      const cLive = await insertSession(tx, c, { status: "in_progress", at: "2026-09-01T10:00:00Z" });
      const cDone = await insertSession(tx, c, { status: "completed", at: "2026-09-02T10:00:00Z", completedAt: "2026-09-02T10:00:00Z" });
      const dStale = await insertSession(tx, d, { status: "completed", at: "2026-09-01T10:00:00Z", completedAt: "2026-09-01T10:00:00Z" });
      const dFinal = await insertSession(tx, d, {
        status: "completed",
        at: "2026-09-03T10:00:00Z",
        completedAt: "2026-09-03T10:00:00Z",
        finalizedAt: "2026-09-03T10:05:00Z",
      });
      const eNewer = await insertSession(tx, e, { status: "completed", at: "2026-09-05T10:00:00Z", completedAt: "2026-09-05T10:00:00Z" });
      // Completed FIRST, finalized LATE (a reconciliation retry): its evidence is older than eNewer's.
      const eFinal = await insertSession(tx, e, {
        status: "completed",
        at: "2026-09-06T10:00:00Z",
        completedAt: "2026-09-01T10:00:00Z",
        finalizedAt: "2026-09-06T10:00:00Z",
      });
      const fLegacy = await insertSession(tx, f, {
        status: "completed",
        at: "2026-09-01T10:00:00Z",
        completedAt: "2026-09-01T10:00:00Z",
        state: CLIENT_AUTHORITATIVE,
      });
      const gOld = await insertSession(tx, g, { status: "completed", at: "2026-09-01T10:00:00Z", completedAt: "2026-09-01T10:00:00Z" });
      const gNew = await insertSession(tx, g, { status: "completed", at: "2026-09-02T10:00:00Z", completedAt: "2026-09-02T10:00:00Z" });
      const hRun = await insertSession(tx, h, { status: "completed", at: "2026-09-01T10:00:00Z", completedAt: "2026-09-01T10:00:00Z" });
      await fence(tx, h);

      for (const statement of forward) await tx.unsafe(statement);

      const all = [aRun, bDone, bLive, cLive, cDone, dStale, dFinal, eNewer, eFinal, fLegacy, gOld, gNew, hRun];
      expect(await statusOf(tx, all)).toEqual({
        [aRun]: "awaiting_finalization",
        [bDone]: "abandoned",
        [bLive]: "in_progress",
        [cLive]: "abandoned",
        [cDone]: "awaiting_finalization",
        [dStale]: "abandoned",
        [dFinal]: "completed",
        [eNewer]: "awaiting_finalization",
        [eFinal]: "completed",
        [fLegacy]: "completed",
        [gOld]: "abandoned",
        [gNew]: "awaiting_finalization",
        [hRun]: "completed",
      });

      const ledger = await tx`
        SELECT session_id, kept_session_id, previous_status, new_status, reason, source, previous_updated_at
          FROM adaptive_baseline_session_state_reconciliations
         WHERE learner_id IN ${tx([a, b, c, d, e, f, g, h].map((w) => w.learnerId))}`;
      const entries = Object.fromEntries(ledger.map((r) => [r.session_id, r]));
      expect(Object.keys(entries).sort()).toEqual([aRun, bDone, cLive, cDone, dStale, eNewer, gOld, gNew].sort());
      const entry = (id: string) => [entries[id].previous_status, entries[id].new_status, entries[id].reason, entries[id].kept_session_id];
      expect(entry(aRun)).toEqual(["completed", "awaiting_finalization", "responses_complete_unfinalized", aRun]);
      expect(entry(bDone)).toEqual(["completed", "abandoned", "older_unfinished_run", bLive]);
      expect(entry(cLive)).toEqual(["in_progress", "abandoned", "older_unfinished_run", cDone]);
      expect(entry(cDone)).toEqual(["completed", "awaiting_finalization", "responses_complete_unfinalized", cDone]);
      // A finalized run superseded it: no unfinished run was kept for the learner.
      expect(entry(dStale)).toEqual(["completed", "abandoned", "superseded_by_finalized_run", null]);
      expect(entry(eNewer)).toEqual(["completed", "awaiting_finalization", "responses_complete_unfinalized", eNewer]);
      expect(entry(gOld)).toEqual(["completed", "abandoned", "older_unfinished_run", gNew]);
      expect(entry(gNew)).toEqual(["completed", "awaiting_finalization", "responses_complete_unfinalized", gNew]);
      expect(ledger.every((r) => r.source === "migration_0394")).toBe(true);
      expect(entries[bDone].previous_updated_at.toISOString()).toBe("2026-09-01T10:00:00.000Z");

      // One unfinished run per learner, under the ORIGINAL index name.
      for (const who of [a, b, c, e, g]) {
        const second = await pgError(tx, (sp) => insertSession(sp as TransactionSql, who, { status: "in_progress", at: "2026-09-09T10:00:00Z" }));
        expect(second.code).toBe("23505");
        expect(second.constraint_name).toBe(INDEX);
      }
      // A learner whose only run was abandoned, or finished, may start again.
      await insertSession(tx, d, { status: "in_progress", at: "2026-09-09T10:00:00Z" });
      await insertSession(tx, f, { status: "in_progress", at: "2026-09-09T10:00:00Z" });
    });
  });

  it("forward: the status, hold, assent, outcome and capability vocabularies are enforced by the database", async () => {
    await rolledBack(sql, async (tx) => {
      const who = await seedLearner(tx);
      const id = await insertSession(tx, who, { status: "in_progress", at: "2026-09-01T10:00:00Z" });
      const refused = async (set: Record<string, unknown>, constraint: string) => {
        const err = await pgError(tx, (sp) => sp`UPDATE adaptive_baseline_sessions SET ${sp(set as any)} WHERE id = ${id}`);
        expect(err.code, JSON.stringify(set)).toBe("23514");
        expect(err.constraint_name, JSON.stringify(set)).toBe(constraint);
      };
      await refused({ status: "finalizing" }, "adaptive_baseline_sessions_status_ck");
      await refused({ state_version: -1 }, "adaptive_baseline_sessions_state_version_ck");
      await refused({ last_finalize_outcome: "maybe" }, "adaptive_baseline_sessions_finalize_outcome_ck");
      // A hold has a reason AND a time, or neither.
      await refused({ collection_hold_reason: "guardian_consent_not_effective" }, "adaptive_baseline_sessions_hold_ck");
      await refused({ collection_hold_at: "2026-09-01T10:00:00Z" }, "adaptive_baseline_sessions_hold_ck");
      await refused(
        { collection_hold_reason: "because", collection_hold_at: "2026-09-01T10:00:00Z" },
        "adaptive_baseline_sessions_hold_ck",
      );
      await refused({ started_by_capability: "teacher" }, "adaptive_baseline_sessions_started_capability_ck");
      await refused({ learner_assent_at: "2026-09-01T10:00:00Z" }, "adaptive_baseline_sessions_assent_ck");
      await refused(
        { learner_assent_at: "2026-09-01T10:00:00Z", learner_assent_capability: "caregiver" },
        "adaptive_baseline_sessions_assent_ck",
      );
      // The permitted shapes.
      await tx`UPDATE adaptive_baseline_sessions SET
          status = 'awaiting_finalization', state_version = 3, last_finalize_outcome = 'blocked',
          collection_hold_reason = 'guardian_consent_not_effective', collection_hold_at = now(),
          started_by_capability = 'guardian_facilitator',
          learner_assent_at = now(), learner_assent_capability = 'learner_self'
        WHERE id = ${id}`;

      const policy = await pgError(tx, (sp) => sp`
        INSERT INTO baseline_requirement_sets (tenant_id, learner_id, policy_hash, school_proctoring)
        VALUES (${who.tenantId}, ${who.learnerId}, 'sha256:x', 'sometimes')`);
      expect(policy.constraint_name).toBe("baseline_requirement_sets_school_proctoring_ck");
      const [defaulted] = await tx`
        INSERT INTO baseline_requirement_sets (tenant_id, learner_id, policy_hash)
        VALUES (${who.tenantId}, ${who.learnerId}, 'sha256:x') RETURNING school_proctoring`;
      expect(defaulted.school_proctoring).toBe("not_permitted");
    });
  });

  it("forward: a child_data_collection consent change takes the learner's consent gate lock; another purpose does not", async () => {
    await rolledBack(sql, async (tx) => {
      const who = await seedLearner(tx);
      const gateHeld = async () => {
        const [row] = await tx`
          SELECT count(*)::int AS n FROM pg_locks
           WHERE locktype = 'advisory' AND pid = pg_backend_pid()
             AND classid = hashtext('aivo.baseline_consent_gate')::oid
             AND objid = hashtext(${who.learnerId}::text)::oid`;
        return row.n > 0;
      };
      await tx`
        INSERT INTO consents (tenant_id, subject_id, subject_type, consent_type, granted)
        VALUES (${who.tenantId}, ${who.learnerId}, 'learner', 'ai_personalization', true)`;
      expect(await gateHeld(), "another consent purpose never takes the gate").toBe(false);
      await tx`
        INSERT INTO consents (tenant_id, subject_id, subject_type, consent_type, granted)
        VALUES (${who.tenantId}, ${who.learnerId}, 'learner', 'child_data_collection', true)`;
      expect(await gateHeld(), "a grant takes it").toBe(true);
    });
    await rolledBack(sql, async (tx) => {
      const who = await seedLearner(tx);
      // The grant is written with the trigger off, so the only thing that can
      // take the gate in this transaction is the withdrawal below.
      await tx`ALTER TABLE consents DISABLE TRIGGER aivo_baseline_consent_gate`;
      await tx`
        INSERT INTO consents (tenant_id, subject_id, subject_type, consent_type, granted)
        VALUES (${who.tenantId}, ${who.learnerId}, 'learner', 'child_data_collection', true)`;
      await tx`ALTER TABLE consents ENABLE TRIGGER aivo_baseline_consent_gate`;
      const held = async () =>
        (
          await tx`
            SELECT count(*)::int AS n FROM pg_locks
             WHERE locktype = 'advisory' AND pid = pg_backend_pid()
               AND classid = hashtext('aivo.baseline_consent_gate')::oid
               AND objid = hashtext(${who.learnerId}::text)::oid`
        )[0].n > 0;
      expect(await held()).toBe(false);
      await tx`UPDATE consents SET granted = false, revoked_at = now() WHERE subject_id = ${who.learnerId}`;
      expect(await held(), "a withdrawal takes it").toBe(true);
    });
  });

  it("down: awaiting runs return to 'completed' (a fenced learner's too), abandoned runs stay abandoned, 0297's index and width return; forward again restores 0394", async () => {
    await rolledBack(sql, async (tx) => {
      await tx`ALTER TABLE privacy_erasure_fences DROP CONSTRAINT privacy_erasure_fences_job_id_fkey`;
      const a = await seedLearner(tx);
      const fenced = await seedLearner(tx);
      const awaiting = await insertSession(tx, a, { status: "awaiting_finalization", at: "2026-09-01T10:00:00Z", completedAt: "2026-09-01T10:00:00Z" });
      const abandoned = await insertSession(tx, a, { status: "abandoned", at: "2026-08-01T10:00:00Z" });
      const fencedAwaiting = await insertSession(tx, fenced, { status: "awaiting_finalization", at: "2026-09-01T10:00:00Z" });
      await tx`
        INSERT INTO adaptive_baseline_session_state_reconciliations
          (session_id, tenant_id, learner_id, kept_session_id, previous_status, previous_updated_at, new_status, reason, source)
        VALUES (${abandoned}, ${a.tenantId}, ${a.learnerId}, ${awaiting}, 'completed', now(), 'abandoned', 'older_unfinished_run', 'migration_0394')`;
      await fence(tx, fenced);
      // The fence really does refuse a write to that learner's row.
      const fencedWrite = await pgError(tx, (sp) => sp`UPDATE adaptive_baseline_sessions SET updated_at = now() WHERE id = ${fencedAwaiting}`);
      expect(fencedWrite.message).toMatch(/subject_erasure_fenced/);

      for (const statement of down) await tx.unsafe(statement);

      expect(await statusOf(tx, [awaiting, abandoned, fencedAwaiting])).toEqual({
        [awaiting]: "completed",
        [abandoned]: "abandoned",
        [fencedAwaiting]: "completed",
      });
      const [width] = await tx`
        SELECT character_maximum_length AS n FROM information_schema.columns
         WHERE table_name = 'adaptive_baseline_sessions' AND column_name = 'status'`;
      expect(width.n).toBe(16);
      const [index] = await tx`SELECT indexdef FROM pg_indexes WHERE indexname = ${INDEX}`;
      expect(index.indexdef).toMatch(/WHERE \(\(status\)::text = 'in_progress'::text\)/);
      const gone = await tx`
        SELECT column_name FROM information_schema.columns
         WHERE (table_name = 'adaptive_baseline_sessions' AND column_name IN
                  ('state_version','last_finalize_outcome','last_finalize_at','last_finalize_ref','finalize_attempts',
                   'collection_hold_reason','collection_hold_at','started_by_actor_id','started_by_capability',
                   'learner_assent_at','learner_assent_capability'))
            OR (table_name = 'baseline_generated_items' AND column_name IN
                  ('answered_by_actor_id','answered_capability','answer_operation_id'))
            OR (table_name = 'baseline_requirement_sets' AND column_name = 'school_proctoring')`;
      expect(gone).toEqual([]);
      expect((await tx`SELECT to_regclass('public.adaptive_baseline_session_state_reconciliations') AS t`)[0].t).toBeNull();
      expect(await tx`SELECT 1 FROM pg_trigger WHERE tgname = 'aivo_baseline_consent_gate'`).toEqual([]);
      // The erasure fence is back on: the down switched it off for one statement only.
      const [fenceTrigger] = await tx`
        SELECT tgenabled FROM pg_trigger
         WHERE tgname = 'aivo_privacy_erasure_fence' AND tgrelid = 'adaptive_baseline_sessions'::regclass`;
      expect(fenceTrigger.tgenabled).toBe("O");

      // Forward again: the same deterministic mapping restores the 0394 state.
      for (const statement of forward) await tx.unsafe(statement);
      expect(await statusOf(tx, [awaiting, abandoned, fencedAwaiting])).toEqual({
        [awaiting]: "awaiting_finalization",
        [abandoned]: "abandoned",
        // A fenced learner's run is left exactly as the forward found it.
        [fencedAwaiting]: "completed",
      });
      const [again] = await tx`SELECT indexdef FROM pg_indexes WHERE indexname = ${INDEX}`;
      expect(again.indexdef).toMatch(/awaiting_finalization/);
      const second = await pgError(tx, (sp) => insertSession(sp as TransactionSql, a, { status: "in_progress", at: "2026-09-09T10:00:00Z" }));
      expect(second.constraint_name).toBe(INDEX);
    });
  });
});
