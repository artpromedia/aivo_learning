/**
 * DB-04 (migration 0483): learner_trial_records against REAL Postgres.
 *
 * What the database itself must hold, whatever service writes:
 *   - the TrialRecord contract's closed lists, a non-negative trial index and
 *     latency, a session and a recorder role;
 *   - `evidence_kind` equals the contract's `trialEvidenceKind` for every
 *     source and prompt level, and no writer can set it;
 *   - append-only: no edit; a correction is a new row for the same learner,
 *     session, trial index and source, and a trial is corrected at most once;
 *   - one row per learner, session, source and trial index;
 *   - the learner is in the row's tenant; a learner with trials is not
 *     deleted with them; `app_runtime` sees only its tenant's trials.
 *
 * Needs a migrated database (AIVO_TEST_DATABASE_URL, then DATABASE_URL);
 * skips without one, and fails under AIVO_REQUIRE_DB_CERTIFICATION=1, both
 * when no database is set and when the connecting role cannot act as
 * `app_runtime`.
 */
import { randomUUID } from "node:crypto";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { getTableConfig } from "drizzle-orm/pg-core";
import {
  PROMPT_LEVELS,
  TRIAL_RESPONSES,
  TRIAL_SETTINGS,
  TRIAL_SOURCES,
  trialEvidenceKind,
} from "@aivo/aivo-intelligence-contracts";
import { learnerTrialRecords } from "../schema/index.js";

const url = process.env.AIVO_TEST_DATABASE_URL || process.env.DATABASE_URL;
const strict = process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1";
if (!url && strict) {
  throw new Error(
    "AIVO_REQUIRE_DB_CERTIFICATION=1 but neither AIVO_TEST_DATABASE_URL nor DATABASE_URL is set — the trial-records suite must execute, not skip",
  );
}

const ROLLBACK = new Error("rollback");

interface PgError {
  code?: string;
  message?: string;
  constraint_name?: string;
}

type Trial = Partial<{
  tenantId: string;
  learnerId: string;
  sessionId: string;
  trialIndex: number;
  promptLevel: string;
  response: string;
  latencyMs: number | null;
  setting: string;
  source: string;
  recorderRole: string;
  correctsId: string | null;
}>;

