/**
 * DB-05 (migration 0488): task analyses and their steps, against REAL
 * Postgres.
 *
 * Checks: chaining is forward, backward or total; the learner is in the
 * tenant and a step's analysis is for the same tenant and learner; an
 * analysis's identity is fixed and a retired analysis is frozen and takes no
 * step; a step is never edited; one step per position; a step that a trial
 * names is never deleted, so neither is its analysis or learner; tenant
 * isolation for app_runtime.
 *
 * Needs a migrated database (AIVO_TEST_DATABASE_URL, then DATABASE_URL);
 * skips without one, and fails under AIVO_REQUIRE_DB_CERTIFICATION=1.
 * Every case runs in a transaction that is rolled back.
 */
import { randomUUID } from "node:crypto";
import postgres, { type TransactionSql } from "postgres";
import { getTableConfig } from "drizzle-orm/pg-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { spedTaskAnalyses, spedTaskAnalysisSteps } from "../schema/index.js";

const url = process.env.AIVO_TEST_DATABASE_URL || process.env.DATABASE_URL;
const strict = process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1";
if (!url && strict) {
  throw new Error(
    "AIVO_REQUIRE_DB_CERTIFICATION=1 but neither AIVO_TEST_DATABASE_URL nor DATABASE_URL is set: the DB-05 suite must execute, not skip",
  );
}

const ROLLBACK = new Error("rollback");

interface PgError {
  code?: string;
  message?: string;
  constraint_name?: string;
}

async function refused(tx: TransactionSql, body: (sp: TransactionSql) => Promise<unknown>): Promise<PgError> {
  try {
    await tx.savepoint(body);
  } catch (err) {
    return err as PgError;
  }
  throw new Error("expected the statement to be refused");
}

