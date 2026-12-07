/**
 * DB-21 (migration 0492): interventions belong to a tenant and can be tied
 * to the learner's MTSS plan, against REAL Postgres.
 *
 * Checks: an intervention takes its learner's tenant when a writer leaves it
 * out and refuses another tenant; it can be tied only to the same learner's
 * MTSS plan, at that plan's tier; the migration rolls back, re-applies and
 * backfills the tenant from the learner.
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
import { interventions } from "../schema/index.js";

const url = process.env.AIVO_TEST_DATABASE_URL || process.env.DATABASE_URL;
if (!url && process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1") {
  throw new Error(
    "AIVO_REQUIRE_DB_CERTIFICATION=1 but neither AIVO_TEST_DATABASE_URL nor DATABASE_URL is set: the DB-21 suite must execute, not skip",
  );
}

const DB_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (rel: string) => readFileSync(path.join(DB_ROOT, rel), "utf8");
const ROLLBACK = new Error("rollback");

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

describe.runIf(!!url)("migration 0492 intervention plan links (DB-21, live Postgres)", () => {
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

  async function learner(tx: TransactionSql, tenantId?: string) {
    if (!tenantId) {
      const [tenant] = await tx<{ id: string }[]>`
        INSERT INTO tenants (name, type) VALUES (${`db21-${randomUUID()}`}, 'B2B_DISTRICT') RETURNING id`;
      tenantId = tenant!.id;
    }
    const [parent] = await tx<{ id: string }[]>`
      INSERT INTO users (tenant_id, email, name, role)
      VALUES (${tenantId}, ${`p-${randomUUID()}@example.test`}, 'Parent', 'PARENT') RETURNING id`;
    const [child] = await tx<{ id: string }[]>`
      INSERT INTO users (tenant_id, email, name, role)
      VALUES (${tenantId}, ${`l-${randomUUID()}@example.test`}, 'Learner', 'LEARNER') RETURNING id`;
    const [row] = await tx<{ id: string }[]>`
      INSERT INTO learners (tenant_id, user_id, parent_id, name)
      VALUES (${tenantId}, ${child!.id}, ${parent!.id}, 'Learner') RETURNING id`;
    return { tenantId, learnerId: row!.id };
  }

  async function plan(tx: TransactionSql, s: { tenantId: string; learnerId: string }, planType: string) {
    const [row] = await tx<{ id: string }[]>`
      INSERT INTO sped_iep_plans (tenant_id, district_id, school_id, learner_id, plan_type)
      VALUES (${s.tenantId}, ${randomUUID()}, ${randomUUID()}, ${s.learnerId}, ${planType}) RETURNING id`;
    return row!.id;
  }

  async function intervention(
    tx: TransactionSql,
    s: { learnerId: string },
    over: { tenantId?: string | null; planId?: string | null; tier?: number } = {},
  ) {
    const [row] = await tx<{ id: string; tenant_id: string }[]>`
      INSERT INTO interventions (learner_id, type, tier, start_date, tenant_id, sped_plan_id)
      VALUES (${s.learnerId}, 'reading', ${over.tier ?? 2}, '2026-09-01', ${over.tenantId ?? null}, ${over.planId ?? null})
      RETURNING id, tenant_id`;
    return row!;
  }

  it("matches the Drizzle schema; the tenant is NOT NULL", async () => {
    const name = getTableConfig(interventions).name;
    const cols = await sql<{ column_name: string }[]>`
      SELECT column_name FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = ${name} ORDER BY ordinal_position`;
    expect(cols.map((c) => c.column_name)).toEqual(getTableConfig(interventions).columns.map((c) => c.name));
    const [notNull] = await sql<{ is_nullable: string }[]>`
      SELECT is_nullable FROM information_schema.columns WHERE table_name = 'interventions' AND column_name = 'tenant_id'`;
    expect(notNull!.is_nullable).toBe("NO");
  });

  it("an intervention takes its learner's tenant and refuses another", async () => {
    await rolledBack(async (tx) => {
      const a = await learner(tx);
      const b = await learner(tx);
      expect((await intervention(tx, a)).tenant_id).toBe(a.tenantId);
      expect((await intervention(tx, a, { tenantId: a.tenantId })).tenant_id).toBe(a.tenantId);
      const cross = await refused(tx, (sp) => intervention(sp, a, { tenantId: b.tenantId }));
      expect(cross.message).toContain("intervention_scope");
      const { id } = await intervention(tx, a);
      const move = await refused(tx, (sp) => sp`UPDATE interventions SET tenant_id = ${b.tenantId} WHERE id = ${id}`);
      expect(move.message).toContain("intervention_scope");
    });
  });

  it("ties an intervention only to the same learner's MTSS plan, at its tier", async () => {
    await rolledBack(async (tx) => {
      const a = await learner(tx);
      const sibling = await learner(tx, a.tenantId);
      const tier2 = await plan(tx, a, "mtss_tier2");
      const tier3 = await plan(tx, a, "mtss_tier3");
      await intervention(tx, a, { planId: tier2, tier: 2 });
      await intervention(tx, a, { planId: tier3, tier: 3 });
      for (const planType of ["iep", "section_504"]) {
        const other = await plan(tx, a, planType);
        const err = await refused(tx, (sp) => intervention(sp, a, { planId: other }));
        expect(err.message, planType).toContain("intervention_plan_type");
      }
      const wrongTier = await refused(tx, (sp) => intervention(sp, a, { planId: tier3, tier: 2 }));
      expect(wrongTier.message).toContain("intervention_plan_tier");
      const othersPlan = await plan(tx, sibling, "mtss_tier2");
      const cross = await refused(tx, (sp) => intervention(sp, a, { planId: othersPlan }));
      expect(cross.message).toContain("intervention_plan_scope");
      const missing = await refused(tx, (sp) => intervention(sp, a, { planId: randomUUID() }));
      expect(missing.code).toBe("23503");
      const { id } = await intervention(tx, a, { planId: tier2, tier: 2 });
      const retier = await refused(tx, (sp) => sp`UPDATE interventions SET tier = 3 WHERE id = ${id}`);
      expect(retier.message).toContain("intervention_plan_tier");
      await tx`UPDATE interventions SET sped_plan_id = ${tier3}, tier = 3 WHERE id = ${id}`;
      await tx`UPDATE interventions SET status = 'completed' WHERE id = ${id}`;
    });
  });

  it("rolls back and re-applies, backfilling the tenant from the learner", async () => {
    await rolledBack(async (tx) => {
      // The down and up files add and drop foreign keys, which lock the
      // referenced tables. Take those locks first, in the order the other
      // suites insert, so a parallel suite waits instead of deadlocking.
      await tx`LOCK TABLE tenants, users, learners, sped_iep_plans, interventions IN SHARE ROW EXCLUSIVE MODE`;
      const a = await learner(tx);
      await intervention(tx, a);
      await run(tx, read("drizzle/down/0492_intervention_plan_links.down.sql"));
      const gone = await tx<{ column_name: string }[]>`
        SELECT column_name FROM information_schema.columns
         WHERE table_name = 'interventions' AND column_name IN ('tenant_id', 'sped_plan_id')`;
      expect(gone).toHaveLength(0);
      await tx`INSERT INTO interventions (learner_id, type, start_date) VALUES (${a.learnerId}, 'math', '2026-09-02')`;
      await run(tx, read("drizzle/0492_intervention_plan_links.sql"));
      const rows = await tx<{ tenant_id: string }[]>`SELECT tenant_id FROM interventions WHERE learner_id = ${a.learnerId}`;
      expect(rows).toHaveLength(2);
      for (const r of rows) expect(r.tenant_id).toBe(a.tenantId);
    });
  });
});
