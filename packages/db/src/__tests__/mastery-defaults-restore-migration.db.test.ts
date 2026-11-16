/**
 * Migration 0413 (state the mastery tables' column defaults again) against
 * REAL Postgres, running the statement text of the migration file itself.
 *
 * The failure it repairs was read from staging on 2026-11-15: mastery-svc's
 * startup create_all had made learner_skill_mastery and mastery_observations
 * before migration 0123 ran, so four columns had no database default
 * (learner_skill_mastery.created_at and .updated_at, mastery_observations
 * .created_at and .id) and mastery_observations.id was varchar. The baseline
 * finalizer's mastery seed leaves created_at to its default, so every
 * finalize failed with SQL state 23502.
 *
 * Pinned guarantees:
 *   failure  with staging's missing defaults, the statement drizzle builds
 *            for the finalizer's seed (services/assessment-svc/src/services/
 *            baseline-finalizer.ts, stage "mastery_seed") is refused with
 *            23502 on created_at;
 *   repair   after 0413 the same statement inserts the row, and every default
 *            of the six mastery tables equals what a migrated database has,
 *            whichever of them had been dropped;
 *   varchar  a varchar mastery_observations.id, as create_all makes it, gets
 *            a generated id again;
 *   no-op    on a migrated database 0413 changes no default;
 *   down     the down keeps the defaults.
 *
 * Every case runs inside a transaction that is rolled back, so the suite
 * leaves no rows and no schema change behind.
 *
 * Needs a MIGRATED database: AIVO_TEST_DATABASE_URL first, then DATABASE_URL.
 * Skips with neither on ordinary runs; under AIVO_REQUIRE_DB_CERTIFICATION=1 a
 * missing database FAILS instead of skipping.
 */
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/postgres-js";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import postgres, { type Sql, type TransactionSql } from "postgres";
import { learnerSkillMastery } from "../schema/learner-skill-mastery";

const url = process.env.AIVO_TEST_DATABASE_URL || process.env.DATABASE_URL;
if (!url && process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1") {
  throw new Error(
    "AIVO_REQUIRE_DB_CERTIFICATION=1 but neither AIVO_TEST_DATABASE_URL nor DATABASE_URL is set — the 0413 migration suite must execute, not skip",
  );
}

const DB_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (rel: string) => readFileSync(path.join(DB_ROOT, rel), "utf8");
const TAG = "0413_mastery_tables_restore_defaults";
const UP = read(`drizzle/${TAG}.sql`);
const DOWN = read(`drizzle/down/${TAG}.down.sql`);

/** The tables mastery-svc's create_all covers (its `_startup_tables()`). */
const TABLES = [
  "learner_skill_mastery",
  "learner_skill_memory",
  "mastery_observations",
  "mastery_observation_intake",
  "mastery_observation_adjudications",
  "learner_skill_mastery_recomputes",
] as const;

/** The four defaults staging lacked. */
const STAGING_MISSING = [
  ["learner_skill_mastery", "created_at"],
  ["learner_skill_mastery", "updated_at"],
  ["mastery_observations", "created_at"],
  ["mastery_observations", "id"],
] as const;

const ROLLBACK = new Error("rollback (test)");
async function rolledBack(sql: Sql, fn: (tx: TransactionSql) => Promise<void>): Promise<void> {
  try {
    await sql.begin(async (tx) => {
      await fn(tx);
      throw ROLLBACK;
    });
  } catch (err) {
    if (err !== ROLLBACK) throw err;
  }
}

async function pgError(
  tx: TransactionSql,
  fn: (sp: TransactionSql) => Promise<unknown>,
): Promise<{ code?: string; column_name?: string; message: string }> {
  try {
    await tx.savepoint(async (sp) => {
      await fn(sp);
    });
  } catch (err) {
    return err as { code?: string; column_name?: string; message: string };
  }
  throw new Error("expected the statement to be refused by the database");
}

async function run(tx: TransactionSql, file: string): Promise<void> {
  for (const statement of file.split("--> statement-breakpoint")) {
    if (statement.trim()) await tx.unsafe(statement);
  }
}

/** Every column default of the six tables, as `table.column -> default`. */
async function defaults(tx: TransactionSql): Promise<Record<string, string | null>> {
  const rows = await tx<{ table_name: string; column_name: string; column_default: string | null }[]>`
    SELECT table_name, column_name, column_default
      FROM information_schema.columns
     WHERE table_schema = 'public' AND table_name IN ${tx([...TABLES])}
     ORDER BY table_name, column_name`;
  return Object.fromEntries(rows.map((r) => [`${r.table_name}.${r.column_name}`, r.column_default]));
}

async function dropDefaults(tx: TransactionSql, columns: ReadonlyArray<readonly [string, string]>): Promise<void> {
  for (const [table, column] of columns) {
    await tx.unsafe(`ALTER TABLE "${table}" ALTER COLUMN "${column}" DROP DEFAULT`);
  }
}

