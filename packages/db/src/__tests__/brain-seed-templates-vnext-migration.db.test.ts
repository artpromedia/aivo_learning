/**
 * DB-16 (migration 0482): master brain seeds that do not depend on the
 * functioning level, against REAL Postgres.
 *
 * Checks:
 *   - every legacy level has one `support_profile_v1` seed, all five with the
 *     same content (STANDARD's academic domains and tutors, no
 *     accommodations, no curriculum focus, no priors), above every other
 *     row for the level, so the highest-version query brain-svc and the SQL
 *     Discovery path both run returns it;
 *   - run over a database that already holds old-style seeds, the migration
 *     labels them `legacy_level`, leaves their content alone and puts the new
 *     seed above them;
 *   - the database refuses a neutral seed missing a domain or tutor, or
 *     carrying accommodations, a curriculum focus or priors; a new
 *     `legacy_level` row; any non-neutral row at or above a level's neutral
 *     version (an old-style upgrade); and any in-place edit;
 *   - a row below the neutral version (how test fixtures insert) and a
 *     higher neutral version are still accepted.
 *
 * Needs a migrated database (AIVO_TEST_DATABASE_URL, then DATABASE_URL);
 * skips without one, and fails under AIVO_REQUIRE_DB_CERTIFICATION=1.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import postgres, { type TransactionSql } from "postgres";
import { getTableConfig } from "drizzle-orm/pg-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { brainSeedTemplates } from "../schema/index.js";

const url = process.env.AIVO_TEST_DATABASE_URL || process.env.DATABASE_URL;
if (!url && process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1") {
  throw new Error(
    "AIVO_REQUIRE_DB_CERTIFICATION=1 but neither AIVO_TEST_DATABASE_URL nor DATABASE_URL is set: the DB-16 suite must execute, not skip",
  );
}

const DB_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (rel: string) => readFileSync(path.join(DB_ROOT, rel), "utf8");
const TAG = "0482_brain_seed_templates_vnext";
const UP = read(`drizzle/${TAG}.sql`);
const DOWN = read(`drizzle/down/${TAG}.down.sql`);

const LEVELS = ["STANDARD", "SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"] as const;
const NEUTRAL = {
  mastery_levels: { math: 0.0, ela: 0.0, science: 0.0, history: 0.0, coding: 0.0 },
  active_accommodations: [],
  active_tutors: ["nova", "sage", "spark", "chrono", "pixel", "echo", "harmony"],
  functional_curriculum: {},
};
/** The old NON_VERBAL seed (brain-svc SEED_TEMPLATES before CX1), as stored rows hold it. */
const OLD_NON_VERBAL = {
  mastery_levels: { communication: 0.0, daily_living: 0.0, social: 0.0 },
  active_accommodations: ["switch_scanning", "aac_integration", "visual_supports", "partner_assisted"],
  active_tutors: ["echo", "harmony", "compass"],
  functional_curriculum: { focus: "functional_academic" },
};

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

function insertSeed(
  tx: TransactionSql,
  fields: { level: string; version: number; template: unknown; generation: string | null; ktPriors?: unknown; name?: string },
) {
  return tx`
    INSERT INTO brain_seed_templates (name, grade_band, functioning_level, template, version, kt_priors, seed_generation)
    VALUES (${fields.name ?? "db16-test"}, 'ALL', ${fields.level}, ${JSON.stringify(fields.template)}::text::jsonb,
            ${fields.version}, ${JSON.stringify(fields.ktPriors ?? {})}::text::jsonb, ${fields.generation})`;
}

