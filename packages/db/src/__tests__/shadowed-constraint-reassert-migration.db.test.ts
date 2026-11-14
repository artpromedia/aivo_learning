/**
 * Migration 0408 (re-assert chk_mbf_finding_type and
 * learning_content_reviews_content_kind_check, which main's 0388 / 0389 /
 * 0393 replaced but a shadowed long-lived database can have kept in an
 * older form) against REAL Postgres.
 *
 * Pinned guarantees:
 *   repair   a stale definition (0176's 12 finding types, 0330's / 0389's
 *            content kinds), a NOT VALID copy of the right one, or a missing
 *            constraint ends as exactly the definition a fresh chain has;
 *   no-op    on the right definitions nothing changes: same constraint oid,
 *            and the transaction holds no lock on either table;
 *   loud     a row the expected definition would reject fails the migration
 *            with its count, and the row and the old constraint are still
 *            there afterwards (nothing is deleted or rewritten);
 *   down     the down re-states the same guarded block (0367's rule).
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
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import postgres, { type Sql, type TransactionSql } from "postgres";

const url = process.env.AIVO_TEST_DATABASE_URL || process.env.DATABASE_URL;
if (!url && process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1") {
  throw new Error(
    "AIVO_REQUIRE_DB_CERTIFICATION=1 but neither AIVO_TEST_DATABASE_URL nor DATABASE_URL is set — the 0408 migration suite must execute, not skip",
  );
}

const DB_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (rel: string) => readFileSync(path.join(DB_ROOT, rel), "utf8");
const TAG = "0408_shadowed_constraint_reassert";
const UP = read(`drizzle/${TAG}.sql`);
const DOWN = read(`drizzle/down/${TAG}.down.sql`);

const FINDING = { table: "main_brain_findings", constraint: "chk_mbf_finding_type" } as const;
const KIND = { table: "learning_content_reviews", constraint: "learning_content_reviews_content_kind_check" } as const;

/** 0176's list: what a database that skipped 0388 still has. */
const STALE_FINDING_TYPES =
  "'insufficient_evidence','not_assessed','progressing','mastered_with_support','mastered_independent','plateau','volatile','access_barrier','prerequisite_gap','sustained_regression','stale_evidence','rebaseline_due'";
/** 0389's list: what a database that skipped 0393 still has. */
const STALE_KINDS_0389 =
  "'project_template','project_rubric','co_learning_followup','co_learning_cue_set','explanation_extension','cross_domain_relation','cross_domain_no_bridge'";
/** 0334's list: what a database that skipped 0389 AND 0393 still has. */
const STALE_KINDS_0334 =
  "'project_template','project_rubric','co_learning_followup','co_learning_cue_set','explanation_extension'";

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

async function pgError(tx: TransactionSql, fn: (sp: TransactionSql) => Promise<unknown>): Promise<{ message: string }> {
  try {
    await tx.savepoint(async (sp) => {
      await fn(sp);
    });
  } catch (err) {
    return err as { message: string };
  }
  throw new Error("expected the migration to be refused by the database");
}

interface Live {
  oid: number;
  def: string;
  valid: boolean;
}

async function live(tx: TransactionSql, which: { table: string; constraint: string }): Promise<Live | null> {
  const rows = await tx<{ oid: number; def: string; valid: boolean }[]>`
    SELECT k.oid::int AS oid, pg_get_constraintdef(k.oid) AS def, k.convalidated AS valid
      FROM pg_constraint k
     WHERE k.conrelid = to_regclass(${`public.${which.table}`}) AND k.conname = ${which.constraint}`;
  return rows[0] ?? null;
}

async function replace(tx: TransactionSql, which: { table: string; constraint: string }, column: string, list: string, notValid = false) {
  await tx.unsafe(`ALTER TABLE "${which.table}" DROP CONSTRAINT IF EXISTS "${which.constraint}"`);
  await tx.unsafe(
    `ALTER TABLE "${which.table}" ADD CONSTRAINT "${which.constraint}" CHECK ("${column}" IN (${list}))${notValid ? " NOT VALID" : ""}`,
  );
}

/** Locks this backend holds on either table (the no-op must hold none). */
async function tableLocks(tx: TransactionSql): Promise<string[]> {
  const rows = await tx<{ lock: string }[]>`
    SELECT c.relname || ':' || l.mode AS lock
      FROM pg_locks l JOIN pg_class c ON c.oid = l.relation
     WHERE l.pid = pg_backend_pid() AND c.relname IN (${FINDING.table}, ${KIND.table})`;
  return rows.map((r) => r.lock).sort();
}

async function insertFinding(tx: TransactionSql, findingType: string): Promise<string> {
  const [row] = await tx`
    INSERT INTO main_brain_findings (tenant_id, learner_id, subject_key, finding_type, model_version, policy_version, dedup_key)
    VALUES (${randomUUID()}, ${randomUUID()}, 'math', ${findingType}, 'test-model', 'test-policy', ${`mig-0408-${randomUUID()}`})
    RETURNING id`;
  return row.id;
}