describe.skipIf(!url)("migration 0413: the mastery tables' column defaults", () => {
  let sql: Sql;

  beforeAll(() => {
    sql = postgres(url!, { max: 1, onnotice: () => {} });
  });
  afterAll(async () => {
    await sql?.end({ timeout: 5 });
  });

  /**
   * The statement the finalizer's mastery seed sends: the same table object,
   * the same supplied columns, the same conflict target. Built by drizzle, so
   * every column the code does not supply is sent as DEFAULT.
   */
  function seedStatement(learnerId: string) {
    const values = {
      learnerId,
      tenantId: randomUUID(),
      skillId: "baseline:math",
      subject: "math",
      pMastery: 0.5,
      theta: 0,
      pInit: 0.5,
      nObs: 4,
      modelVersion: "baseline-v2",
      updatedAt: new Date(),
    };
    const { learnerId: _learner, skillId: _skill, ...set } = values;
    return drizzle(sql)
      .insert(learnerSkillMastery)
      .values(values)
      .onConflictDoUpdate({ target: [learnerSkillMastery.learnerId, learnerSkillMastery.skillId], set })
      .toSQL();
  }

  async function seed(tx: TransactionSql, learnerId: string): Promise<void> {
    const statement = seedStatement(learnerId);
    await tx.unsafe(statement.sql, statement.params as never[]);
  }

  it("the seed leaves created_at to the database", () => {
    const statement = seedStatement(randomUUID());
    expect(statement.sql).toContain('"created_at"');
    expect(statement.sql).toMatch(/values \(default, \$1/);
  });

  it("with staging's missing defaults the finalizer's seed is refused on created_at, and 0413 lets it through", async () => {
    await rolledBack(sql, async (tx) => {
      const migrated = await defaults(tx);
      await dropDefaults(tx, STAGING_MISSING);

      const refused = await pgError(tx, (sp) => seed(sp, randomUUID()));
      expect(refused.code).toBe("23502");
      expect(refused.column_name).toBe("created_at");

      await run(tx, UP);
      expect(await defaults(tx)).toEqual(migrated);

      const learnerId = randomUUID();
      await seed(tx, learnerId);
      // A second finalize of the same learner takes the conflict path.
      await seed(tx, learnerId);
      const rows = await tx<{ created_at: unknown; n_obs: number }[]>`
        SELECT created_at, n_obs FROM learner_skill_mastery WHERE learner_id = ${learnerId}`;
      expect(rows).toHaveLength(1);
      expect(rows[0]!.created_at).not.toBeNull();
      expect(rows[0]!.n_obs).toBe(4);
    });
  });

  it("restores every declared default, whichever were dropped", async () => {
    await rolledBack(sql, async (tx) => {
      const migrated = await defaults(tx);
      const declared = Object.entries(migrated)
        .filter(([, value]) => value !== null)
        .map(([key]) => key.split(".") as [string, string]);
      expect(declared.length).toBeGreaterThan(30);
      await dropDefaults(tx, declared);
      expect(Object.values(await defaults(tx)).every((value) => value === null)).toBe(true);

      await run(tx, UP);
      expect(await defaults(tx)).toEqual(migrated);
    });
  });

  it("gives a varchar mastery_observations.id, as create_all makes it, a generated id again", async () => {
    await rolledBack(sql, async (tx) => {
      await tx.unsafe(`ALTER TABLE "mastery_observations" ALTER COLUMN "id" DROP DEFAULT`);
      await tx.unsafe(`ALTER TABLE "mastery_observations" ALTER COLUMN "id" TYPE varchar USING "id"::varchar`);
      await tx.unsafe(`ALTER TABLE "mastery_observations" ALTER COLUMN "created_at" DROP DEFAULT`);
      const learnerId = randomUUID();
      const insert = (sp: TransactionSql) => sp`
        INSERT INTO mastery_observations (learner_id, skill_id, correct) VALUES (${learnerId}, 'baseline:math', true)`;

      const refused = await pgError(tx, insert);
      expect(refused.code).toBe("23502");

      await run(tx, UP);
      await insert(tx);
      const rows = await tx<{ id: string; created_at: unknown }[]>`
        SELECT id, created_at FROM mastery_observations WHERE learner_id::text = ${learnerId}`;
      expect(rows).toHaveLength(1);
      expect(rows[0]!.id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/);
      expect(rows[0]!.created_at).not.toBeNull();
    });
  });

  it("changes no default on a migrated database, and the down keeps them", async () => {
    await rolledBack(sql, async (tx) => {
      const migrated = await defaults(tx);
      await run(tx, UP);
      expect(await defaults(tx)).toEqual(migrated);
      await run(tx, UP);
      expect(await defaults(tx)).toEqual(migrated);
      await run(tx, DOWN);
      expect(await defaults(tx)).toEqual(migrated);
    });
  });
});
