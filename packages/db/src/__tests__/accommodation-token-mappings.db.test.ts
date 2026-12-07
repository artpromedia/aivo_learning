/**
 * DB-10 (migration 0491): accommodation token mappings, a parent's
 * accommodations and unmapped items, against REAL Postgres.
 *
 * Checks: the token list is exactly SUPPORT_TOKENS; a rule is stored
 * normalized and inactive, becomes active only once signed (D5), and a
 * signed rule is never edited or deleted; `learners.parent_accommodations`
 * is an array; an unmapped item is scoped, has a plan exactly when it is not
 * a parent's, is listed once while open, stays resolved, and goes with the
 * learner; tenant isolation for app_runtime.
 *
 * Needs a migrated database (AIVO_TEST_DATABASE_URL, then DATABASE_URL);
 * skips without one, and fails under AIVO_REQUIRE_DB_CERTIFICATION=1.
 * Every case runs in a transaction that is rolled back.
 */
import { randomUUID } from "node:crypto";
import postgres, { type TransactionSql } from "postgres";
import { getTableConfig } from "drizzle-orm/pg-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { SUPPORT_TOKENS } from "@aivo/aivo-intelligence-contracts";
import { accommodationTokenMappings, learners, spedAccommodationUnmapped } from "../schema/index.js";

