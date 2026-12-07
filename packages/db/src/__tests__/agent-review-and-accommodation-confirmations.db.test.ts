/**
 * DB-19 and DB-22 (migrations 0494 and 0495; decision D5 as amended
 * 2026-12-06), against REAL Postgres.
 *
 * 0494: a mapping rule or a discipline template is released on a person's
 * sign-off or on a recorded agent review (writer and reviewer are different
 * runs; batch of the row's own table); an agent-checked row is never edited
 * or deleted; a batch's audit samples at least min(50, batch size) and more
 * than 2 unfit must withdraw it; withdrawal deactivates the batch's rules,
 * retires its published templates and blocks releasing them again; a
 * person's sign-off columns are never used for the agent review.
 * 0495: an adult's decision on a mapped accommodation is scoped to the
 * learner and plan, made by the case manager (IEP, 504) or the parent (a
 * parent's item), from an active rule for the same token, live once, never
 * edited, superseded once; tenant isolation for app_runtime.
 * Both migrations roll back and re-apply.
 *
 * Needs a migrated database (AIVO_TEST_DATABASE_URL, then DATABASE_URL);
 * skips without one, and fails under AIVO_REQUIRE_DB_CERTIFICATION=1.
 * Every case runs in a transaction that is rolled back.
 */
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postgres, { type TransactionSql } from "postgres";
import { getTableConfig } from "drizzle-orm/pg-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { SUPPORT_TOKENS } from "@aivo/aivo-intelligence-contracts";
import {
  accommodationTokenMappings,
  agentReviewBatches,
  AGENT_REVIEW_SCOPES,
  disciplineDataTemplates,
  spedAccommodationConfirmations,
} from "../schema/index.js";

const url = process.env.AIVO_TEST_DATABASE_URL || process.env.DATABASE_URL;
const strict = process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1";
if (!url && strict) {
  throw new Error(
    "AIVO_REQUIRE_DB_CERTIFICATION=1 but neither AIVO_TEST_DATABASE_URL nor DATABASE_URL is set: the DB-19/DB-22 suite must execute, not skip",
  );
}

const DB_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (rel: string) => readFileSync(path.join(DB_ROOT, rel), "utf8");
const ROLLBACK = new Error("rollback");
const FIELDS = JSON.stringify([{ key: "target_sound", label: "Target sound", type: "text" }]);

interface PgError {
  code?: string;
  message?: string;
  constraint_name?: string;
}

async function run(tx: TransactionSql, file: string): Promise<void> {
  for (const statement of file.split("--> statement-breakpoint")) {
    if (statement.trim()) await tx.unsafe(statement);
  }
}

async function refused(tx: TransactionSql, body: (sp: TransactionSql) => Promise<unknown>): Promise<PgError> {
  try {
    await tx.savepoint(body);
  } catch (err) {
    return err as PgError;
  }
  throw new Error("expected the statement to be refused");
}

