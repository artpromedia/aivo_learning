/**
 * DB-12 (migration 0486) and DB-13 (migration 0487) against REAL Postgres.
 *
 * 0486: `learner_therapists.discipline` takes only the eight provider
 * disciplines (or nothing). `discipline_data_templates` is publishable only
 * once a named person has signed it (D5); a signed template is never edited
 * or deleted, publication and retirement are fixed once set, and one
 * template per discipline is live.
 *
 * 0487: `home_school_daily_sheets` holds one sheet per learner, date and
 * side, for a learner in the row's tenant, with a named author. Its identity
 * is fixed, an edit names an editor, the database sets `updated_at`, and the
 * sheet goes with the learner row. Tenant isolation holds for app_runtime.
 *
 * Needs a migrated database (AIVO_TEST_DATABASE_URL, then DATABASE_URL);
 * skips without one, and fails under AIVO_REQUIRE_DB_CERTIFICATION=1.
 * Every case runs in a transaction that is rolled back.
 */
import { randomUUID } from "node:crypto";
import postgres, { type TransactionSql } from "postgres";
import { getTableConfig } from "drizzle-orm/pg-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { disciplineDataTemplates, homeSchoolDailySheets, learnerTherapists } from "../schema/index.js";

const url = process.env.AIVO_TEST_DATABASE_URL || process.env.DATABASE_URL;
const strict = process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1";
if (!url && strict) {
  throw new Error(
    "AIVO_REQUIRE_DB_CERTIFICATION=1 but neither AIVO_TEST_DATABASE_URL nor DATABASE_URL is set: the DB-12/DB-13 suite must execute, not skip",
  );
}

/** Devin's DB-12 request; pinned here until iep-contracts exports the list. */
const PROVIDER_DISCIPLINES = ["slp", "ot", "pt", "bcba", "school_psychologist", "tvi", "tdhh", "counselor"];
const ROLLBACK = new Error("rollback");
const FIELDS = JSON.stringify([{ key: "target_sound", label: "Target sound", type: "text" }]);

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