describe.runIf(!!url)("migration 0488 task analyses (DB-05, live Postgres)", () => {
  let sql: postgres.Sql;
  let canActAsRuntime = false;

  beforeAll(async () => {
    sql = postgres(url!, { max: 1, onnotice: () => {} });
    const [{ member }] = await sql<{ member: boolean }[]>`
      SELECT pg_has_role(current_user, 'app_runtime', 'MEMBER') AS member`;
    canActAsRuntime = member;
    if (!canActAsRuntime && strict) {
      throw new Error(
        "AIVO_REQUIRE_DB_CERTIFICATION=1 but the connecting role cannot SET ROLE app_runtime: the RLS case must execute, not skip",
      );
    }
  });
  afterAll(async () => {
    await sql?.end({ timeout: 5 });
  });

  async function rolledBack(body: (tx: TransactionSql) => Promise<void>) {
    await expect(
      sql.begin(async (tx) => {
        await body(tx);
        throw ROLLBACK;
      }),
    ).rejects.toBe(ROLLBACK);
  }

  async function user(tx: TransactionSql, tenantId: string, role: string) {
    const [row] = await tx<{ id: string }[]>`
      INSERT INTO users (tenant_id, email, name, role)
      VALUES (${tenantId}, ${`${role.toLowerCase()}-${randomUUID()}@example.test`}, ${role}, ${role}) RETURNING id`;
    return row!.id;
  }

  async function family(tx: TransactionSql) {
    const [tenant] = await tx<{ id: string }[]>`
      INSERT INTO tenants (name, type) VALUES (${`db05-${randomUUID()}`}, 'B2B_DISTRICT') RETURNING id`;
    const tenantId = tenant!.id;
    const parentId = await user(tx, tenantId, "PARENT");
    const teacherId = await user(tx, tenantId, "TEACHER");
    const learnerIds: string[] = [];
    for (const name of ["Learner", "Sibling"]) {
      const childId = await user(tx, tenantId, "LEARNER");
      const [row] = await tx<{ id: string }[]>`
        INSERT INTO learners (tenant_id, user_id, parent_id, name)
        VALUES (${tenantId}, ${childId}, ${parentId}, ${name}) RETURNING id`;
      learnerIds.push(row!.id);
    }
    return { tenantId, learnerId: learnerIds[0]!, siblingId: learnerIds[1]!, teacherId };
  }

  async function analysis(
    tx: TransactionSql,
    a: { tenantId: string; learnerId: string; teacherId?: string },
    chaining = "forward",
    title = "Wash hands",
  ) {
    const [row] = await tx<{ id: string }[]>`
      INSERT INTO sped_task_analyses (tenant_id, learner_id, goal_id, title, chaining, created_by)
      VALUES (${a.tenantId}, ${a.learnerId}, ${randomUUID()}, ${title}, ${chaining}, ${a.teacherId ?? null})
      RETURNING id`;
    return row!.id;
  }

  async function step(
    tx: TransactionSql,
    s: { tenantId: string; learnerId: string; analysisId: string; position: number; description?: string; criterion?: string | null },
  ) {
    const [row] = await tx<{ id: string }[]>`
      INSERT INTO sped_task_analysis_steps (tenant_id, learner_id, task_analysis_id, position, description, mastery_criterion)
      VALUES (${s.tenantId}, ${s.learnerId}, ${s.analysisId}, ${s.position}, ${s.description ?? `Step ${s.position}`},
              ${s.criterion === undefined ? "3 of 3 independent" : s.criterion})
      RETURNING id`;
    return row!.id;
  }

  it("matches the Drizzle schema, and chaining is forward, backward or total", async () => {
    for (const table of [spedTaskAnalyses, spedTaskAnalysisSteps]) {
      const name = getTableConfig(table).name;
      const cols = await sql<{ column_name: string }[]>`
        SELECT column_name FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = ${name} ORDER BY ordinal_position`;
      expect(cols.map((c) => c.column_name), name).toEqual(getTableConfig(table).columns.map((c) => c.name));
    }
    await rolledBack(async (tx) => {
      const f = await family(tx);
      for (const chaining of ["forward", "backward", "total"]) await analysis(tx, f, chaining);
      for (const bad of ["Forward", "reverse", ""]) {
        const err = await refused(tx, (sp) => analysis(sp, f, bad));
        expect(err.constraint_name, bad).toBe("chk_sped_task_analyses_chaining");
      }
      const blank = await refused(tx, (sp) => analysis(sp, f, "forward", "  "));
      expect(blank.constraint_name).toBe("chk_sped_task_analyses_title");
    });
  });

  it("keeps analyses and steps within one tenant and learner, one step per position", async () => {
    await rolledBack(async (tx) => {
      const a = await family(tx);
      const b = await family(tx);
      const cross = await refused(tx, (sp) => analysis(sp, { tenantId: a.tenantId, learnerId: b.learnerId }));
      expect(cross.code).toBe("23503");
      expect(cross.message).toContain("sped_task_analysis_scope");
      const id = await analysis(tx, a);
      for (const position of [1, 2, 3]) await step(tx, { ...a, analysisId: id, position });
      await step(tx, { ...a, analysisId: id, position: 4, criterion: null });
      const duplicate = await refused(tx, (sp) => step(sp, { ...a, analysisId: id, position: 2 }));
      expect(duplicate.code).toBe("23505");
      const sibling = await refused(tx, (sp) => step(sp, { tenantId: a.tenantId, learnerId: a.siblingId, analysisId: id, position: 5 }));
      expect(sibling.code).toBe("23503");
      const otherTenant = await refused(tx, (sp) => step(sp, { tenantId: b.tenantId, learnerId: a.learnerId, analysisId: id, position: 5 }));
      expect(otherTenant.code).toBe("23503");
      for (const [constraint, bad] of [
        ["chk_sped_task_analysis_steps_position", { position: 0 }],
        ["chk_sped_task_analysis_steps_description", { position: 6, description: " " }],
        ["chk_sped_task_analysis_steps_criterion", { position: 7, criterion: "" }],
      ] as const) {
        const err = await refused(tx, (sp) => step(sp, { ...a, analysisId: id, ...bad }));
        expect(err.constraint_name).toBe(constraint);
      }
    });
  });

  it("fixes an analysis's identity, freezes it once retired, and never edits a step", async () => {
    await rolledBack(async (tx) => {
      const f = await family(tx);
      const id = await analysis(tx, f);
      const first = await step(tx, { ...f, analysisId: id, position: 1 });
      for (const body of [
        (sp: TransactionSql) => sp`UPDATE sped_task_analyses SET chaining = 'backward' WHERE id = ${id}`,
        (sp: TransactionSql) => sp`UPDATE sped_task_analyses SET goal_id = ${randomUUID()} WHERE id = ${id}`,
        (sp: TransactionSql) => sp`UPDATE sped_task_analyses SET learner_id = ${f.siblingId} WHERE id = ${id}`,
        (sp: TransactionSql) => sp`UPDATE sped_task_analyses SET plan_id = ${randomUUID()} WHERE id = ${id}`,
      ]) {
        const err = await refused(tx, body);
        expect(err.message).toContain("sped_task_analysis_fixed");
      }
      for (const body of [
        (sp: TransactionSql) => sp`UPDATE sped_task_analysis_steps SET description = 'Dry hands' WHERE id = ${first}`,
        (sp: TransactionSql) => sp`UPDATE sped_task_analysis_steps SET position = 9 WHERE id = ${first}`,
      ]) {
        const err = await refused(tx, body);
        expect(err.message).toContain("sped_task_analysis_step_fixed");
      }
      await tx`UPDATE sped_task_analyses SET title = 'Wash and dry hands' WHERE id = ${id}`;
      await tx`UPDATE sped_task_analyses SET retired_at = now() WHERE id = ${id}`;
      for (const body of [
        (sp: TransactionSql) => sp`UPDATE sped_task_analyses SET title = 'Other' WHERE id = ${id}`,
        (sp: TransactionSql) => sp`UPDATE sped_task_analyses SET retired_at = NULL WHERE id = ${id}`,
        (sp: TransactionSql) => step(sp, { ...f, analysisId: id, position: 2 }),
      ]) {
        const err = await refused(tx, body);
        expect(err.message).toContain("sped_task_analysis_retired");
      }
    });
  });

  it("never deletes a step a trial names, nor its analysis or learner; deletes an unrecorded draft", async () => {
    await rolledBack(async (tx) => {
      const f = await family(tx);
      const draft = await analysis(tx, f, "total", "Draft");
      await step(tx, { ...f, analysisId: draft, position: 1 });
      await tx`DELETE FROM sped_task_analyses WHERE id = ${draft}`;
      expect(await tx`SELECT 1 FROM sped_task_analysis_steps WHERE task_analysis_id = ${draft}`).toHaveLength(0);

      const id = await analysis(tx, f, "forward", "Recorded");
      const recorded = await step(tx, { ...f, analysisId: id, position: 1 });
      const unrecorded = await step(tx, { ...f, analysisId: id, position: 2 });
      await tx`
        INSERT INTO learner_trial_records
          (tenant_id, learner_id, session_id, task_analysis_step_id, trial_index, prompt_level, response, setting,
           source, recorder_role, recorded_at)
        VALUES (${f.tenantId}, ${f.learnerId}, 'session-1', ${recorded}, 0, 'verbal', 'correct', 'school',
                'adult_observation', 'teacher', now())`;
      for (const body of [
        (sp: TransactionSql) => sp`DELETE FROM sped_task_analysis_steps WHERE id = ${recorded}`,
        (sp: TransactionSql) => sp`DELETE FROM sped_task_analyses WHERE id = ${id}`,
      ]) {
        const err = await refused(tx, body);
        expect(err.code).toBe("23503");
        expect(err.message).toContain("sped_task_analysis_step_recorded");
      }
      await tx`DELETE FROM sped_task_analysis_steps WHERE id = ${unrecorded}`;
      const learner = await refused(tx, (sp) => sp`DELETE FROM learners WHERE id = ${f.learnerId}`);
      expect(learner.code).toBe("23503");
    });
  });

  it("clears the creator when that user is deleted and keeps the analysis", async () => {
    await rolledBack(async (tx) => {
      const f = await family(tx);
      const id = await analysis(tx, f);
      await tx`DELETE FROM users WHERE id = ${f.teacherId}`;
      const [row] = await tx<{ created_by: string | null }[]>`SELECT created_by FROM sped_task_analyses WHERE id = ${id}`;
      expect(row).toEqual({ created_by: null });
    });
  });

  it("as app_runtime: only its tenant's analyses and steps, nothing without a tenant", async () => {
    if (!canActAsRuntime) return;
    await rolledBack(async (tx) => {
      const a = await family(tx);
      const b = await family(tx);
      const other = await analysis(tx, b);
      await step(tx, { ...b, analysisId: other, position: 1 });
      await tx`SET LOCAL ROLE app_runtime`;
      await tx`SELECT set_config('app.tenant_id', ${a.tenantId}, true)`;
      const own = await analysis(tx, a);
      await step(tx, { ...a, analysisId: own, position: 1 });
      const ids = (await tx<{ id: string }[]>`SELECT id FROM sped_task_analyses`).map((r) => r.id);
      expect(ids).toContain(own);
      expect(ids).not.toContain(other);
      const steps = await tx<{ task_analysis_id: string }[]>`SELECT task_analysis_id FROM sped_task_analysis_steps`;
      expect(steps.map((s) => s.task_analysis_id)).toEqual([own]);
      const cross = await refused(tx, (sp) => analysis(sp, b));
      expect(["42501", "23503"]).toContain(cross.code);
      await tx`SELECT set_config('app.tenant_id', '', true)`;
      expect(await tx`SELECT 1 FROM sped_task_analyses`).toHaveLength(0);
      expect(await tx`SELECT 1 FROM sped_task_analysis_steps`).toHaveLength(0);
    });
  });
});
