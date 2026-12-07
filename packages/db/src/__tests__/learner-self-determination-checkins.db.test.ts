/**
 * DB-20 (migration 0493): a learner's self-determination check-ins, against
 * REAL Postgres.
 *
 * Checks: answers are a non-empty array of {item, response} with an item key
 * and a non-empty response of at most 500 characters; the learner is in the
 * tenant; a check-in is never edited apart from whether it is shared; the
 * rows go with the learner; tenant isolation for app_runtime; the migration
 * rolls back and re-applies.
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
import { learnerSelfDeterminationCheckins } from "../schema/index.js";

const url = process.env.AIVO_TEST_DATABASE_URL || process.env.DATABASE_URL;
const strict = process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1";
if (!url && strict) {
  throw new Error(
    "AIVO_REQUIRE_DB_CERTIFICATION=1 but neither AIVO_TEST_DATABASE_URL nor DATABASE_URL is set: the DB-20 suite must execute, not skip",
  );
}

const DB_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (rel: string) => readFileSync(path.join(DB_ROOT, rel), "utf8");
const ROLLBACK = new Error("rollback");
const ANSWERS = JSON.stringify([
  { item: "goals.choose_next_step", response: "most_of_the_time" },
  { item: "supports.ask_for_help", response: "I ask my teacher when I'm stuck" },
]);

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

describe.runIf(!!url)("migration 0493 self-determination check-ins (DB-20, live Postgres)", () => {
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

  async function learner(tx: TransactionSql) {
    const [tenant] = await tx<{ id: string }[]>`
      INSERT INTO tenants (name, type) VALUES (${`db20-${randomUUID()}`}, 'B2B_DISTRICT') RETURNING id`;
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
    return { tenantId, learnerId: row!.id };
  }

  async function checkin(tx: TransactionSql, s: { tenantId: string; learnerId: string }, answers = ANSWERS, shared = false) {
    const [row] = await tx<{ id: string }[]>`
      INSERT INTO learner_self_determination_checkins (tenant_id, learner_id, answers, shared_with_team)
      VALUES (${s.tenantId}, ${s.learnerId}, ${answers}::text::jsonb, ${shared}) RETURNING id`;
    return row!.id;
  }

  it("matches the Drizzle schema, with FORCE ROW LEVEL SECURITY and the erasure fence", async () => {
    const name = getTableConfig(learnerSelfDeterminationCheckins).name;
    const cols = await sql<{ column_name: string }[]>`
      SELECT column_name FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = ${name} ORDER BY ordinal_position`;
    expect(cols.map((c) => c.column_name)).toEqual(getTableConfig(learnerSelfDeterminationCheckins).columns.map((c) => c.name));
    const [rls] = await sql<{ on: boolean; forced: boolean }[]>`
      SELECT relrowsecurity AS on, relforcerowsecurity AS forced FROM pg_class WHERE relname = ${name}`;
    expect(rls).toEqual({ on: true, forced: true });
    expect(await sql`SELECT 1 FROM pg_trigger WHERE tgrelid = ${name}::regclass AND tgname = 'aivo_privacy_erasure_fence'`).toHaveLength(1);
  });

  it("answers are {item, response} pairs from an item key, never empty", async () => {
    await rolledBack(async (tx) => {
      const s = await learner(tx);
      await checkin(tx, s);
      for (const bad of ["[]", "{}", "null"]) {
        const err = await refused(tx, (sp) => checkin(sp, s, bad));
        expect(err.constraint_name, bad).toBe("chk_learner_self_determination_checkins_answers");
      }
      for (const bad of [
        [{ item: "goals.next" }],
        [{ item: "goals.next", response: "yes", note: "extra" }],
        [{ item: "Goals Next", response: "yes" }],
        [{ item: "goals.next", response: "   " }],
        [{ item: "goals.next", response: 3 }],
        [{ item: "goals.next", response: "x".repeat(501) }],
        ["goals.next"],
      ]) {
        const err = await refused(tx, (sp) => checkin(sp, s, JSON.stringify(bad)));
        expect(err.message, JSON.stringify(bad).slice(0, 60)).toContain("learner_self_determination_checkin_answers");
      }
      await checkin(tx, s, JSON.stringify([{ item: "goals.next", response: "x".repeat(500) }]));
    });
  });

  it("is scoped to the learner's tenant, fixed once written apart from sharing, and goes with the learner", async () => {
    await rolledBack(async (tx) => {
      const a = await learner(tx);
      const b = await learner(tx);
      const cross = await refused(tx, (sp) => checkin(sp, { tenantId: a.tenantId, learnerId: b.learnerId }));
      expect(cross.message).toContain("learner_self_determination_checkin_scope");
      const id = await checkin(tx, a);
      await tx`UPDATE learner_self_determination_checkins SET shared_with_team = true WHERE id = ${id}`;
      await tx`UPDATE learner_self_determination_checkins SET shared_with_team = false WHERE id = ${id}`;
      for (const body of [
        (sp: TransactionSql) => sp`UPDATE learner_self_determination_checkins SET answers = '[{"item":"a","response":"b"}]'::jsonb WHERE id = ${id}`,
        (sp: TransactionSql) => sp`UPDATE learner_self_determination_checkins SET checked_in_at = now() - interval '1 day' WHERE id = ${id}`,
        (sp: TransactionSql) => sp`UPDATE learner_self_determination_checkins SET learner_id = ${b.learnerId} WHERE id = ${id}`,
      ]) {
        const err = await refused(tx, body);
        expect(err.message).toContain("learner_self_determination_checkin_fixed");
      }
      await tx`DELETE FROM learners WHERE id = ${a.learnerId}`;
      expect(await tx`SELECT 1 FROM learner_self_determination_checkins WHERE id = ${id}`).toHaveLength(0);
    });
  });

  it("as app_runtime: only its tenant's check-ins, nothing without a tenant", async () => {
    if (!canActAsRuntime) return;
    await rolledBack(async (tx) => {
      const a = await learner(tx);
      const b = await learner(tx);
      const other = await checkin(tx, b, ANSWERS, true);
      await tx`SET LOCAL ROLE app_runtime`;
      await tx`SELECT set_config('app.tenant_id', ${a.tenantId}, true)`;
      const own = await checkin(tx, a);
      const ids = (await tx<{ id: string }[]>`SELECT id FROM learner_self_determination_checkins`).map((r) => r.id);
      expect(ids).toEqual([own]);
      expect(ids).not.toContain(other);
      const cross = await refused(tx, (sp) => checkin(sp, b));
      expect(["42501", "23503"]).toContain(cross.code);
      await tx`SELECT set_config('app.tenant_id', '', true)`;
      expect(await tx`SELECT 1 FROM learner_self_determination_checkins`).toHaveLength(0);
    });
  });

  it("rolls back and re-applies", async () => {
    await rolledBack(async (tx) => {
      // The down and up files add and drop foreign keys, which lock the
      // referenced tables. Take those locks first, in the order the other
      // suites insert, so a parallel suite waits instead of deadlocking.
      await tx`LOCK TABLE tenants, users, learners IN SHARE ROW EXCLUSIVE MODE`;
      await run(tx, read("drizzle/down/0493_learner_self_determination_checkins.down.sql"));
      expect(await tx`SELECT to_regclass('learner_self_determination_checkins') AS t`).toEqual([{ t: null }]);
      await run(tx, read("drizzle/0493_learner_self_determination_checkins.sql"));
      const s = await learner(tx);
      await checkin(tx, s);
    });
  });
});