const url = process.env.AIVO_TEST_DATABASE_URL || process.env.DATABASE_URL;
const strict = process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1";
if (!url && strict) {
  throw new Error(
    "AIVO_REQUIRE_DB_CERTIFICATION=1 but neither AIVO_TEST_DATABASE_URL nor DATABASE_URL is set: the DB-10 suite must execute, not skip",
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

describe.runIf(!!url)("migration 0491 accommodation token mappings (DB-10, live Postgres)", () => {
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
      INSERT INTO tenants (name, type) VALUES (${`db10-${randomUUID()}`}, 'B2B_DISTRICT') RETURNING id`;
    const tenantId = tenant!.id;
    const parentId = await user(tx, tenantId, "PARENT");
    const staffId = await user(tx, tenantId, "CASE_MANAGER");
    const childId = await user(tx, tenantId, "LEARNER");
    const [row] = await tx<{ id: string }[]>`
      INSERT INTO learners (tenant_id, user_id, parent_id, name)
      VALUES (${tenantId}, ${childId}, ${parentId}, 'Learner') RETURNING id`;
    return { tenantId, learnerId: row!.id, parentId, staffId };
  }

  async function rule(
    tx: TransactionSql,
    r: { pattern?: string; match?: string; token?: string; params?: string; locale?: string; createdBy?: string | null; active?: boolean },
  ) {
    const [row] = await tx<{ id: string }[]>`
      INSERT INTO accommodation_token_mappings (pattern, match, support_token, params, locale, created_by, active)
      VALUES (${r.pattern ?? "extended time (1.5x)"}, ${r.match ?? "normalized_exact"}, ${r.token ?? "extended_time"},
              ${r.params ?? '{"factor": 1.5}'}::text::jsonb, ${r.locale ?? "en"}, ${r.createdBy ?? null}, ${r.active ?? false})
      RETURNING id`;
    return row!.id;
  }

  async function unmapped(
    tx: TransactionSql,
    u: { tenantId: string; learnerId: string; listedTo?: string | null },
    over: { planId?: string | null; source?: string; text?: string } = {},
  ) {
    const source = over.source ?? "iep";
    const planId = over.planId === undefined ? (source === "parent" ? null : randomUUID()) : over.planId;
    const [row] = await tx<{ id: string }[]>`
      INSERT INTO sped_accommodation_unmapped (tenant_id, learner_id, plan_id, text, source, listed_to)
      VALUES (${u.tenantId}, ${u.learnerId}, ${planId}, ${over.text ?? "Check-in with counselor each morning"}, ${source},
              ${u.listedTo ?? null})
      RETURNING id`;
    return row!.id;
  }

  it("matches the Drizzle schema, and the token check lists exactly SUPPORT_TOKENS", async () => {
    for (const table of [accommodationTokenMappings, spedAccommodationUnmapped]) {
      const name = getTableConfig(table).name;
      const cols = await sql<{ column_name: string }[]>`
        SELECT column_name FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = ${name} ORDER BY ordinal_position`;
      expect(cols.map((c) => c.column_name), name).toEqual(getTableConfig(table).columns.map((c) => c.name));
    }
    expect(getTableConfig(learners).columns.map((c) => c.name)).toContain("parent_accommodations");
    const [check] = await sql<{ def: string }[]>`
      SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint WHERE conname = 'chk_accommodation_token_mappings_token'`;
    expect([...check!.def.matchAll(/'([a-z_]+)'::/g)].map((m) => m[1]).sort()).toEqual([...SUPPORT_TOKENS].sort());
    expect(await sql`SELECT 1 FROM accommodation_token_mappings WHERE active`).toHaveLength(0);
  });

  it("stores a rule normalized and inactive; only a signed rule is active", async () => {
    await rolledBack(async (tx) => {
      const f = await family(tx);
      for (const [constraint, bad] of [
        ["chk_accommodation_token_mappings_pattern", { pattern: "Extended time (1.5x)" }],
        ["chk_accommodation_token_mappings_pattern", { pattern: " extra time" }],
        ["chk_accommodation_token_mappings_pattern", { pattern: "extra  time" }],
        ["chk_accommodation_token_mappings_pattern", { pattern: "" }],
        ["chk_accommodation_token_mappings_token", { token: "extra_time" }],
        ["chk_accommodation_token_mappings_match", { match: "regex" }],
        ["chk_accommodation_token_mappings_params", { params: "[1.5]" }],
        ["chk_accommodation_token_mappings_locale", { locale: "English" }],
        ["chk_accommodation_token_mappings_active_signed", { active: true }],
      ] as const) {
        const err = await refused(tx, (sp) => rule(sp, bad));
        expect(err.constraint_name, JSON.stringify(bad)).toBe(constraint);
      }
      const id = await rule(tx, { createdBy: f.staffId });
      const duplicate = await refused(tx, (sp) => rule(sp, {}));
      expect(duplicate.code).toBe("23505");
      await rule(tx, { locale: "es-MX", pattern: "tiempo extendido", match: "keyword", params: "{}" });
      const activateUnsigned = await refused(tx, (sp) => sp`UPDATE accommodation_token_mappings SET active = true WHERE id = ${id}`);
      expect(activateUnsigned.constraint_name).toBe("chk_accommodation_token_mappings_active_signed");
      const halfSigned = await refused(tx, (sp) => sp`UPDATE accommodation_token_mappings SET reviewed_by = ${f.staffId} WHERE id = ${id}`);
      expect(halfSigned.constraint_name).toBe("chk_accommodation_token_mappings_review_set_together");
      // An unsigned rule can still be edited or deleted.
      await tx`UPDATE accommodation_token_mappings SET params = '{"factor": 2}'::jsonb WHERE id = ${id}`;
      const draft = await rule(tx, { pattern: "calculator", match: "keyword", token: "calculator", params: "{}" });
      await tx`DELETE FROM accommodation_token_mappings WHERE id = ${draft}`;
      await tx`UPDATE accommodation_token_mappings SET reviewed_by = ${f.staffId}, reviewed_at = now(), active = true WHERE id = ${id}`;
    });
  });

  it("never edits or deletes a signed rule; it can be deactivated; its signer cannot be deleted", async () => {
    await rolledBack(async (tx) => {
      const f = await family(tx);
      const reviewer = await user(tx, f.tenantId, "SPED_LEAD");
      const id = await rule(tx, { createdBy: f.staffId });
      await tx`UPDATE accommodation_token_mappings SET reviewed_by = ${reviewer}, reviewed_at = now(), active = true WHERE id = ${id}`;
      for (const body of [
        (sp: TransactionSql) => sp`UPDATE accommodation_token_mappings SET params = '{"factor": 2}'::jsonb WHERE id = ${id}`,
        (sp: TransactionSql) => sp`UPDATE accommodation_token_mappings SET pattern = 'extended time' WHERE id = ${id}`,
        (sp: TransactionSql) => sp`UPDATE accommodation_token_mappings SET support_token = 'breaks' WHERE id = ${id}`,
        (sp: TransactionSql) => sp`UPDATE accommodation_token_mappings SET reviewed_by = ${f.staffId} WHERE id = ${id}`,
        (sp: TransactionSql) => sp`DELETE FROM accommodation_token_mappings WHERE id = ${id}`,
      ]) {
        const err = await refused(tx, body);
        expect(err.message).toContain("accommodation_token_mapping_signed");
      }
      await tx`UPDATE accommodation_token_mappings SET active = false WHERE id = ${id}`;
      await tx`UPDATE accommodation_token_mappings SET active = true WHERE id = ${id}`;
      const signer = await refused(tx, (sp) => sp`DELETE FROM users WHERE id = ${reviewer}`);
      expect(signer.code).toBe("23503");
      await tx`DELETE FROM users WHERE id = ${f.staffId}`;
      const [row] = await tx<{ created_by: string | null; reviewed_by: string }[]>`
        SELECT created_by, reviewed_by FROM accommodation_token_mappings WHERE id = ${id}`;
      expect(row).toEqual({ created_by: null, reviewed_by: reviewer });
    });
  });

  it("parent accommodations are an array when set", async () => {
    await rolledBack(async (tx) => {
      const f = await family(tx);
      await tx`UPDATE learners SET parent_accommodations = '[{"token": "breaks", "params": {}, "text": "Short breaks"}]'::jsonb WHERE id = ${f.learnerId}`;
      await tx`UPDATE learners SET parent_accommodations = NULL WHERE id = ${f.learnerId}`;
      for (const bad of ['{"token": "breaks"}', '"breaks"', "null"]) {
        const err = await refused(tx, (sp) => sp`UPDATE learners SET parent_accommodations = ${bad}::text::jsonb WHERE id = ${f.learnerId}`);
        expect(err.constraint_name, bad).toBe("chk_learners_parent_accommodations");
      }
    });
  });

  it("unmapped items: scoped, a plan exactly when not a parent's, listed once while open, resolved for good", async () => {
    await rolledBack(async (tx) => {
      const f = await family(tx);
      const other = await family(tx);
      const cross = await refused(tx, (sp) => unmapped(sp, { tenantId: f.tenantId, learnerId: other.learnerId }));
      expect(cross.message).toContain("sped_accommodation_unmapped_scope");
      for (const over of [{ source: "parent", planId: randomUUID() }, { source: "iep", planId: null }, { source: "section_504", planId: null }]) {
        const err = await refused(tx, (sp) => unmapped(sp, f, over));
        expect(err.constraint_name, JSON.stringify(over)).toBe("chk_sped_accommodation_unmapped_plan");
      }
      const badSource = await refused(tx, (sp) => unmapped(sp, f, { source: "teacher", planId: randomUUID() }));
      expect(badSource.constraint_name).toBe("chk_sped_accommodation_unmapped_source");

      const planId = randomUUID();
      const id = await unmapped(tx, { ...f, listedTo: f.staffId }, { planId });
      const again = await refused(tx, (sp) => unmapped(sp, f, { planId, text: "  check-in with COUNSELOR each morning " }));
      expect(again.code).toBe("23505");
      await unmapped(tx, f, { source: "parent", text: "Check-in with counselor each morning" });
      await unmapped(tx, f, { source: "section_504" });

      const reword = await refused(tx, (sp) => sp`UPDATE sped_accommodation_unmapped SET text = 'Other' WHERE id = ${id}`);
      expect(reword.message).toContain("sped_accommodation_unmapped_fixed");
      await tx`UPDATE sped_accommodation_unmapped SET listed_to = ${f.parentId} WHERE id = ${id}`;
      await tx`UPDATE sped_accommodation_unmapped SET resolved_at = now() WHERE id = ${id}`;
      const reopen = await refused(tx, (sp) => sp`UPDATE sped_accommodation_unmapped SET resolved_at = NULL WHERE id = ${id}`);
      expect(reopen.message).toContain("sped_accommodation_unmapped_fixed");
      await unmapped(tx, f, { planId });

      await tx`DELETE FROM learners WHERE id = ${f.learnerId}`;
      expect(await tx`SELECT 1 FROM sped_accommodation_unmapped WHERE learner_id = ${f.learnerId}`).toHaveLength(0);
    });
  });

  it("as app_runtime: only its tenant's unmapped items, nothing without a tenant", async () => {
    if (!canActAsRuntime) return;
    await rolledBack(async (tx) => {
      const a = await family(tx);
      const b = await family(tx);
      const other = await unmapped(tx, b);
      await tx`SET LOCAL ROLE app_runtime`;
      await tx`SELECT set_config('app.tenant_id', ${a.tenantId}, true)`;
      const own = await unmapped(tx, a);
      const ids = (await tx<{ id: string }[]>`SELECT id FROM sped_accommodation_unmapped`).map((r) => r.id);
      expect(ids).toEqual([own]);
      expect(ids).not.toContain(other);
      const cross = await refused(tx, (sp) => unmapped(sp, b, { text: "Other wording" }));
      expect(["42501", "23503"]).toContain(cross.code);
      await tx`SELECT set_config('app.tenant_id', '', true)`;
      expect(await tx`SELECT 1 FROM sped_accommodation_unmapped`).toHaveLength(0);
    });
  });
});
