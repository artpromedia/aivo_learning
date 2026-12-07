/**
 * DB-09 (migration 0484) and DB-14 (migration 0485) against REAL Postgres.
 *
 * 0484: `sped_iep_plans.plan_type` defaults to `iep`, takes only iep,
 * section_504, mtss_tier2 and mtss_tier3, and never changes on a stored plan.
 *
 * 0485: `learner_whole_learner_exclusions` takes a parent's decision, and its
 * topic is the D16 content list or the whole-learner list, nothing else. Run
 * over a row with an unknown topic, the migration stops and names the count;
 * its rollback stops while a parent's exclusion is stored.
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
import { CONTENT_EXCLUSION_SOURCES, CONTENT_TOPICS } from "@aivo/aivo-intelligence-contracts";
import { WHOLE_LEARNER_TOPICS } from "../whole-learner-policy/vocab.js";
import { spedIepPlans } from "../schema/index.js";

const url = process.env.AIVO_TEST_DATABASE_URL || process.env.DATABASE_URL;
if (!url && process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1") {
  throw new Error(
    "AIVO_REQUIRE_DB_CERTIFICATION=1 but neither AIVO_TEST_DATABASE_URL nor DATABASE_URL is set: the DB-09/DB-14 suite must execute, not skip",
  );
}

const DB_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (rel: string) => readFileSync(path.join(DB_ROOT, rel), "utf8");
const UP_0485 = read("drizzle/0485_content_exclusion_vocabulary.sql");
const DOWN_0485 = read("drizzle/down/0485_content_exclusion_vocabulary.down.sql");

const PLAN_TYPES = ["iep", "section_504", "mtss_tier2", "mtss_tier3"];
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

describe.runIf(!!url)("migrations 0484 plan type and 0485 exclusion vocabulary (live Postgres)", () => {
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

  async function learner(tx: TransactionSql) {
    const [tenant] = await tx<{ id: string }[]>`
      INSERT INTO tenants (name, type) VALUES (${`db09-14-${randomUUID()}`}, 'B2B_DISTRICT') RETURNING id`;
    const tenantId = tenant!.id;
    const [parent] = await tx<{ id: string }[]>`
      INSERT INTO users (tenant_id, email, name, role)
      VALUES (${tenantId}, ${`p-${randomUUID()}@example.test`}, 'Parent', 'PARENT') RETURNING id`;
    const [child] = await tx<{ id: string }[]>`
      INSERT INTO users (tenant_id, email, name, role)
      VALUES (${tenantId}, ${`l-${randomUUID()}@example.test`}, 'Learner', 'LEARNER') RETURNING id`;
    const [row] = await tx<{ id: string }[]>`
      INSERT INTO learners (tenant_id, user_id, parent_id, name)
      VALUES (${tenantId}, ${child!.id}, ${parent!.id}, 'Learner') RETURNING id`;
    return { tenantId, learnerId: row!.id, parentId: parent!.id };
  }

  function plan(tx: TransactionSql, s: { tenantId: string; learnerId: string }, planType?: string) {
    return planType === undefined
      ? tx<{ id: string; plan_type: string }[]>`
          INSERT INTO sped_iep_plans (tenant_id, district_id, school_id, learner_id)
          VALUES (${s.tenantId}, ${randomUUID()}, ${randomUUID()}, ${s.learnerId}) RETURNING id, plan_type`
      : tx<{ id: string; plan_type: string }[]>`
          INSERT INTO sped_iep_plans (tenant_id, district_id, school_id, learner_id, plan_type)
          VALUES (${s.tenantId}, ${randomUUID()}, ${randomUUID()}, ${s.learnerId}, ${planType}) RETURNING id, plan_type`;
  }

  function exclusion(tx: TransactionSql, s: { tenantId: string; learnerId: string }, topic: string, source: string) {
    return tx`
      INSERT INTO learner_whole_learner_exclusions (tenant_id, learner_id, topic, source)
      VALUES (${s.tenantId}, ${s.learnerId}, ${topic}, ${source})`;
  }

  it("0484: declares plan_type in Drizzle, defaults to iep and takes each plan type", async () => {
    expect(getTableConfig(spedIepPlans).columns.map((c) => c.name)).toContain("plan_type");
    await rolledBack(async (tx) => {
      const s = await learner(tx);
      const [defaulted] = await plan(tx, s);
      expect(defaulted!.plan_type).toBe("iep");
      for (const type of PLAN_TYPES) {
        const [row] = await plan(tx, s, type);
        expect(row!.plan_type).toBe(type);
      }
      for (const bad of ["ifsp", "504", "mtss", ""]) {
        const err = await refused(tx, (sp) => plan(sp, s, bad));
        expect(err.constraint_name, bad).toBe("chk_sped_iep_plans_plan_type");
      }
    });
  });

  it("0484: never changes a stored plan's type, and leaves other plan edits alone", async () => {
    await rolledBack(async (tx) => {
      const s = await learner(tx);
      const [row] = await plan(tx, s);
      const err = await refused(tx, (sp) => sp`UPDATE sped_iep_plans SET plan_type = 'section_504' WHERE id = ${row!.id}`);
      expect(err.code).toBe("23514");
      expect(err.message).toContain("sped_plan_type_fixed");
      await tx`UPDATE sped_iep_plans SET annual_review_due = '2027-05-01' WHERE id = ${row!.id}`;
      await tx`UPDATE sped_iep_plans SET plan_type = 'iep' WHERE id = ${row!.id}`;
    });
  });

  it("0485: the checks list exactly the contract sources and the two topic vocabularies", async () => {
    const checks = await sql<{ conname: string; def: string }[]>`
      SELECT conname, pg_get_constraintdef(oid) AS def FROM pg_constraint
       WHERE conrelid = 'learner_whole_learner_exclusions'::regclass AND contype = 'c'`;
    const listIn = (name: string) =>
      [...checks.find((c) => c.conname === name)!.def.matchAll(/'([a-z_0-9]+)'::/g)].map((m) => m[1]).sort();
    expect(listIn("learner_whole_learner_exclusions_source_check")).toEqual([...CONTENT_EXCLUSION_SOURCES].sort());
    expect(listIn("chk_learner_whole_learner_exclusions_topic")).toEqual([...CONTENT_TOPICS, ...WHOLE_LEARNER_TOPICS].sort());
  });

  it("0485: takes a parent's exclusion and every listed topic; refuses any other topic or source", async () => {
    await rolledBack(async (tx) => {
      const s = await learner(tx);
      for (const topic of [...CONTENT_TOPICS, ...WHOLE_LEARNER_TOPICS]) await exclusion(tx, s, topic, "parent");
      for (const [topic, source] of [
        ["pork", "parent"],
        ["Violence", "parent"],
        ["romance ", "iep_team"],
        ["violence", "teacher"],
        ["violence", "district"],
      ]) {
        const err = await refused(tx, (sp) => exclusion(sp, s, topic!, source!));
        expect(err.code, `${topic}/${source}`).toBe("23514");
      }
    });
  });

  it("0485: stops on a stored unknown topic, naming the count, and changes nothing", async () => {
    await rolledBack(async (tx) => {
      const s = await learner(tx);
      await run(tx, DOWN_0485);
      await exclusion(tx, s, "legacy_topic", "iep_team");
      await exclusion(tx, s, "another_legacy_topic", "504_team");
      const err = await refused(tx, (sp) => run(sp, UP_0485));
      expect(err.message).toContain("2 learner_whole_learner_exclusions row(s) hold a topic outside");
      const [{ n }] = await tx<{ n: number }[]>`
        SELECT count(*)::int AS n FROM pg_constraint WHERE conname = 'chk_learner_whole_learner_exclusions_topic'`;
      expect(n).toBe(0);
    });
  });

  it("0485: rolling back stops while a parent's exclusion is stored", async () => {
    await rolledBack(async (tx) => {
      const s = await learner(tx);
      await exclusion(tx, s, "death_and_grief", "parent");
      const err = await refused(tx, (sp) => run(sp, DOWN_0485));
      expect(err.code).toBe("23514");
    });
  });
});