describe.skipIf(!url)("migration 0408_shadowed_constraint_reassert (real Postgres)", () => {
  let sql: Sql;
  let fresh: { finding: Live; kind: Live };

  beforeAll(async () => {
    sql = postgres(url!, { max: 1, onnotice: () => {} });
    const [f, k] = await sql.begin(async (tx) => [await live(tx, FINDING), await live(tx, KIND)]);
    if (!f || !k) throw new Error("the test database is not migrated through 0408 (constraints missing)");
    fresh = { finding: f, kind: k };
  });

  afterAll(async () => {
    await sql?.end({ timeout: 5 });
  });

  it("the migrated chain carries both definitions with every value of 0388 and 0393", () => {
    expect(fresh.finding.valid).toBe(true);
    expect(fresh.finding.def).toContain("'transfer_hypothesis'::text");
    expect(fresh.kind.valid).toBe(true);
    expect(fresh.kind.def).toContain("'studio_practice_lessons'::text");
    expect(fresh.kind.def).toContain("'cross_domain_no_bridge'::text");
    // The guard compares against these exact renderings.
    expect(UP).toContain(fresh.finding.def);
    expect(UP).toContain(fresh.kind.def);
  });

  it("repairs the stale definitions a shadowed database kept", async () => {
    await rolledBack(sql, async (tx) => {
      await replace(tx, FINDING, "finding_type", STALE_FINDING_TYPES);
      await replace(tx, KIND, "content_kind", STALE_KINDS_0389);
      await insertFinding(tx, "plateau");
      expect((await live(tx, FINDING))!.def).not.toBe(fresh.finding.def);

      await tx.unsafe(UP);

      const f = (await live(tx, FINDING))!;
      const k = (await live(tx, KIND))!;
      expect(f).toMatchObject({ def: fresh.finding.def, valid: true });
      expect(k).toMatchObject({ def: fresh.kind.def, valid: true });
      // The admitted value now inserts; an unknown one is still refused.
      await insertFinding(tx, "transfer_hypothesis");
      const refused = await pgError(tx, (sp) => insertFinding(sp, "not_a_finding_type"));
      expect(refused.message).toMatch(/chk_mbf_finding_type/);
    });
  });

  it("repairs a database that skipped both 0389 and 0393, a NOT VALID copy and a missing constraint", async () => {
    await rolledBack(sql, async (tx) => {
      await replace(tx, KIND, "content_kind", STALE_KINDS_0334);
      await tx.unsafe(UP);
      expect(await live(tx, KIND)).toMatchObject({ def: fresh.kind.def, valid: true });
    });
    await rolledBack(sql, async (tx) => {
      await tx.unsafe(`ALTER TABLE "${FINDING.table}" DROP CONSTRAINT "${FINDING.constraint}"`);
      await replace(
        tx,
        KIND,
        "content_kind",
        `${STALE_KINDS_0389},'studio_practice_wrapper','studio_practice_lessons'`,
        true,
      );
      expect(await live(tx, FINDING)).toBeNull();
      expect((await live(tx, KIND))!.valid).toBe(false);

      await tx.unsafe(UP);

      expect(await live(tx, FINDING)).toMatchObject({ def: fresh.finding.def, valid: true });
      expect(await live(tx, KIND)).toMatchObject({ def: fresh.kind.def, valid: true });
    });
  });

  it("is a strict no-op on the right definitions: same constraints, no table lock", async () => {
    await rolledBack(sql, async (tx) => {
      expect(await tableLocks(tx)).toEqual([]);
      await tx.unsafe(UP);
      expect(await live(tx, FINDING)).toEqual(fresh.finding);
      expect(await live(tx, KIND)).toEqual(fresh.kind);
      expect(await tableLocks(tx)).toEqual([]);

      // The down re-states the same end state, equally without touching either table.
      await tx.unsafe(DOWN);
      expect(await live(tx, FINDING)).toEqual(fresh.finding);
      expect(await live(tx, KIND)).toEqual(fresh.kind);
      expect(await tableLocks(tx)).toEqual([]);
    });
  });

  it("fails loudly, deleting nothing, when existing rows violate the expected definition", async () => {
    await rolledBack(sql, async (tx) => {
      await replace(tx, FINDING, "finding_type", `${STALE_FINDING_TYPES},'legacy_unknown'`);
      const kept = await insertFinding(tx, "legacy_unknown");
      const before = (await live(tx, FINDING))!;

      const err = await pgError(tx, (sp) => sp.unsafe(UP));
      expect(err.message).toMatch(/0408: 1 row\(s\) in public\.main_brain_findings violate the expected chk_mbf_finding_type/);

      const rows = await tx`SELECT finding_type FROM main_brain_findings WHERE id = ${kept}`;
      expect(rows).toEqual([{ finding_type: "legacy_unknown" }]);
      expect(await live(tx, FINDING)).toEqual(before);
    });
  });

  it("the down carries exactly the forward guard", () => {
    const body = (s: string) => s.slice(s.indexOf("DO $$"));
    expect(UP.indexOf("DO $$")).toBeGreaterThan(0);
    expect(body(DOWN)).toBe(body(UP));
  });
});