describe.runIf(!!url)("brain seed templates vnext (DB-16, live Postgres)", () => {
  let sql: postgres.Sql;

  async function rolledBack(body: (tx: TransactionSql) => Promise<void>) {
    await expect(
      sql.begin(async (tx) => {
        await body(tx);
        throw ROLLBACK;
      }),
    ).rejects.toBe(ROLLBACK);
  }

  async function latest(tx: TransactionSql, level: string) {
    // The query brain-svc's load_master_template and stage_discovery_brain run.
    const [row] = await tx<{ template: unknown; version: number; seed_generation: string | null; kt_priors: unknown }[]>`
      SELECT template, version, seed_generation, kt_priors FROM brain_seed_templates
       WHERE functioning_level = ${level} ORDER BY version DESC, id LIMIT 1`;
    return row!;
  }

  async function neutralVersion(tx: TransactionSql, level: string): Promise<number> {
    const [row] = await tx<{ v: number }[]>`
      SELECT min(version) AS v FROM brain_seed_templates
       WHERE functioning_level = ${level} AND seed_generation = 'support_profile_v1'`;
    return row!.v;
  }

  beforeAll(() => {
    sql = postgres(url!, { max: 1, onnotice: () => {} });
  });

  afterAll(async () => {
    if (sql) await sql.end({ timeout: 5 });
  });

  it("declares the column in the Drizzle schema", async () => {
    const names = getTableConfig(brainSeedTemplates).columns.map((c) => c.name);
    expect(names).toContain("seed_generation");
    const [col] = await sql<{ data_type: string; character_maximum_length: number }[]>`
      SELECT data_type, character_maximum_length FROM information_schema.columns
       WHERE table_schema = 'public' AND table_name = 'brain_seed_templates' AND column_name = 'seed_generation'`;
    expect(col).toEqual({ data_type: "character varying", character_maximum_length: 32 });
  });

  it("gives every legacy level the same neutral seed, as the latest version", async () => {
    await rolledBack(async (tx) => {
      for (const level of LEVELS) {
        const top = await latest(tx, level);
        expect(top.seed_generation, level).toBe("support_profile_v1");
        expect(top.template, level).toEqual(NEUTRAL);
        expect(top.kt_priors, level).toEqual({});
        expect(top.version, level).toBeGreaterThanOrEqual(2);
      }
    });
  });

  it("over old-style seeds: labels them legacy_level, keeps their content, and puts the neutral seed above them", async () => {
    await rolledBack(async (tx) => {
      await run(tx, DOWN);
      await tx`
        INSERT INTO brain_seed_templates (name, grade_band, functioning_level, template, version, kt_priors)
        VALUES ('Master brain — NON_VERBAL v5', 'ALL', 'NON_VERBAL', ${JSON.stringify(OLD_NON_VERBAL)}::text::jsonb, 5,
                '{"math": 0.1}'::jsonb)`;
      await run(tx, UP);
      const rows = await tx<{ version: number; seed_generation: string; template: unknown; kt_priors: unknown }[]>`
        SELECT version, seed_generation, template, kt_priors FROM brain_seed_templates
         WHERE functioning_level = 'NON_VERBAL' AND version >= 5 ORDER BY version`;
      expect(rows[0]).toEqual({ version: 5, seed_generation: "legacy_level", template: OLD_NON_VERBAL, kt_priors: { math: 0.1 } });
      expect(rows.at(-1)).toMatchObject({ version: 6, seed_generation: "support_profile_v1", template: NEUTRAL });
      const unlabelled = await tx`SELECT 1 FROM brain_seed_templates WHERE seed_generation IS NULL`;
      expect(unlabelled).toHaveLength(0);
      // Running UP again adds nothing.
      const before = await tx`SELECT id FROM brain_seed_templates`;
      await run(tx, UP);
      const after = await tx`SELECT id FROM brain_seed_templates`;
      expect(after).toHaveLength(before.length);
    });
  });

  it("refuses a neutral seed that removes a domain or tutor, or adds accommodations, a focus or priors", async () => {
    await rolledBack(async (tx) => {
      const level = "LOW_VERBAL";
      const version = (await latest(tx, level)).version + 1;
      const { history: _h, coding: _c, ...fewerDomains } = NEUTRAL.mastery_levels;
      const bad: Array<{ template: unknown; ktPriors?: unknown }> = [
        { template: { ...NEUTRAL, mastery_levels: fewerDomains } },
        { template: { ...NEUTRAL, active_tutors: ["nova", "sage", "echo", "harmony"] } },
        { template: { ...NEUTRAL, active_accommodations: ["simplified_language"] } },
        { template: { ...NEUTRAL, functional_curriculum: { focus: "academic_modified" } } },
        { template: { ...NEUTRAL, functional_curriculum: undefined } },
        { template: NEUTRAL, ktPriors: { math: 0.05 } },
      ];
      for (const b of bad) {
        const err = await refused(tx, (sp) => insertSeed(sp, { level, version, generation: "support_profile_v1", ...b }));
        expect(err.code, JSON.stringify(b)).toBe("23514");
        expect(err.constraint_name, JSON.stringify(b)).toBe("chk_brain_seed_templates_neutral");
      }
      // A neutral seed that adds a domain or tutor is a valid next version.
      await insertSeed(tx, {
        level,
        version,
        generation: "support_profile_v1",
        template: { ...NEUTRAL, active_tutors: [...NEUTRAL.active_tutors, "compass"] },
      });
      expect((await latest(tx, level)).version).toBe(version);
    });
  });

  it("refuses an old-style upgrade at or above the neutral version, and a new legacy_level row", async () => {
    await rolledBack(async (tx) => {
      const level = "NON_VERBAL";
      const neutral = await neutralVersion(tx, level);
      // What brain-svc propagate_upgrade wrote before CX1: no generation, version above the latest.
      for (const version of [neutral, (await latest(tx, level)).version + 1]) {
        const err = await refused(tx, (sp) => insertSeed(sp, { level, version, generation: null, template: OLD_NON_VERBAL }));
        expect(err.code).toBe("23514");
        expect(err.message).toContain("brain_seed_template_not_neutral");
      }
      const legacy = await refused(tx, (sp) => insertSeed(sp, { level, version: 1, generation: "legacy_level", template: OLD_NON_VERBAL }));
      expect(legacy.message).toContain("brain_seed_template_legacy");
      expect((await latest(tx, level)).seed_generation).toBe("support_profile_v1");
    });
  });

  it("accepts a row below the neutral version, as the Discovery test fixtures insert", async () => {
    await rolledBack(async (tx) => {
      await tx`
        INSERT INTO brain_seed_templates (name, grade_band, functioning_level, template)
        VALUES ('discovery-release-fixture', '3', 'STANDARD', '{}'::jsonb)`;
      expect((await latest(tx, "STANDARD")).seed_generation).toBe("support_profile_v1");
    });
  });

  it("never edits a seed in place", async () => {
    await rolledBack(async (tx) => {
      for (const level of ["STANDARD", "PRE_SYMBOLIC"]) {
        const err = await refused(
          tx,
          (sp) => sp`UPDATE brain_seed_templates SET kt_priors = '{"math": 0.2}'::jsonb WHERE functioning_level = ${level}`,
        );
        expect(err.message).toContain("brain_seed_template_immutable");
      }
    });
  });

  it("rolls back cleanly and re-applies", async () => {
    await rolledBack(async (tx) => {
      await run(tx, DOWN);
      const [{ n }] = await tx<{ n: number }[]>`
        SELECT count(*)::int AS n FROM information_schema.columns
         WHERE table_name = 'brain_seed_templates' AND column_name = 'seed_generation'`;
      expect(n).toBe(0);
      expect(await tx`SELECT 1 FROM brain_seed_templates WHERE name LIKE '% (support profile v1)'`).toHaveLength(0);
      await run(tx, UP);
      for (const level of LEVELS) expect((await latest(tx, level)).template).toEqual(NEUTRAL);
    });
  });
});
