/**
 * DB-11 (migration 0496): IEP objectives carry skill and standard links the
 * way goals do, against REAL Postgres.
 *
 * Checks: `sped_objectives.skill_refs` and `standard_refs` have the type,
 * nullability and default of the matching `sped_goals` columns and the
 * Drizzle column order; an objective written without them gets empty arrays;
 * anything but a JSON array is refused; the migration rolls back and
 * re-applies, giving existing objectives empty arrays.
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
import { spedObjectives } from "../schema/index.js";

const url = process.env.AIVO_TEST_DATABASE_URL || process.env.DATABASE_URL;
if (!url && process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1") {
  throw new Error(
    "AIVO_REQUIRE_DB_CERTIFICATION=1 but neither AIVO_TEST_DATABASE_URL nor DATABASE_URL is set: the DB-11 suite must execute, not skip",
  );
}

const DB_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (rel: string) => readFileSync(path.join(DB_ROOT, rel), "utf8");
const ROLLBACK = new Error("rollback");
const LINKS = ["skill_refs", "standard_refs"] as const;

interface PgError {
  code?: string;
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

describe.runIf(!!url)("migration 0496 sped objective links (DB-11, live Postgres)", () => {
  let sql: postgres.Sql;

  beforeAll(() => {
    sql = postgres(url!, { max: 1, onnotice: () => {} });
  });
  afterAll(async () => {
    await sql?.end({ timeout: 5 });
  });

  async function rolledBack(body: (tx: TransactionSql) => Promise<void>): Promise<void> {
    await expect(
      sql.begin(async (tx) => {
        await body(tx);
        throw ROLLBACK;
      }),
    ).rejects.toBe(ROLLBACK);
  }

  /** A draft version with one goal, in a new tenant. */
  async function goal(tx: TransactionSql) {
    const [tenant] = await tx<{ id: string }[]>`
      INSERT INTO tenants (name, type) VALUES (${`db11-${randomUUID()}`}, 'B2B_DISTRICT') RETURNING id`;
    const tenantId = tenant!.id;
    const [parent] = await tx<{ id: string }[]>`
      INSERT INTO users (tenant_id, email, name, role)
      VALUES (${tenantId}, ${`p-${randomUUID()}@example.test`}, 'Parent', 'PARENT') RETURNING id`;
    const [child] = await tx<{ id: string }[]>`
      INSERT INTO users (tenant_id, email, name, role)
      VALUES (${tenantId}, ${`l-${randomUUID()}@example.test`}, 'Learner', 'LEARNER') RETURNING id`;
    const [learner] = await tx<{ id: string }[]>`
      INSERT INTO learners (tenant_id, user_id, parent_id, name)
      VALUES (${tenantId}, ${child!.id}, ${parent!.id}, 'Learner') RETURNING id`;
    const scope = { tenantId, learnerId: learner!.id, districtId: randomUUID(), schoolId: randomUUID() };
    const [plan] = await tx<{ id: string }[]>`
      INSERT INTO sped_iep_plans (tenant_id, district_id, school_id, learner_id)
      VALUES (${scope.tenantId}, ${scope.districtId}, ${scope.schoolId}, ${scope.learnerId}) RETURNING id`;
    const [version] = await tx<{ id: string }[]>`
      INSERT INTO sped_iep_versions (tenant_id, district_id, school_id, learner_id, plan_id, version_number, state, content_hash, reason)
      VALUES (${scope.tenantId}, ${scope.districtId}, ${scope.schoolId}, ${scope.learnerId}, ${plan!.id}, 1, 'draft',
              'hash-1-draft', 'initial')
      RETURNING id`;
    const [row] = await tx<{ id: string }[]>`
      INSERT INTO sped_goals (tenant_id, district_id, school_id, learner_id, plan_id, version_id, statement, domain, baseline_statement, target_statement)
      VALUES (${scope.tenantId}, ${scope.districtId}, ${scope.schoolId}, ${scope.learnerId}, ${plan!.id}, ${version!.id},
              'Synthetic goal', 'reading', 'Synthetic baseline', 'Synthetic target')
      RETURNING id`;
    return { ...scope, planId: plan!.id, versionId: version!.id, goalId: row!.id };
  }

  type Goal = Awaited<ReturnType<typeof goal>>;

  async function objective(tx: TransactionSql, g: Goal, sequence: number) {
    const [row] = await tx<{ id: string }[]>`
      INSERT INTO sped_objectives (tenant_id, district_id, school_id, learner_id, plan_id, version_id, goal_id, statement, sequence, criterion)
      VALUES (${g.tenantId}, ${g.districtId}, ${g.schoolId}, ${g.learnerId}, ${g.planId}, ${g.versionId}, ${g.goalId},
              'Read 65 wcpm.', ${sequence}, '65 wcpm twice')
      RETURNING id`;
    return row!.id;
  }

  async function links(tx: TransactionSql, id: string) {
    const [row] = await tx<{ skill_refs: unknown; standard_refs: unknown }[]>`
      SELECT skill_refs, standard_refs FROM sped_objectives WHERE id = ${id}`;
    return row!;
  }

  it("matches the Drizzle schema and the goal columns' type, nullability and default", async () => {
    const name = getTableConfig(spedObjectives).name;
    const cols = await sql<{ column_name: string }[]>`
      SELECT column_name FROM information_schema.columns WHERE table_name = ${name} ORDER BY ordinal_position`;
    expect(cols.map((c) => c.column_name)).toEqual(getTableConfig(spedObjectives).columns.map((c) => c.name));

    const meta = await sql<{ table_name: string; column_name: string; data_type: string; is_nullable: string; column_default: string }[]>`
      SELECT table_name, column_name, data_type, is_nullable, column_default
        FROM information_schema.columns
       WHERE table_name IN ('sped_goals', 'sped_objectives') AND column_name IN ${sql([...LINKS])}`;
    for (const column of LINKS) {
      const of = (table: string) => {
        const found = meta.find((m) => m.table_name === table && m.column_name === column);
        expect(found, `${table}.${column}`).toBeDefined();
        return { type: found!.data_type, nullable: found!.is_nullable, default: found!.column_default };
      };
      expect(of("sped_objectives")).toEqual({ type: "jsonb", nullable: "NO", default: "'[]'::jsonb" });
      expect(of("sped_objectives")).toEqual(of("sped_goals"));
    }
  });

  it("gives a new objective empty links, keeps arrays and refuses anything else", async () => {
    await rolledBack(async (tx) => {
      const g = await goal(tx);
      const id = await objective(tx, g, 1);
      expect(await links(tx, id)).toEqual({ skill_refs: [], standard_refs: [] });

      const skillRefs = [{ skillGraphId: "math-k8", skillId: "fluency" }];
      const standardRefs = [{ framework: "CCSS", code: "RF.3.4" }];
      await tx`UPDATE sped_objectives
                  SET skill_refs = ${tx.json(skillRefs)}, standard_refs = ${tx.json(standardRefs)}
                WHERE id = ${id}`;
      expect(await links(tx, id)).toEqual({ skill_refs: skillRefs, standard_refs: standardRefs });

      for (const [column, value] of [
        ["skill_refs", { skillId: "fluency" }],
        ["standard_refs", "RF.3.4"],
        ["skill_refs", null],
      ] as const) {
        const err = await refused(tx, (sp) => sp.unsafe(
          `UPDATE sped_objectives SET ${column} = $1::jsonb WHERE id = $2`,
          [value === null ? "null" : JSON.stringify(value), id],
        ));
        expect(err.code, `${column} = ${JSON.stringify(value)}`).toBe("23514");
        expect(err.constraint_name).toBe(`chk_sped_objectives_${column}`);
      }
    });
  });

  it("rolls back and re-applies, giving existing objectives empty links", async () => {
    await rolledBack(async (tx) => {
      // Take the locks the other suites take first, in their order, so a
      // parallel suite waits instead of deadlocking on the ALTERs below.
      await tx`LOCK TABLE tenants, users, learners, sped_iep_plans, sped_iep_versions, sped_goals, sped_objectives IN SHARE ROW EXCLUSIVE MODE`;
      const g = await goal(tx);
      const id = await objective(tx, g, 1);
      await tx`UPDATE sped_objectives SET skill_refs = ${tx.json([{ skillId: "fluency" }])} WHERE id = ${id}`;

      await run(tx, read("drizzle/down/0496_sped_objective_links.down.sql"));
      const gone = await tx<{ column_name: string }[]>`
        SELECT column_name FROM information_schema.columns
         WHERE table_name = 'sped_objectives' AND column_name IN ${tx([...LINKS])}`;
      expect(gone).toEqual([]);
      const checks = await tx<{ conname: string }[]>`
        SELECT conname FROM pg_constraint WHERE conname LIKE 'chk_sped_objectives_%_refs'`;
      expect(checks).toEqual([]);

      await run(tx, read("drizzle/0496_sped_objective_links.sql"));
      expect(await links(tx, id)).toEqual({ skill_refs: [], standard_refs: [] });
      // Re-applying is a no-op.
      await run(tx, read("drizzle/0496_sped_objective_links.sql"));
      const err = await refused(tx, (sp) => sp`UPDATE sped_objectives SET standard_refs = '{}'::jsonb WHERE id = ${id}`);
      expect(err.constraint_name).toBe("chk_sped_objectives_standard_refs");
    });
  });
});