describe.runIf(!!url)("migrations 0486 provider disciplines and 0487 daily sheets (live Postgres)", () => {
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
      INSERT INTO tenants (name, type) VALUES (${`db12-13-${randomUUID()}`}, 'B2B_DISTRICT') RETURNING id`;
    const tenantId = tenant!.id;
    const parentId = await user(tx, tenantId, "PARENT");
    const teacherId = await user(tx, tenantId, "TEACHER");
    const childId = await user(tx, tenantId, "LEARNER");
    const [row] = await tx<{ id: string }[]>`
      INSERT INTO learners (tenant_id, user_id, parent_id, name)
      VALUES (${tenantId}, ${childId}, ${parentId}, 'Learner') RETURNING id`;
    return { tenantId, learnerId: row!.id, parentId, teacherId };
  }

  type Family = Awaited<ReturnType<typeof family>>;

  function therapist(tx: TransactionSql, f: Family, discipline: string | null) {
    return tx<{ id: string; discipline: string | null }[]>`
      INSERT INTO learner_therapists (tenant_id, learner_id, therapist_email, invited_by, discipline)
      VALUES (${f.tenantId}, ${f.learnerId}, ${`t-${randomUUID()}@example.test`}, ${f.parentId}, ${discipline})
      RETURNING id, discipline`;
  }

  async function template(
    tx: TransactionSql,
    t: { discipline?: string; version?: number; fields?: string; createdBy?: string | null },
  ) {
    const [row] = await tx<{ id: string }[]>`
      INSERT INTO discipline_data_templates (discipline, version, fields, created_by)
      VALUES (${t.discipline ?? "slp"}, ${t.version ?? 1}, ${t.fields ?? FIELDS}::text::jsonb, ${t.createdBy ?? null})
      RETURNING id`;
    return row!.id;
  }

  async function sheet(
    tx: TransactionSql,
    s: { tenantId: string; learnerId: string; authorId: string | null; role?: string; date?: string },
  ) {
    const [row] = await tx<{ id: string; entries: unknown; updated_at: Date }[]>`
      INSERT INTO home_school_daily_sheets (tenant_id, learner_id, sheet_date, author_role, author_id)
      VALUES (${s.tenantId}, ${s.learnerId}, ${s.date ?? "2026-12-07"}, ${s.role ?? "school"}, ${s.authorId})
      RETURNING id, entries, updated_at`;
    return row!;
  }

  it("0486: declares the new columns and tables in Drizzle, and the checks list exactly the eight disciplines", async () => {
    expect(getTableConfig(learnerTherapists).columns.map((c) => c.name)).toContain("discipline");
    for (const table of [disciplineDataTemplates, homeSchoolDailySheets]) {
      const name = getTableConfig(table).name;
      const cols = await sql<{ column_name: string }[]>`
        SELECT column_name FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = ${name} ORDER BY ordinal_position`;
      expect(cols.map((c) => c.column_name), name).toEqual(getTableConfig(table).columns.map((c) => c.name));
    }
    const checks = await sql<{ conname: string; def: string }[]>`
      SELECT conname, pg_get_constraintdef(oid) AS def FROM pg_constraint
       WHERE conname IN ('chk_learner_therapists_discipline', 'chk_discipline_data_templates_discipline')`;
    expect(checks).toHaveLength(2);
    for (const c of checks) {
      const listed = [...c.def.matchAll(/'([a-z_]+)'::/g)].map((m) => m[1]).sort();
      expect(listed, c.conname).toEqual([...PROVIDER_DISCIPLINES].sort());
    }
  });

  it("0486: a provider takes each discipline or none, and nothing else", async () => {
    await rolledBack(async (tx) => {
      const f = await family(tx);
      const [none] = await therapist(tx, f, null);
      expect(none!.discipline).toBeNull();
      for (const d of PROVIDER_DISCIPLINES) expect((await therapist(tx, f, d))[0]!.discipline).toBe(d);
      for (const bad of ["SLP", "speech", "aba", "nurse", ""]) {
        const err = await refused(tx, (sp) => therapist(sp, f, bad));
        expect(err.constraint_name, bad).toBe("chk_learner_therapists_discipline");
      }
    });
  });

  it("0486: refuses a template with no fields, and a publication or sign-off without a named reviewer", async () => {
    await rolledBack(async (tx) => {
      const f = await family(tx);
      for (const fields of ["[]", "{}", "null", '"text"']) {
        const err = await refused(tx, (sp) => template(sp, { fields }));
        expect(err.constraint_name, fields).toBe("chk_discipline_data_templates_fields");
      }
      for (const bad of [{ discipline: "nurse" }, { version: 0 }]) {
        const err = await refused(tx, (sp) => template(sp, bad));
        expect(err.code, JSON.stringify(bad)).toBe("23514");
      }
      const id = await template(tx, { createdBy: f.teacherId });
      const cases: Array<[string, (sp: TransactionSql) => Promise<unknown>]> = [
        ["chk_discipline_data_templates_published_reviewed", (sp) => sp`UPDATE discipline_data_templates SET published_at = now() WHERE id = ${id}`],
        ["chk_discipline_data_templates_review_set_together", (sp) => sp`UPDATE discipline_data_templates SET reviewed_by = ${f.teacherId} WHERE id = ${id}`],
        ["chk_discipline_data_templates_review_set_together", (sp) => sp`UPDATE discipline_data_templates SET reviewed_at = now() WHERE id = ${id}`],
        [
          "chk_discipline_data_templates_published_reviewed",
          (sp) => sp`UPDATE discipline_data_templates
                        SET reviewed_by = ${f.teacherId}, reviewed_at = now(), published_at = now() - interval '1 day'
                      WHERE id = ${id}`,
        ],
      ];
      for (const [constraint, body] of cases) {
        const err = await refused(tx, body);
        expect(err.constraint_name).toBe(constraint);
      }
      // A draft can still be edited, then signed and published.
      await tx`UPDATE discipline_data_templates SET fields = ${FIELDS}::text::jsonb || '[{"key": "trials"}]'::jsonb WHERE id = ${id}`;
      await tx`UPDATE discipline_data_templates SET reviewed_by = ${f.teacherId}, reviewed_at = now() WHERE id = ${id}`;
      await tx`UPDATE discipline_data_templates SET published_at = now() WHERE id = ${id}`;
    });
  });

  it("0486: never edits or deletes a signed template, fixes publication and retirement, and keeps one live per discipline", async () => {
    await rolledBack(async (tx) => {
      const f = await family(tx);
      const reviewer = await user(tx, f.tenantId, "TEACHER");
      const id = await template(tx, { createdBy: f.teacherId });
      await tx`UPDATE discipline_data_templates SET reviewed_by = ${reviewer}, reviewed_at = now() WHERE id = ${id}`;
      const signed: Array<[string, (sp: TransactionSql) => Promise<unknown>]> = [
        ["discipline_data_template_signed", (sp) => sp`UPDATE discipline_data_templates SET fields = '[{"key": "x"}]'::jsonb WHERE id = ${id}`],
        ["discipline_data_template_signed", (sp) => sp`UPDATE discipline_data_templates SET reviewed_by = ${f.teacherId} WHERE id = ${id}`],
        ["discipline_data_template_signed", (sp) => sp`UPDATE discipline_data_templates SET reviewed_by = NULL, reviewed_at = NULL WHERE id = ${id}`],
        ["discipline_data_template_identity", (sp) => sp`UPDATE discipline_data_templates SET discipline = 'ot' WHERE id = ${id}`],
        ["discipline_data_template_identity", (sp) => sp`UPDATE discipline_data_templates SET version = 2 WHERE id = ${id}`],
        ["discipline_data_template_signed", (sp) => sp`DELETE FROM discipline_data_templates WHERE id = ${id}`],
      ];
      for (const [message, body] of signed) {
        const err = await refused(tx, body);
        expect(err.code).toBe("23514");
        expect(err.message).toContain(message);
      }
      await tx`UPDATE discipline_data_templates SET published_at = now() WHERE id = ${id}`;
      const unpublish = await refused(tx, (sp) => sp`UPDATE discipline_data_templates SET published_at = NULL WHERE id = ${id}`);
      expect(unpublish.message).toContain("discipline_data_template_released");

      // A second live slp template is refused until the first is retired.
      const next = await template(tx, { version: 2 });
      await tx`UPDATE discipline_data_templates SET reviewed_by = ${reviewer}, reviewed_at = now() WHERE id = ${next}`;
      const twoLive = await refused(tx, (sp) => sp`UPDATE discipline_data_templates SET published_at = now() WHERE id = ${next}`);
      expect(twoLive.code).toBe("23505");
      await tx`UPDATE discipline_data_templates SET retired_at = now() WHERE id = ${id}`;
      const unretire = await refused(tx, (sp) => sp`UPDATE discipline_data_templates SET retired_at = NULL WHERE id = ${id}`);
      expect(unretire.message).toContain("discipline_data_template_released");
      await tx`UPDATE discipline_data_templates SET published_at = now() WHERE id = ${next}`;
      const duplicate = await refused(tx, (sp) => template(sp, { version: 2 }));
      expect(duplicate.code).toBe("23505");

      // A draft is deleted freely; the signer cannot be deleted; the creator can.
      const draft = await template(tx, { discipline: "tvi" });
      await tx`DELETE FROM discipline_data_templates WHERE id = ${draft}`;
      const signer = await refused(tx, (sp) => sp`DELETE FROM users WHERE id = ${reviewer}`);
      expect(signer.code).toBe("23503");
      await tx`DELETE FROM users WHERE id = ${f.teacherId}`;
      const [kept] = await tx<{ created_by: string | null; reviewed_by: string }[]>`
        SELECT created_by, reviewed_by FROM discipline_data_templates WHERE id = ${id}`;
      expect(kept).toEqual({ created_by: null, reviewed_by: reviewer });
    });
  });

  it("0487: one sheet per learner, date and side, for a learner in the tenant, with a named author", async () => {
    await rolledBack(async (tx) => {
      const a = await family(tx);
      const b = await family(tx);
      const first = await sheet(tx, { ...a, authorId: a.teacherId });
      expect(first.entries).toEqual([]);
      const again = await refused(tx, (sp) => sheet(sp, { ...a, authorId: a.teacherId }));
      expect(again.code).toBe("23505");
      await sheet(tx, { ...a, authorId: a.parentId, role: "home" });
      await sheet(tx, { ...a, authorId: a.teacherId, date: "2026-12-08" });
      const cross = await refused(tx, (sp) => sheet(sp, { tenantId: a.tenantId, learnerId: b.learnerId, authorId: a.teacherId }));
      expect(cross.code).toBe("23503");
      expect(cross.message).toContain("home_school_daily_sheet_scope");
      const anonymous = await refused(tx, (sp) => sheet(sp, { ...b, authorId: null }));
      expect(anonymous.code).toBe("23502");
      const side = await refused(tx, (sp) => sheet(sp, { ...b, authorId: b.teacherId, role: "clinic" }));
      expect(side.constraint_name).toBe("chk_home_school_daily_sheets_author_role");
      for (const entries of ['{}', 'null', '"note"']) {
        const err = await refused(tx, (sp) => sp`UPDATE home_school_daily_sheets
          SET entries = ${entries}::text::jsonb, updated_by = ${a.teacherId} WHERE id = ${first.id}`);
        expect(err.constraint_name, entries).toBe("chk_home_school_daily_sheets_entries");
      }
    });
  });

  it("0487: fixes the sheet's identity, requires an editor, sets updated_at, and goes with the learner", async () => {
    await rolledBack(async (tx) => {
      const a = await family(tx);
      const s = await sheet(tx, { ...a, authorId: a.teacherId });
      const fixed: Array<(sp: TransactionSql) => Promise<unknown>> = [
        (sp) => sp`UPDATE home_school_daily_sheets SET sheet_date = '2026-12-08' WHERE id = ${s.id}`,
        (sp) => sp`UPDATE home_school_daily_sheets SET author_role = 'home' WHERE id = ${s.id}`,
        (sp) => sp`UPDATE home_school_daily_sheets SET author_id = ${a.parentId} WHERE id = ${s.id}`,
        (sp) => sp`UPDATE home_school_daily_sheets SET created_at = now() - interval '1 day' WHERE id = ${s.id}`,
      ];
      for (const body of fixed) {
        const err = await refused(tx, body);
        expect(err.message).toContain("home_school_daily_sheet_fixed");
      }
      const noEditor = await refused(tx, (sp) => sp`UPDATE home_school_daily_sheets
        SET entries = '[{"kind": "mood", "value": "calm"}]'::jsonb WHERE id = ${s.id}`);
      expect(noEditor.message).toContain("home_school_daily_sheet_editor");
      const [edited] = await tx<{ updated_at: Date; updated_by: string }[]>`
        UPDATE home_school_daily_sheets
           SET entries = '[{"kind": "mood", "value": "calm"}]'::jsonb, updated_by = ${a.teacherId},
               updated_at = '2000-01-01T00:00:00Z'
         WHERE id = ${s.id} RETURNING updated_at, updated_by`;
      const [{ now }] = await tx<{ now: Date }[]>`SELECT now() AS now`;
      expect(edited!.updated_at.getTime()).toBe(now!.getTime());
      expect(edited!.updated_by).toBe(a.teacherId);

      // Deleting the author clears the reference and keeps the sheet.
      await tx`DELETE FROM users WHERE id = ${a.teacherId}`;
      const [kept] = await tx<{ author_id: string | null; updated_by: string | null }[]>`
        SELECT author_id, updated_by FROM home_school_daily_sheets WHERE id = ${s.id}`;
      expect(kept).toEqual({ author_id: null, updated_by: null });

      await tx`DELETE FROM learners WHERE id = ${a.learnerId}`;
      expect(await tx`SELECT 1 FROM home_school_daily_sheets WHERE id = ${s.id}`).toHaveLength(0);
    });
  });

  it("0487 as app_runtime: only its tenant's sheets, nothing without a tenant", async () => {
    if (!canActAsRuntime) return;
    await rolledBack(async (tx) => {
      const a = await family(tx);
      const b = await family(tx);
      const other = await sheet(tx, { ...b, authorId: b.teacherId });
      await tx`SET LOCAL ROLE app_runtime`;
      await tx`SELECT set_config('app.tenant_id', ${a.tenantId}, true)`;
      const own = await sheet(tx, { ...a, authorId: a.teacherId });
      const ids = (await tx<{ id: string }[]>`SELECT id FROM home_school_daily_sheets`).map((r) => r.id);
      expect(ids).toContain(own.id);
      expect(ids).not.toContain(other.id);
      const cross = await refused(tx, (sp) => sheet(sp, { ...b, authorId: b.teacherId, date: "2026-12-09" }));
      expect(["42501", "23503"]).toContain(cross.code);
      await tx`SELECT set_config('app.tenant_id', '', true)`;
      expect(await tx`SELECT 1 FROM home_school_daily_sheets`).toHaveLength(0);
    });
  });
});
