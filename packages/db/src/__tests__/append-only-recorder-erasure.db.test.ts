/**
 * Migration 0489 against REAL Postgres: deleting an adult who recorded
 * support evidence (0481) or trials (0483) clears `recorded_by` and keeps
 * the rows; every other edit is still refused.
 *
 * Needs a migrated database (AIVO_TEST_DATABASE_URL, then DATABASE_URL);
 * skips without one, and fails under AIVO_REQUIRE_DB_CERTIFICATION=1.
 * Every case runs in a transaction that is rolled back.
 */
import { randomUUID } from "node:crypto";
import postgres, { type TransactionSql } from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const url = process.env.AIVO_TEST_DATABASE_URL || process.env.DATABASE_URL;
if (!url && process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1") {
  throw new Error(
    "AIVO_REQUIRE_DB_CERTIFICATION=1 but neither AIVO_TEST_DATABASE_URL nor DATABASE_URL is set: the 0489 suite must execute, not skip",
  );
}

const ROLLBACK = new Error("rollback");

interface PgError {
  code?: string;
  message?: string;
}

async function refused(tx: TransactionSql, body: (sp: TransactionSql) => Promise<unknown>): Promise<PgError> {
  try {
    await tx.savepoint(body);
  } catch (err) {
    return err as PgError;
  }
  throw new Error("expected the statement to be refused");
}

describe.runIf(!!url)("migration 0489 append-only tables let a recorder be deleted (live Postgres)", () => {
  let sql: postgres.Sql;

  beforeAll(() => {
    sql = postgres(url!, { max: 1, onnotice: () => {} });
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

  async function setup(tx: TransactionSql) {
    const [tenant] = await tx<{ id: string }[]>`
      INSERT INTO tenants (name, type) VALUES (${`r0489-${randomUUID()}`}, 'B2B_DISTRICT') RETURNING id`;
    const tenantId = tenant!.id;
    const parentId = await user(tx, tenantId, "PARENT");
    const teacherId = await user(tx, tenantId, "TEACHER");
    const otherId = await user(tx, tenantId, "TEACHER");
    const childId = await user(tx, tenantId, "LEARNER");
    const [learner] = await tx<{ id: string }[]>`
      INSERT INTO learners (tenant_id, user_id, parent_id, name)
      VALUES (${tenantId}, ${childId}, ${parentId}, 'Learner') RETURNING id`;
    const learnerId = learner!.id;
    const [trial] = await tx<{ id: string }[]>`
      INSERT INTO learner_trial_records
        (tenant_id, learner_id, session_id, trial_index, prompt_level, response, setting, source,
         recorder_role, recorded_by, recorded_at)
      VALUES (${tenantId}, ${learnerId}, 'session-1', 0, 'verbal', 'correct', 'school', 'learner_response',
              'teacher', ${teacherId}, now())
      RETURNING id`;
    const [evidence] = await tx<{ id: string }[]>`
      INSERT INTO learner_support_evidence (tenant_id, learner_id, axis, field, value, source, reporter_role, recorded_by)
      VALUES (${tenantId}, ${learnerId}, 'communication', 'primary', '"aac"'::jsonb, 'intake', 'teacher', ${teacherId})
      RETURNING id`;
    return { teacherId, otherId, trialId: trial!.id, evidenceId: evidence!.id };
  }

  it("deleting the recorder clears recorded_by and keeps the trial and the evidence as they were", async () => {
    await rolledBack(async (tx) => {
      const s = await setup(tx);
      const [beforeTrial] = await tx`SELECT * FROM learner_trial_records WHERE id = ${s.trialId}`;
      const [beforeEvidence] = await tx`SELECT * FROM learner_support_evidence WHERE id = ${s.evidenceId}`;
      await tx`DELETE FROM users WHERE id = ${s.teacherId}`;
      const [afterTrial] = await tx`SELECT * FROM learner_trial_records WHERE id = ${s.trialId}`;
      const [afterEvidence] = await tx`SELECT * FROM learner_support_evidence WHERE id = ${s.evidenceId}`;
      expect(afterTrial).toEqual({ ...beforeTrial, recorded_by: null });
      expect(afterEvidence).toEqual({ ...beforeEvidence, recorded_by: null });
      expect(afterTrial!.evidence_kind).toBe("prompt_level");
    });
  });

  it("still refuses every other edit, including clearing recorded_by together with another change", async () => {
    await rolledBack(async (tx) => {
      const s = await setup(tx);
      const trialEdits: Array<(sp: TransactionSql) => Promise<unknown>> = [
        (sp) => sp`UPDATE learner_trial_records SET response = 'incorrect' WHERE id = ${s.trialId}`,
        (sp) => sp`UPDATE learner_trial_records SET recorded_by = ${s.otherId} WHERE id = ${s.trialId}`,
        (sp) => sp`UPDATE learner_trial_records SET recorded_by = NULL, prompt_level = 'independent' WHERE id = ${s.trialId}`,
        (sp) => sp`UPDATE learner_trial_records SET recorded_by = NULL, recorder_role = 'parent' WHERE id = ${s.trialId}`,
      ];
      for (const body of trialEdits) {
        const err = await refused(tx, body);
        expect(err.message).toContain("learner_trial_record_append_only");
      }
      const evidenceEdits: Array<(sp: TransactionSql) => Promise<unknown>> = [
        (sp) => sp`UPDATE learner_support_evidence SET value = '"speech"'::jsonb WHERE id = ${s.evidenceId}`,
        (sp) => sp`UPDATE learner_support_evidence SET recorded_by = ${s.otherId} WHERE id = ${s.evidenceId}`,
        (sp) => sp`UPDATE learner_support_evidence SET recorded_by = NULL, reporter_role = 'parent' WHERE id = ${s.evidenceId}`,
      ];
      for (const body of evidenceEdits) {
        const err = await refused(tx, body);
        expect(err.message).toContain("learner_support_evidence_append_only");
      }
      // Once cleared, recorded_by cannot be set again.
      await tx`DELETE FROM users WHERE id = ${s.teacherId}`;
      const reattach = await refused(tx, (sp) => sp`UPDATE learner_trial_records SET recorded_by = ${s.otherId} WHERE id = ${s.trialId}`);
      expect(reattach.message).toContain("learner_trial_record_append_only");
    });
  });
});