describe.runIf(!!url)("migrations 0494 agent review batches and 0495 accommodation confirmations (live Postgres)", () => {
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
      INSERT INTO tenants (name, type) VALUES (${`db19-${randomUUID()}`}, 'B2B_DISTRICT') RETURNING id`;
    const tenantId = tenant!.id;
    const parentId = await user(tx, tenantId, "PARENT");
    const caseManagerId = await user(tx, tenantId, "CASE_MANAGER");
    const childId = await user(tx, tenantId, "LEARNER");
    const [row] = await tx<{ id: string }[]>`
      INSERT INTO learners (tenant_id, user_id, parent_id, name)
      VALUES (${tenantId}, ${childId}, ${parentId}, 'Learner') RETURNING id`;
    return { tenantId, learnerId: row!.id, parentId, caseManagerId };
  }

  async function plan(tx: TransactionSql, f: { tenantId: string; learnerId: string }, planType: string) {
    const [row] = await tx<{ id: string }[]>`
      INSERT INTO sped_iep_plans (tenant_id, district_id, school_id, learner_id, plan_type)
      VALUES (${f.tenantId}, ${randomUUID()}, ${randomUUID()}, ${f.learnerId}, ${planType}) RETURNING id`;
    return row!.id;
  }

  async function batch(tx: TransactionSql, scope: string) {
    const name = `test-${scope.slice(0, 4)}-${randomUUID()}`;
    await tx`INSERT INTO agent_review_batches (batch, scope) VALUES (${name}, ${scope})`;
    return name;
  }

  type Review = { writer?: string; reviewer?: string; batch: string | null };

  async function rule(tx: TransactionSql, pattern: string, review: Review | null, over: { token?: string; active?: boolean } = {}) {
    const [row] = await tx<{ id: string }[]>`
      INSERT INTO accommodation_token_mappings
        (pattern, match, support_token, params, agent_writer, agent_reviewer, agent_reviewed_at, agent_batch, active)
      VALUES (${pattern}, 'normalized_exact', ${over.token ?? "extended_time"}, '{}'::jsonb,
              ${review ? (review.writer ?? "writer-run-1") : null}, ${review ? (review.reviewer ?? "reviewer-run-1") : null},
              ${review ? new Date() : null}, ${review ? review.batch : null}, ${over.active ?? false})
      RETURNING id`;
    return row!.id;
  }

  async function template(tx: TransactionSql, version: number, review: Review | null, published = false) {
    const [row] = await tx<{ id: string }[]>`
      INSERT INTO discipline_data_templates
        (discipline, version, fields, agent_writer, agent_reviewer, agent_reviewed_at, agent_batch, published_at)
      VALUES ('ot', ${version}, ${FIELDS}::text::jsonb,
              ${review ? (review.writer ?? "writer-run-1") : null}, ${review ? (review.reviewer ?? "reviewer-run-1") : null},
              ${review ? new Date(Date.now() - 1000) : null}, ${review ? review.batch : null}, ${published ? new Date() : null})
      RETURNING id`;
    return row!.id;
  }

  async function decision(
    tx: TransactionSql,
    f: { tenantId: string; learnerId: string; caseManagerId: string; parentId: string },
    over: {
      planId?: string | null;
      source?: string;
      text?: string;
      mappingId?: string | null;
      token?: string;
      decision?: string;
      by?: string | null;
      role?: string;
    } = {},
  ) {
    const source = over.source ?? "iep";
    const role = over.role ?? (source === "parent" ? "parent" : "case_manager");
    const by = over.by === undefined ? (role === "parent" ? f.parentId : f.caseManagerId) : over.by;
    const [row] = await tx<{ id: string }[]>`
      INSERT INTO sped_accommodation_confirmations
        (tenant_id, learner_id, plan_id, source, accommodation_text, mapping_id, support_token, decision, decided_by, decided_role)
      VALUES (${f.tenantId}, ${f.learnerId}, ${over.planId ?? null}, ${source}, ${over.text ?? "Extended time (1.5x)"},
              ${over.mappingId ?? null}, ${over.token ?? "extended_time"}, ${over.decision ?? "confirmed"}, ${by}, ${role})
      RETURNING id`;
    return row!.id;
  }

  it("matches the Drizzle schema; the sample rule is the content pack's; tokens are SUPPORT_TOKENS", async () => {
    for (const table of [agentReviewBatches, accommodationTokenMappings, disciplineDataTemplates, spedAccommodationConfirmations]) {
      const name = getTableConfig(table).name;
      const cols = await sql<{ column_name: string }[]>`
        SELECT column_name FROM information_schema.columns
         WHERE table_schema = 'public' AND table_name = ${name} ORDER BY ordinal_position`;
      expect(cols.map((c) => c.column_name), name).toEqual(getTableConfig(table).columns.map((c) => c.name));
    }
    const floor = readFileSync(path.join(DB_ROOT, "..", "content-pack", "src", "validate-floor.ts"), "utf8");
    expect(floor).toMatch(/AGENT_BATCH_SAMPLE_SIZE = 50\b/);
    expect(floor).toMatch(/AGENT_BATCH_MAX_UNFIT = 2\b/);
    const up = read("drizzle/0494_agent_review_batches.sql");
    expect(up).toContain("LEAST(50, members)");
    expect(up).toContain(`"audit_unfit" <= 2 OR "withdrawn_at" IS NOT NULL`);
    const [scope] = await sql<{ def: string }[]>`
      SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint WHERE conname = 'chk_agent_review_batches_scope'`;
    expect([...scope!.def.matchAll(/'([a-z_]+)'::/g)].map((m) => m[1]).sort()).toEqual([...AGENT_REVIEW_SCOPES].sort());
    const [tokens] = await sql<{ def: string }[]>`
      SELECT pg_get_constraintdef(oid) AS def FROM pg_constraint WHERE conname = 'chk_sped_accommodation_confirmations_token'`;
    expect([...tokens!.def.matchAll(/'([a-z_]+)'::/g)].map((m) => m[1]).sort()).toEqual([...SUPPORT_TOKENS].sort());
  });

  it("releases a rule on a recorded agent review from a separate run, never on half a record", async () => {
    await rolledBack(async (tx) => {
      const b = await batch(tx, "accommodation_token_mappings");
      const unreviewed = await refused(tx, (sp) => rule(sp, "extended time", null, { active: true }));
      expect(unreviewed.constraint_name).toBe("chk_accommodation_token_mappings_active_signed");
      for (const bad of [
        { writer: "run-7", reviewer: "run-7", batch: b },
        { writer: "Run-7 ", reviewer: "run-7", batch: b },
        { writer: "  ", reviewer: "run-8", batch: b },
        { writer: "run-7", reviewer: "run-8", batch: null },
      ]) {
        const err = await refused(tx, (sp) => rule(sp, "extended time", bad, { active: true }));
        expect(err.constraint_name, JSON.stringify(bad)).toBe("chk_accommodation_token_mappings_agent_review");
      }
      const id = await rule(tx, "extended time", { batch: b }, { active: true });
      const [row] = await tx<{ reviewed_by: string | null; reviewed_at: Date | null }[]>`
        SELECT reviewed_by, reviewed_at FROM accommodation_token_mappings WHERE id = ${id}`;
      expect(row).toEqual({ reviewed_by: null, reviewed_at: null });
      const otherScope = await batch(tx, "discipline_data_templates");
      const wrong = await refused(tx, (sp) => rule(sp, "breaks as needed", { batch: otherScope }));
      expect(wrong.message).toContain("agent_review_batch_scope");
    });
  });

  it("never edits or deletes an agent-checked rule or template; a person may still sign it", async () => {
    await rolledBack(async (tx) => {
      const f = await family(tx);
      const rb = await batch(tx, "accommodation_token_mappings");
      const tb = await batch(tx, "discipline_data_templates");
      const r = await rule(tx, "extended time", { batch: rb }, { active: true });
      const t = await template(tx, 1, { batch: tb }, true);
      for (const body of [
        (sp: TransactionSql) => sp`UPDATE accommodation_token_mappings SET params = '{"factor": 2}'::jsonb WHERE id = ${r}`,
        (sp: TransactionSql) => sp`UPDATE accommodation_token_mappings SET support_token = 'breaks' WHERE id = ${r}`,
        (sp: TransactionSql) => sp`UPDATE accommodation_token_mappings SET agent_reviewer = 'reviewer-run-2' WHERE id = ${r}`,
        (sp: TransactionSql) => sp`DELETE FROM accommodation_token_mappings WHERE id = ${r}`,
        (sp: TransactionSql) => sp`UPDATE discipline_data_templates SET fields = '[{"key":"x"}]'::jsonb WHERE id = ${t}`,
        (sp: TransactionSql) => sp`UPDATE discipline_data_templates SET agent_reviewed_at = now() WHERE id = ${t}`,
        (sp: TransactionSql) => sp`DELETE FROM discipline_data_templates WHERE id = ${t}`,
      ]) {
        const err = await refused(tx, body);
        expect(err.message).toMatch(/agent_reviewed_row_(fixed|kept)/);
      }
      await tx`UPDATE accommodation_token_mappings SET active = false WHERE id = ${r}`;
      await tx`UPDATE accommodation_token_mappings SET reviewed_by = ${f.caseManagerId}, reviewed_at = now(), active = true WHERE id = ${r}`;
      // An unpublished draft can still be edited and deleted before any review.
      const draft = await template(tx, 2, null);
      await tx`UPDATE discipline_data_templates SET fields = '[{"key":"y"}]'::jsonb WHERE id = ${draft}`;
      await tx`DELETE FROM discipline_data_templates WHERE id = ${draft}`;
      const early = await refused(tx, (sp) => sp`
        INSERT INTO discipline_data_templates (discipline, version, fields, agent_writer, agent_reviewer, agent_reviewed_at, agent_batch, published_at)
        VALUES ('pt', 1, ${FIELDS}::text::jsonb, 'w', 'r', now(), ${tb}, now() - interval '1 hour')`);
      expect(early.constraint_name).toBe("chk_discipline_data_templates_published_reviewed");
    });
  });

  it("audits a batch once, on a large enough sample; a failed audit withdraws it and its rows for good", async () => {
    await rolledBack(async (tx) => {
      const rb = await batch(tx, "accommodation_token_mappings");
      const rules: string[] = [];
      for (let i = 0; i < 60; i++) rules.push(await rule(tx, `accommodation ${i}`, { batch: rb }, { active: true }));
      const tb = await batch(tx, "discipline_data_templates");
      const t = await template(tx, 1, { batch: tb }, true);

      const small = await refused(tx, (sp) => sp`
        UPDATE agent_review_batches SET audit_sample_size = 49, audit_unfit = 0, audited_on = '2026-12-06', auditor_role = 'special educator'
         WHERE batch = ${rb}`);
      expect(small.message).toContain("agent_review_batch_sample");
      const half = await refused(tx, (sp) => sp`UPDATE agent_review_batches SET audit_sample_size = 50 WHERE batch = ${rb}`);
      expect(half.constraint_name).toBe("chk_agent_review_batches_audit_set_together");
      const unwithdrawn = await refused(tx, (sp) => sp`
        UPDATE agent_review_batches SET audit_sample_size = 50, audit_unfit = 3, audited_on = '2026-12-06', auditor_role = 'special educator'
         WHERE batch = ${rb}`);
      expect(unwithdrawn.constraint_name).toBe("chk_agent_review_batches_failed_withdrawn");

      await tx`
        UPDATE agent_review_batches
           SET audit_sample_size = 50, audit_unfit = 3, audited_on = '2026-12-06', auditor_role = 'special educator',
               withdrawn_at = now(), withdrawn_reason = '3 of 50 sampled rules mapped to the wrong token'
         WHERE batch = ${rb}`;
      const [{ active }] = await tx<{ active: number }[]>`
        SELECT count(*)::int AS active FROM accommodation_token_mappings WHERE agent_batch = ${rb} AND active`;
      expect(active).toBe(0);
      const reactivate = await refused(tx, (sp) => sp`UPDATE accommodation_token_mappings SET active = true WHERE id = ${rules[0]}`);
      expect(reactivate.message).toContain("agent_review_batch_withdrawn");
      const join = await refused(tx, (sp) => rule(sp, "late rule", { batch: rb }, { active: true }));
      expect(join.message).toContain("agent_review_batch_withdrawn");
      for (const body of [
        (sp: TransactionSql) => sp`UPDATE agent_review_batches SET audit_unfit = 2 WHERE batch = ${rb}`,
        (sp: TransactionSql) => sp`UPDATE agent_review_batches SET withdrawn_at = NULL, withdrawn_reason = NULL WHERE batch = ${rb}`,
        (sp: TransactionSql) => sp`UPDATE agent_review_batches SET scope = 'discipline_data_templates' WHERE batch = ${rb}`,
      ]) {
        const err = await refused(tx, body);
        expect(err.message).toMatch(/agent_review_batch_(audited|withdrawn|identity)/);
      }

      await tx`UPDATE agent_review_batches SET withdrawn_at = now(), withdrawn_reason = 'checks found a missing field' WHERE batch = ${tb}`;
      const [retired] = await tx<{ retired: boolean }[]>`
        SELECT retired_at IS NOT NULL AS retired FROM discipline_data_templates WHERE id = ${t}`;
      expect(retired!.retired).toBe(true);
      const draft = await template(tx, 2, { batch: tb });
      const publish = await refused(tx, (sp) => sp`UPDATE discipline_data_templates SET published_at = now() WHERE id = ${draft}`);
      expect(publish.message).toContain("agent_review_batch_withdrawn");

      // A passing audit is recorded once; a batch of 3 is sampled whole.
      const small3 = await batch(tx, "accommodation_token_mappings");
      for (let i = 0; i < 3; i++) await rule(tx, `small batch ${i}`, { batch: small3 }, { active: true });
      const over = await refused(tx, (sp) => sp`
        UPDATE agent_review_batches SET audit_sample_size = 4, audit_unfit = 0, audited_on = '2026-12-06', auditor_role = 'SLP'
         WHERE batch = ${small3}`);
      expect(over.message).toContain("agent_review_batch_sample");
      await tx`
        UPDATE agent_review_batches SET audit_sample_size = 3, audit_unfit = 0, audited_on = '2026-12-06', auditor_role = 'SLP'
         WHERE batch = ${small3}`;
    });
  });

  it("a confirmation is the learner's, made by the right adult, from an active rule for the same token", async () => {
    await rolledBack(async (tx) => {
      const f = await family(tx);
      const other = await family(tx);
      const rb = await batch(tx, "accommodation_token_mappings");
      const active = await rule(tx, "extended time (1.5x)", { batch: rb }, { active: true });
      const inactive = await rule(tx, "extra time", { batch: rb });
      const iep = await plan(tx, f, "iep");
      const s504 = await plan(tx, f, "section_504");

      await decision(tx, f, { planId: iep, mappingId: active });
      await decision(tx, f, { planId: s504, source: "section_504", mappingId: active });
      await decision(tx, f, { source: "parent", token: "breaks", text: "Short breaks", decision: "declined" });

      const cases: [string, Parameters<typeof decision>[2], string][] = [
        ["plan for a parent item", { source: "parent", planId: randomUUID() }, "chk_sped_accommodation_confirmations_plan"],
        ["no plan for an IEP item", { planId: null }, "chk_sped_accommodation_confirmations_plan"],
        ["parent decides an IEP item", { planId: iep, role: "parent", by: f.parentId }, "chk_sped_accommodation_confirmations_role"],
        ["case manager decides a parent item", { source: "parent", role: "case_manager", by: f.caseManagerId }, "chk_sped_accommodation_confirmations_role"],
        ["unknown token", { planId: iep, token: "extra_time" }, "chk_sped_accommodation_confirmations_token"],
        ["unknown decision", { planId: iep, decision: "maybe" }, "chk_sped_accommodation_confirmations_decision"],
        ["blank wording", { planId: iep, text: "  " }, "chk_sped_accommodation_confirmations_text"],
      ];
      for (const [label, over, constraint] of cases) {
        const err = await refused(tx, (sp) => decision(sp, f, over));
        expect(err.constraint_name, label).toBe(constraint);
      }
      const nobody = await refused(tx, (sp) => decision(sp, f, { planId: iep, by: null, text: "Other" }));
      expect(nobody.message).toContain("sped_accommodation_confirmation_decider");
      const wrongType = await refused(tx, (sp) => decision(sp, f, { planId: s504, text: "Other" }));
      expect(wrongType.message).toContain("sped_accommodation_confirmation_plan_type");
      const parentOnPlan = await refused(tx, (sp) => decision(sp, f, { source: "parent", planId: iep, text: "Other" }));
      expect(parentOnPlan.message).toContain("sped_accommodation_confirmation_plan_type");
      const othersPlan = await plan(tx, other, "iep");
      const cross = await refused(tx, (sp) => decision(sp, f, { planId: othersPlan }));
      expect(cross.message).toContain("sped_accommodation_confirmation_plan_scope");
      const wrongLearner = await refused(tx, (sp) => decision(sp, { ...f, tenantId: other.tenantId }, { planId: iep }));
      expect(wrongLearner.message).toContain("sped_accommodation_confirmation_scope");
      const fromInactive = await refused(tx, (sp) => decision(sp, f, { planId: iep, mappingId: inactive, text: "Extra time" }));
      expect(fromInactive.message).toContain("sped_accommodation_confirmation_mapping");
      const otherToken = await refused(tx, (sp) => decision(sp, f, { planId: iep, mappingId: active, token: "breaks", text: "Other" }));
      expect(otherToken.message).toContain("sped_accommodation_confirmation_mapping");
    });
  });

  it("one live decision per item and token; never edited, superseded once; goes with the learner", async () => {
    await rolledBack(async (tx) => {
      const f = await family(tx);
      const iep = await plan(tx, f, "iep");
      const first = await decision(tx, f, { planId: iep });
      const again = await refused(tx, (sp) => decision(sp, f, { planId: iep, text: "  extended TIME (1.5x) " }));
      expect(again.code).toBe("23505");
      for (const body of [
        (sp: TransactionSql) => sp`UPDATE sped_accommodation_confirmations SET decision = 'declined' WHERE id = ${first}`,
        (sp: TransactionSql) => sp`UPDATE sped_accommodation_confirmations SET decided_by = ${f.parentId} WHERE id = ${first}`,
      ]) {
        const err = await refused(tx, body);
        expect(err.message).toContain("sped_accommodation_confirmation_fixed");
      }
      await tx`UPDATE sped_accommodation_confirmations SET superseded_at = now() WHERE id = ${first}`;
      const reopen = await refused(tx, (sp) => sp`UPDATE sped_accommodation_confirmations SET superseded_at = NULL WHERE id = ${first}`);
      expect(reopen.message).toContain("sped_accommodation_confirmation_fixed");
      const second = await decision(tx, f, { planId: iep, decision: "declined" });
      await tx`DELETE FROM users WHERE id = ${f.caseManagerId}`;
      const [row] = await tx<{ decided_by: string | null }[]>`SELECT decided_by FROM sped_accommodation_confirmations WHERE id = ${second}`;
      expect(row!.decided_by).toBeNull();
      await tx`DELETE FROM learners WHERE id = ${f.learnerId}`;
      expect(await tx`SELECT 1 FROM sped_accommodation_confirmations WHERE learner_id = ${f.learnerId}`).toHaveLength(0);
    });
  });

  it("as app_runtime: only its tenant's decisions, nothing without a tenant", async () => {
    if (!canActAsRuntime) return;
    await rolledBack(async (tx) => {
      const a = await family(tx);
      const b = await family(tx);
      const other = await decision(tx, b, { source: "parent" });
      await tx`SET LOCAL ROLE app_runtime`;
      await tx`SELECT set_config('app.tenant_id', ${a.tenantId}, true)`;
      const own = await decision(tx, a, { source: "parent" });
      const ids = (await tx<{ id: string }[]>`SELECT id FROM sped_accommodation_confirmations`).map((r) => r.id);
      expect(ids).toEqual([own]);
      expect(ids).not.toContain(other);
      const cross = await refused(tx, (sp) => decision(sp, b, { source: "parent", text: "Other wording" }));
      expect(["42501", "23503"]).toContain(cross.code);
      await tx`SELECT set_config('app.tenant_id', '', true)`;
      expect(await tx`SELECT 1 FROM sped_accommodation_confirmations`).toHaveLength(0);
    });
  });

  it("both migrations roll back and re-apply; 0494 down stops while a release rests on an agent review alone", async () => {
    await rolledBack(async (tx) => {
      // The down and up files add and drop foreign keys, which lock the
      // referenced tables. Take those locks first, in the order the other
      // suites insert, so a parallel suite waits instead of deadlocking.
      await tx`LOCK TABLE tenants, users, learners, sped_iep_plans, accommodation_token_mappings, discipline_data_templates IN SHARE ROW EXCLUSIVE MODE`;
      const rb = await batch(tx, "accommodation_token_mappings");
      const r = await rule(tx, "extended time", { batch: rb }, { active: true });
      await run(tx, read("drizzle/down/0495_sped_accommodation_confirmations.down.sql"));
      const blocked = await refused(tx, (sp) => run(sp, read("drizzle/down/0494_agent_review_batches.down.sql")));
      expect(blocked.message).toContain("0494 down: 1 active mapping rules and 0 published templates");
      await tx`UPDATE accommodation_token_mappings SET active = false WHERE id = ${r}`;
      await run(tx, read("drizzle/down/0494_agent_review_batches.down.sql"));
      expect(await tx`SELECT to_regclass('agent_review_batches') AS t`).toEqual([{ t: null }]);
      const stillSigned = await refused(tx, (sp) => sp`UPDATE accommodation_token_mappings SET active = true WHERE id = ${r}`);
      expect(stillSigned.constraint_name).toBe("chk_accommodation_token_mappings_active_signed");
      await run(tx, read("drizzle/0494_agent_review_batches.sql"));
      await run(tx, read("drizzle/0495_sped_accommodation_confirmations.sql"));
      const again = await batch(tx, "discipline_data_templates");
      await template(tx, 1, { batch: again }, true);
    });
  });
});
