/**
 * DB-15 (migration 0480): the parent's notice language, a recorded reason
 * when a notice cannot be translated, and one spelling for the speech or
 * language category, against REAL Postgres.
 *
 *   - sped_iep_plans.parent_notice_language is set with who recorded it and
 *     when, or not at all;
 *   - a notice is `not_feasible` exactly when a non-blank reason, a recorder
 *     and a time are recorded;
 *   - the migration's own repair statements, read from the file and run in a
 *     rolled-back transaction, respell `speech_language_impairment` in
 *     iep_evaluations, iep_profiles, iep_records and sped_iep_plans, keep
 *     array order, drop a duplicate, leave other values and fenced learners
 *     alone, back up every change, change nothing on a second run, and the
 *     down statements restore only what 0480 wrote.
 *
 * Needs a migrated database (AIVO_TEST_DATABASE_URL, then DATABASE_URL);
 * skips without one, fails under AIVO_REQUIRE_DB_CERTIFICATION=1.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import postgres from "postgres";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const url = process.env.AIVO_TEST_DATABASE_URL || process.env.DATABASE_URL;
if (!url && process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1") {
  throw new Error(
    "AIVO_REQUIRE_DB_CERTIFICATION=1 but neither AIVO_TEST_DATABASE_URL nor DATABASE_URL is set — the 0480 suite must execute, not skip",
  );
}

const here = path.dirname(fileURLToPath(import.meta.url));
const drizzleDir = path.resolve(here, "../../drizzle");

function statements(file: string, marker: string): string[] {
  return readFileSync(file, "utf8")
    .split("--> statement-breakpoint")
    .filter((c) => c.includes(marker));
}

const REPAIRS = () => statements(path.join(drizzleDir, "0480_language_and_category.sql"), "WITH target AS");
const RESTORES = () =>
  statements(path.join(drizzleDir, "down", "0480_language_and_category.down.sql"), 'FROM "disability_category_repairs" r');

const ROLLBACK = new Error("rollback");
const OLD = "speech_language_impairment";
const NEW = "speech_or_language_impairment";
type Tx = postgres.TransactionSql;

interface PgError {
  code?: string;
  message?: string;
}

async function pgError(run: () => Promise<unknown>): Promise<PgError> {
  try {
    await run();
  } catch (err) {
    return err as PgError;
  }
  throw new Error("expected the statement to be refused");
}

describe.runIf(!!url)("migration 0480: notice language and one category spelling (live Postgres)", () => {
  let sql: postgres.Sql;

  beforeAll(() => {
    sql = postgres(url!, { max: 1, onnotice: () => {} });
  });
  afterAll(async () => {
    await sql?.end({ timeout: 5 });
  });

  async function learner(tx: Tx) {
    const [tenant] = await tx<{ id: string }[]>`
      INSERT INTO tenants (name, type) VALUES (${`lang-cat-${randomUUID()}`}, 'B2B_DISTRICT') RETURNING id`;
    const tenantId = tenant!.id;
    const [staff] = await tx<{ id: string }[]>`
      INSERT INTO users (tenant_id, email, name, role)
      VALUES (${tenantId}, ${`s-${randomUUID()}@example.test`}, 'Case Manager', 'CASE_MANAGER') RETURNING id`;
    const [parent] = await tx<{ id: string }[]>`
      INSERT INTO users (tenant_id, email, name, role)
      VALUES (${tenantId}, ${`p-${randomUUID()}@example.test`}, 'Parent', 'PARENT') RETURNING id`;
    const [child] = await tx<{ id: string }[]>`
      INSERT INTO users (tenant_id, email, name, role)
      VALUES (${tenantId}, ${`l-${randomUUID()}@example.test`}, 'Learner', 'LEARNER') RETURNING id`;
    const [row] = await tx<{ id: string }[]>`
      INSERT INTO learners (tenant_id, user_id, parent_id, name)
      VALUES (${tenantId}, ${child!.id}, ${parent!.id}, 'Learner') RETURNING id`;
    const learnerId = row!.id;
    const [plan] = await tx<{ id: string }[]>`
      INSERT INTO sped_iep_plans (tenant_id, district_id, school_id, learner_id)
      VALUES (${tenantId}, ${randomUUID()}, ${randomUUID()}, ${learnerId}) RETURNING id`;
    return { tenantId, learnerId, staffId: staff!.id, planId: plan!.id };
  }

  async function notice(tx: Tx, s: { tenantId: string; learnerId: string; planId: string }) {
    const [row] = await tx<{ id: string }[]>`
      INSERT INTO sped_notices (tenant_id, district_id, school_id, learner_id, plan_id, notice_type, language, translation)
      VALUES (${s.tenantId}, ${randomUUID()}, ${randomUUID()}, ${s.learnerId}, ${s.planId}, 'prior_written_notice', 'so', 'pending')
      RETURNING id`;
    return row!.id;
  }

  it("records the parent's notice language with who and when, or not at all", async () => {
    await expect(
      sql.begin(async (tx) => {
        const s = await learner(tx);
        await tx`UPDATE sped_iep_plans SET parent_notice_language = 'es', parent_notice_language_recorded_by = ${s.staffId},
                   parent_notice_language_recorded_at = now() WHERE id = ${s.planId}`;
        for (const change of [
          (sp: Tx) => sp`UPDATE sped_iep_plans SET parent_notice_language_recorded_by = NULL WHERE id = ${s.planId}`,
          (sp: Tx) => sp`UPDATE sped_iep_plans SET parent_notice_language = '  ' WHERE id = ${s.planId}`,
          (sp: Tx) => sp`UPDATE sped_iep_plans SET parent_notice_language = NULL WHERE id = ${s.planId}`,
        ]) {
          const err = await pgError(() => tx.savepoint((sp) => change(sp)));
          expect(err.code).toBe("23514");
          expect(err.message).toContain("chk_sped_iep_plans_parent_notice_language");
        }
        throw ROLLBACK;
      }),
    ).rejects.toBe(ROLLBACK);
  });

  it("marks a notice not_feasible exactly when a reason, a recorder and a time are recorded", async () => {
    await expect(
      sql.begin(async (tx) => {
        const s = await learner(tx);
        const id = await notice(tx, s);
        for (const change of [
          (sp: Tx) => sp`UPDATE sped_notices SET translation = 'not_feasible' WHERE id = ${id}`,
          (sp: Tx) => sp`UPDATE sped_notices SET translation_not_feasible_reason = 'Written form unavailable' WHERE id = ${id}`,
          (sp: Tx) => sp`UPDATE sped_notices SET translation = 'not_feasible', translation_not_feasible_reason = ' ',
                           translation_not_feasible_recorded_by = ${s.staffId}, translation_not_feasible_recorded_at = now() WHERE id = ${id}`,
          (sp: Tx) => sp`UPDATE sped_notices SET translation = 'not_feasible', translation_not_feasible_reason = 'Written form unavailable'
                          WHERE id = ${id}`,
          (sp: Tx) => sp`UPDATE sped_notices SET translation_not_feasible_recorded_by = ${s.staffId} WHERE id = ${id}`,
        ]) {
          const err = await pgError(() => tx.savepoint((sp) => change(sp)));
          expect(err.code).toBe("23514");
          expect(err.message).toContain("chk_sped_notices_translation_not_feasible");
        }
        await tx`UPDATE sped_notices SET translation = 'not_feasible', translation_not_feasible_reason = 'Written form unavailable',
                   translation_not_feasible_recorded_by = ${s.staffId}, translation_not_feasible_recorded_at = now() WHERE id = ${id}`;
        throw ROLLBACK;
      }),
    ).rejects.toBe(ROLLBACK);
  });

  it("respells the speech or language category everywhere it is stored, with a backup and a restore", async () => {
    expect(REPAIRS()).toHaveLength(5);
    expect(RESTORES()).toHaveLength(5);
    await expect(
      sql.begin(async (tx) => {
        const s = await learner(tx);
        const [evaluation] = await tx<{ id: string }[]>`
          INSERT INTO iep_evaluations (learner_id, tenant_id, initiated_by_user_id, decision_categories)
          VALUES (${s.learnerId}, ${s.tenantId}, ${s.staffId}, ${tx.json(["autism", " Speech_Language_Impairment ", NEW, "other_health_impairment"])})
          RETURNING id`;
        const [profile] = await tx<{ id: string }[]>`
          INSERT INTO iep_profiles (learner_id, disability_categories) VALUES (${s.learnerId}, ${tx.json([OLD])}) RETURNING id`;
        const [untouchedProfile] = await tx<{ id: string }[]>`
          INSERT INTO iep_profiles (learner_id, disability_categories) VALUES (${s.learnerId}, ${tx.json(["autism"])}) RETURNING id`;
        const [record] = await tx<{ id: string }[]>`
          INSERT INTO iep_records (learner_id, start_date, review_date, disability_category)
          VALUES (${s.learnerId}, '2026-09-01', '2027-09-01', ${OLD}) RETURNING id`;
        const [freeText] = await tx<{ id: string }[]>`
          INSERT INTO iep_records (learner_id, start_date, review_date, disability_category)
          VALUES (${s.learnerId}, '2026-09-01', '2027-09-01', 'Speech Language Impairment') RETURNING id`;
        await tx`UPDATE sped_iep_plans SET eligibility_primary_category = ${OLD}, eligibility_secondary_category = 'autism'
                 WHERE id = ${s.planId}`;
        const [{ before }] = await tx<{ before: Date }[]>`SELECT updated_at AS before FROM iep_records WHERE id = ${record!.id}`;

        const fenced = await learner(tx);
        const [fencedProfile] = await tx<{ id: string }[]>`
          INSERT INTO iep_profiles (learner_id, disability_categories) VALUES (${fenced.learnerId}, ${tx.json([OLD])}) RETURNING id`;
        await tx`SET LOCAL session_replication_role = replica`; // fixture only: the fence row's job is not under test
        await tx`INSERT INTO privacy_erasure_fences (tenant_id, subject_id, job_id) VALUES (${fenced.tenantId}, ${fenced.learnerId}, ${randomUUID()})`;
        await tx`SET LOCAL session_replication_role = origin`;

        const state = async () => ({
          evaluation: (await tx`SELECT decision_categories AS v FROM iep_evaluations WHERE id = ${evaluation!.id}`)[0]!.v,
          profile: (await tx`SELECT disability_categories AS v FROM iep_profiles WHERE id = ${profile!.id}`)[0]!.v,
          untouchedProfile: (await tx`SELECT disability_categories AS v FROM iep_profiles WHERE id = ${untouchedProfile!.id}`)[0]!.v,
          fencedProfile: (await tx`SELECT disability_categories AS v FROM iep_profiles WHERE id = ${fencedProfile!.id}`)[0]!.v,
          record: (await tx`SELECT disability_category AS v FROM iep_records WHERE id = ${record!.id}`)[0]!.v,
          freeText: (await tx`SELECT disability_category AS v FROM iep_records WHERE id = ${freeText!.id}`)[0]!.v,
          plan: (await tx`SELECT eligibility_primary_category AS p, eligibility_secondary_category AS s FROM sped_iep_plans WHERE id = ${s.planId}`)[0],
        });
        const original = await state();

        for (const statement of REPAIRS()) await tx.unsafe(statement);
        expect(await state()).toEqual({
          evaluation: ["autism", NEW, "other_health_impairment"],
          profile: [NEW],
          untouchedProfile: ["autism"],
          fencedProfile: [OLD],
          record: NEW,
          freeText: "Speech Language Impairment",
          plan: { p: NEW, s: "autism" },
        });
        const [{ after }] = await tx<{ after: Date }[]>`SELECT updated_at AS after FROM iep_records WHERE id = ${record!.id}`;
        expect(after).toEqual(before);

        const backups = await tx<{ source_table: string; source_column: string }[]>`
          SELECT source_table, source_column FROM disability_category_repairs
           WHERE learner_id IN ${tx([s.learnerId, fenced.learnerId])} ORDER BY source_table, source_column`;
        expect(backups).toEqual([
          { source_table: "iep_evaluations", source_column: "decision_categories" },
          { source_table: "iep_profiles", source_column: "disability_categories" },
          { source_table: "iep_records", source_column: "disability_category" },
          { source_table: "sped_iep_plans", source_column: "eligibility_primary_category" },
        ]);

        for (const statement of REPAIRS()) await tx.unsafe(statement);
        const [{ n }] = await tx<{ n: number }[]>`
          SELECT count(*)::int AS n FROM disability_category_repairs WHERE learner_id = ${s.learnerId}`;
        expect(n).toBe(4);

        // A person's later change is not undone by the restore.
        await tx`UPDATE iep_records SET disability_category = 'autism' WHERE id = ${record!.id}`;
        for (const statement of RESTORES()) await tx.unsafe(statement);
        expect(await state()).toEqual({ ...original, record: "autism" });
        throw ROLLBACK;
      }),
    ).rejects.toBe(ROLLBACK);
  });

  it("keeps the backup under forced row-level security and the privacy fence", async () => {
    const [table] = await sql`
      SELECT relrowsecurity, relforcerowsecurity FROM pg_class WHERE relname = 'disability_category_repairs'`;
    expect(table).toEqual({ relrowsecurity: true, relforcerowsecurity: true });
    const triggers = await sql`
      SELECT g.tgname FROM pg_trigger g JOIN pg_class c ON c.oid = g.tgrelid
       WHERE c.relname = 'disability_category_repairs' AND NOT g.tgisinternal`;
    expect(triggers.map((t) => t.tgname)).toEqual(["aivo_privacy_erasure_fence"]);
  });
});