describe.runIf(!!url)("learner trial records (DB-04, live Postgres)", () => {
  let sql: postgres.Sql;
  let canActAsRuntime = false;
  const tenantIds: string[] = [];
  const userIds: string[] = [];
  const learnerIds: string[] = [];
  let tenantA: string;
  let tenantB: string;
  let learnerA: string;
  let learnerA2: string;
  let learnerB: string;
  let adultA: string;

  async function family(tenantName: string) {
    const [tenant] = await sql<{ id: string }[]>`
      INSERT INTO tenants (name, type) VALUES (${tenantName}, 'B2C_FAMILY') RETURNING id`;
    tenantIds.push(tenant!.id);
    const [parent] = await sql<{ id: string }[]>`
      INSERT INTO users (tenant_id, email, name, role)
      VALUES (${tenant!.id}, ${`p-${randomUUID()}@example.test`}, 'Parent', 'PARENT') RETURNING id`;
    userIds.push(parent!.id);
    const learners: string[] = [];
    for (let i = 0; i < 2; i += 1) {
      const [child] = await sql<{ id: string }[]>`
        INSERT INTO users (tenant_id, email, name, role)
        VALUES (${tenant!.id}, ${`l-${randomUUID()}@example.test`}, 'Learner', 'LEARNER') RETURNING id`;
      userIds.push(child!.id);
      const [learner] = await sql<{ id: string }[]>`
        INSERT INTO learners (tenant_id, user_id, parent_id, name)
        VALUES (${tenant!.id}, ${child!.id}, ${parent!.id}, 'Learner') RETURNING id`;
      learnerIds.push(learner!.id);
      learners.push(learner!.id);
    }
    return { tenantId: tenant!.id, learners, parentId: parent!.id };
  }

  async function rolledBack(body: (tx: postgres.TransactionSql) => Promise<void>) {
    await expect(
      sql.begin(async (tx) => {
        await body(tx);
        throw ROLLBACK;
      }),
    ).rejects.toBe(ROLLBACK);
  }

  async function refused(tx: postgres.TransactionSql, body: (sp: postgres.TransactionSql) => Promise<unknown>): Promise<PgError> {
    try {
      await tx.savepoint(body);
    } catch (err) {
      return err as PgError;
    }
    throw new Error("expected the statement to be refused");
  }

  async function trial(tx: postgres.TransactionSql, f: Trial = {}): Promise<{ id: string; evidence_kind: string }> {
    const [row] = await tx<{ id: string; evidence_kind: string }[]>`
      INSERT INTO learner_trial_records
        (tenant_id, learner_id, session_id, trial_index, prompt_level, response, latency_ms, setting, source,
         recorder_role, recorded_by, recorded_at, corrects_id)
      VALUES (
        ${f.tenantId ?? tenantA}, ${f.learnerId ?? learnerA}, ${f.sessionId ?? "session-1"}, ${f.trialIndex ?? 0},
        ${f.promptLevel ?? "independent"}, ${f.response ?? "correct"}, ${f.latencyMs === undefined ? 1200 : f.latencyMs},
        ${f.setting ?? "school"}, ${f.source ?? "learner_response"}, ${f.recorderRole ?? "teacher"}, ${adultA}, now(),
        ${f.correctsId ?? null}
      ) RETURNING id, evidence_kind`;
    return row!;
  }

  beforeAll(async () => {
    sql = postgres(url!, { max: 1, onnotice: () => {} });
    const [{ member }] = await sql<{ member: boolean }[]>`
      SELECT pg_has_role(current_user, 'app_runtime', 'MEMBER') AS member`;
    canActAsRuntime = member;
    if (!canActAsRuntime && strict) {
      throw new Error(
        "AIVO_REQUIRE_DB_CERTIFICATION=1 but the connecting role cannot SET ROLE app_runtime — the RLS cases must execute, not skip",
      );
    }
    const a = await family(`trials-a-${randomUUID()}`);
    const b = await family(`trials-b-${randomUUID()}`);
    tenantA = a.tenantId;
    [learnerA, learnerA2] = a.learners as [string, string];
    adultA = a.parentId;
    tenantB = b.tenantId;
    learnerB = b.learners[0]!;
  });

  afterAll(async () => {
    if (!sql) return;
    if (learnerIds.length > 0) {
      // Corrections first: the self-reference has no ON DELETE action.
      await sql`DELETE FROM learner_trial_records WHERE learner_id IN ${sql(learnerIds)} AND corrects_id IS NOT NULL`;
      await sql`DELETE FROM learner_trial_records WHERE learner_id IN ${sql(learnerIds)}`;
      await sql`DELETE FROM learners WHERE id IN ${sql(learnerIds)}`;
    }
    if (userIds.length > 0) await sql`DELETE FROM users WHERE id IN ${sql(userIds)}`;
    if (tenantIds.length > 0) await sql`DELETE FROM tenants WHERE id IN ${sql(tenantIds)}`;
    await sql.end({ timeout: 5 });
  });

  it("matches the Drizzle schema and the contract's lists", async () => {
    const cols = await sql<{ column_name: string }[]>`
      SELECT column_name FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'learner_trial_records' ORDER BY ordinal_position`;
    expect(cols.map((c) => c.column_name)).toEqual(getTableConfig(learnerTrialRecords).columns.map((c) => c.name));
    const checks = await sql<{ conname: string; def: string }[]>`
      SELECT conname, pg_get_constraintdef(oid) AS def FROM pg_constraint
       WHERE conrelid = 'learner_trial_records'::regclass AND contype = 'c'`;
    const listIn = (name: string) =>
      [...checks.find((c) => c.conname === name)!.def.matchAll(/'([a-z_]+)'::/g)].map((m) => m[1]).sort();
    expect(listIn("chk_learner_trial_records_prompt_level")).toEqual([...PROMPT_LEVELS].sort());
    expect(listIn("chk_learner_trial_records_response")).toEqual([...TRIAL_RESPONSES].sort());
    expect(listIn("chk_learner_trial_records_setting")).toEqual([...TRIAL_SETTINGS].sort());
    expect(listIn("chk_learner_trial_records_source")).toEqual([...TRIAL_SOURCES].sort());
  });

  it("computes evidence_kind exactly as the contract's trialEvidenceKind, for every source and prompt", async () => {
    await rolledBack(async (tx) => {
      let index = 0;
      for (const source of TRIAL_SOURCES) {
        for (const promptLevel of PROMPT_LEVELS) {
          const row = await trial(tx, { source, promptLevel, trialIndex: index++ });
          expect(row.evidence_kind, `${source}/${promptLevel}`).toBe(trialEvidenceKind({ source, promptLevel }));
        }
      }
      const [{ n }] = await tx<{ n: number }[]>`
        SELECT count(*)::int AS n FROM learner_trial_records WHERE learner_id = ${learnerA} AND evidence_kind = 'accuracy'`;
      expect(n).toBe(1);
    });
  });

  it("refuses a written evidence_kind", async () => {
    await rolledBack(async (tx) => {
      const err = await refused(
        tx,
        (sp) => sp`
          INSERT INTO learner_trial_records
            (tenant_id, learner_id, session_id, trial_index, prompt_level, response, setting, source, recorder_role,
             recorded_at, evidence_kind)
          VALUES (${tenantA}, ${learnerA}, 's', 0, 'full_physical', 'correct', 'school', 'learner_response', 'teacher',
                  now(), 'accuracy')`,
      );
      expect(err.code).toBe("428C9");
    });
  });

  it("refuses values outside the lists and malformed rows", async () => {
    await rolledBack(async (tx) => {
      const bad: Trial[] = [
        { promptLevel: "hand_over_hand" },
        { response: "partial" },
        { setting: "playground" },
        { source: "ai_inference" },
        { trialIndex: -1 },
        { latencyMs: -5 },
        { sessionId: " " },
        { recorderRole: "" },
      ];
      for (const b of bad) {
        const err = await refused(tx, (sp) => trial(sp, b));
        expect(err.code, JSON.stringify(b)).toBe("23514");
      }
    });
  });

  it("stores a trial once, however often the write is retried", async () => {
    await rolledBack(async (tx) => {
      await trial(tx, { sessionId: "retry", trialIndex: 3 });
      const err = await refused(tx, (sp) => trial(sp, { sessionId: "retry", trialIndex: 3 }));
      expect(err.code).toBe("23505");
      // The same index from the other source is a different record.
      await trial(tx, { sessionId: "retry", trialIndex: 3, source: "adult_observation" });
    });
  });

  it("never edits a trial; a correction is a new row, once per trial, and the current trials are the uncorrected rows", async () => {
    await rolledBack(async (tx) => {
      const original = await trial(tx, { sessionId: "c", trialIndex: 1, response: "incorrect" });
      const edit = await refused(tx, (sp) => sp`UPDATE learner_trial_records SET response = 'correct' WHERE id = ${original.id}`);
      expect(edit.message).toContain("learner_trial_record_append_only");

      const fix = await trial(tx, { sessionId: "c", trialIndex: 1, response: "correct", correctsId: original.id });
      const twice = await refused(tx, (sp) => trial(sp, { sessionId: "c", trialIndex: 1, response: "approximation", correctsId: original.id }));
      expect(twice.code).toBe("23505");
      const again = await trial(tx, { sessionId: "c", trialIndex: 1, response: "approximation", correctsId: fix.id });

      const current = await tx<{ id: string; response: string }[]>`
        SELECT t.id, t.response FROM learner_trial_records t
         WHERE t.learner_id = ${learnerA} AND t.session_id = 'c'
           AND NOT EXISTS (SELECT 1 FROM learner_trial_records c WHERE c.corrects_id = t.id)`;
      expect(current).toEqual([{ id: again.id, response: "approximation" }]);
    });
  });

  it("refuses a correction for another trial index, session, source or learner", async () => {
    await rolledBack(async (tx) => {
      const original = await trial(tx, { sessionId: "x", trialIndex: 2 });
      for (const b of [{ trialIndex: 9 }, { sessionId: "y" }, { source: "adult_observation" }]) {
        const err = await refused(tx, (sp) => trial(sp, { sessionId: "x", trialIndex: 2, correctsId: original.id, ...b }));
        expect(err.code, JSON.stringify(b)).toBe("23514");
        expect(err.message).toContain("learner_trial_record_correction");
      }
      const other = await refused(tx, (sp) => trial(sp, { learnerId: learnerA2, sessionId: "x", trialIndex: 2, correctsId: original.id }));
      expect(other.code).toBe("23503");
    });
  });

  it("refuses a trial about a learner in another tenant, and keeps a learner with trials", async () => {
    await rolledBack(async (tx) => {
      const err = await refused(tx, (sp) => trial(sp, { tenantId: tenantA, learnerId: learnerB }));
      expect(err.code).toBe("23503");
      expect(err.message).toContain("learner_trial_record_scope");
      await trial(tx);
      const del = await refused(tx, (sp) => sp`DELETE FROM learners WHERE id = ${learnerA}`);
      expect(del.code).toBe("23503");
    });
  });

  it("as app_runtime: only its tenant's trials, nothing without a tenant", async () => {
    if (!canActAsRuntime) return;
    await rolledBack(async (tx) => {
      const other = await trial(tx, { tenantId: tenantB, learnerId: learnerB });
      await tx`SET LOCAL ROLE app_runtime`;
      await tx`SELECT set_config('app.tenant_id', ${tenantA}, true)`;
      const own = await trial(tx);
      const ids = (await tx<{ id: string }[]>`SELECT id FROM learner_trial_records`).map((r) => r.id);
      expect(ids).toContain(own.id);
      expect(ids).not.toContain(other.id);
      const cross = await refused(tx, (sp) => trial(sp, { tenantId: tenantB, learnerId: learnerB }));
      expect(["42501", "23503"]).toContain(cross.code);
      await tx`SELECT set_config('app.tenant_id', '', true)`;
      expect(await tx`SELECT 1 FROM learner_trial_records`).toHaveLength(0);
    });
  });
});
