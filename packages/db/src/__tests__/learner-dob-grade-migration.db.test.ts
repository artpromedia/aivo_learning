/**
 * Migration 0382 (learner date of birth + grade placement) down and up on a
 * real, fully migrated database, inside one transaction that is rolled back
 * at the end (the shared test database is left exactly as it was).
 *
 * The session runs in America/Los_Angeles on purpose: the conversion must
 * keep each child's calendar day whatever the session time zone (the bare
 * `(date_of_birth AT TIME ZONE 'UTC')::date` would move every birthday back
 * a day there).
 */
import { afterAll, test } from "vitest";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { sql } from "drizzle-orm";
import { createDb } from "../index.js";

const db = process.env.DATABASE_URL ? createDb(process.env.DATABASE_URL) : null;
if (!db && process.env.AIVO_REQUIRE_DB_CERTIFICATION === "1") throw Error("DATABASE_URL required");
afterAll(async () => {
  await (db as any)?.$client?.end?.();
});

const ROLLBACK = new Error("rollback: test transaction");
/** A driver error (or Drizzle's wrapper of one) naming the violated constraint. */
const violates = (name: string) => (err: any) =>
  [err?.constraint_name, err?.cause?.constraint_name, err?.message, err?.cause?.message].some((v) => String(v ?? "").includes(name));
const rows = (r: any) => (Array.isArray(r) ? r : r.rows);

test.skipIf(!db)("0382 down/up: date_of_birth timestamp <-> date keeps the calendar day; new columns, tables, fences and RLS round-trip", async () => {
  const up = await readFile(new URL("../../drizzle/0382_learner_dob_grade_placement.sql", import.meta.url), "utf8");
  const down = await readFile(new URL("../../drizzle/down/0382_learner_dob_grade_placement.down.sql", import.meta.url), "utf8");
  const tenant = "a0382000-0000-4000-8000-000000000001";
  const parent = "a0382000-0000-4000-8000-000000000002";
  const kidA = "a0382000-0000-4000-8000-000000000003";
  const kidB = "a0382000-0000-4000-8000-000000000004";
  const learnerA = "a0382000-0000-4000-8000-000000000005";
  const learnerB = "a0382000-0000-4000-8000-000000000006";

  await assert.rejects(
    db!.transaction(async (tx) => {
      const q = async (s: any) => rows(await tx.execute(s));
      const column = async (name: string) =>
        (await q(sql`SELECT data_type FROM information_schema.columns WHERE table_schema = 'public' AND table_name = 'learners' AND column_name = ${name}`))[0]?.data_type ?? null;
      const table = async (name: string) => (await q(sql`SELECT to_regclass(${"public." + name}) AS t`))[0].t;
      const fenced = async () =>
        (await q(sql`SELECT r.relname FROM pg_trigger g JOIN pg_class r ON r.oid = g.tgrelid
           WHERE g.tgname = 'aivo_privacy_erasure_fence' AND r.relname IN ('grade_rollovers', 'user_onboarding_confirmations') ORDER BY 1`)).map((r: any) => r.relname);

      await tx.execute(sql`SET LOCAL TimeZone = 'America/Los_Angeles'`);
      await tx.execute(sql`INSERT INTO tenants (id, name, type) VALUES (${tenant}::uuid, 'Migration 0382', 'B2C_FAMILY')`);
      await tx.execute(sql`INSERT INTO users (id, tenant_id, name, role) VALUES
        (${parent}::uuid, ${tenant}::uuid, 'P', 'PARENT'), (${kidA}::uuid, ${tenant}::uuid, 'A', 'LEARNER'), (${kidB}::uuid, ${tenant}::uuid, 'B', 'LEARNER')`);
      await tx.execute(sql`INSERT INTO learners (id, tenant_id, user_id, parent_id, name, date_of_birth, grade_level, grade_source, grade_school_year)
        VALUES (${learnerA}::uuid, ${tenant}::uuid, ${kidA}::uuid, ${parent}::uuid, 'A', '2018-06-15', 'Grade 2', 'suggested_auto', '2026-27')`);
      await tx.execute(sql`INSERT INTO grade_rollovers (learner_id, tenant_id, school_year, from_grade, to_grade) VALUES (${learnerA}::uuid, ${tenant}::uuid, '2027-28', 'Grade 2', 'Grade 3')`);
      await tx.execute(sql`INSERT INTO user_onboarding_confirmations (user_id, tenant_id, kind, document_version) VALUES (${parent}::uuid, ${tenant}::uuid, 'terms', 'v1')`);

      // HEAD shape.
      assert.equal(await column("date_of_birth"), "date");
      assert.equal(await column("grade_source"), "character varying");
      assert.deepEqual(await fenced(), ["grade_rollovers", "user_onboarding_confirmations"]);
      // Nested transactions are savepoints: a refused statement does not abort the test transaction.
      await assert.rejects(
        tx.transaction(async (sp) => sp.execute(sql`UPDATE learners SET grade_source = 'guessed' WHERE id = ${learnerA}::uuid`)),
        violates("learners_grade_source_check"),
      );
      await assert.rejects(
        tx.transaction(async (sp) =>
          sp.execute(sql`INSERT INTO grade_rollovers (learner_id, tenant_id, school_year, from_grade, to_grade) VALUES (${learnerA}::uuid, ${tenant}::uuid, '2027-28', 'Grade 2', 'Grade 3')`),
        ),
        violates("uniq_grade_rollovers_learner_year"),
      );

      // DOWN.
      await tx.execute(sql.raw(down));
      assert.equal(await column("date_of_birth"), "timestamp without time zone");
      for (const c of ["grade_source", "grade_school_year", "grade_rule_version", "grade_needs_confirmation"]) assert.equal(await column(c), null, c);
      assert.equal(await table("grade_rollovers"), null);
      assert.equal(await table("user_onboarding_confirmations"), null);
      assert.deepEqual(await fenced(), []);
      assert.equal((await q(sql`SELECT to_char(date_of_birth, 'YYYY-MM-DD HH24:MI:SS') AS v FROM learners WHERE id = ${learnerA}::uuid`))[0].v, "2018-06-15 00:00:00", "the day, at midnight");

      // Old data: a midnight-UTC timestamp and one with a time of day.
      await tx.execute(sql`INSERT INTO learners (id, tenant_id, user_id, parent_id, name, date_of_birth) VALUES (${learnerB}::uuid, ${tenant}::uuid, ${kidB}::uuid, ${parent}::uuid, 'B', '2016-03-01 23:30:00')`);
      const preCheck = await q(sql`SELECT id::text FROM learners WHERE tenant_id = ${tenant}::uuid AND date_of_birth IS NOT NULL AND date_of_birth::time <> time '00:00'`);
      assert.deepEqual(preCheck.map((r: any) => r.id), [learnerB], "the migration header's pre-check finds the row to review");

      // UP again, still in a Los Angeles session.
      await tx.execute(sql.raw(up));
      assert.equal(await column("date_of_birth"), "date");
      const days = await q(sql`SELECT id::text, to_char(date_of_birth, 'YYYY-MM-DD') AS d, grade_source FROM learners WHERE tenant_id = ${tenant}::uuid ORDER BY id`);
      assert.deepEqual(
        days.map((r: any) => [r.id, r.d, r.grade_source]),
        [
          [learnerA, "2018-06-15", null],
          [learnerB, "2016-03-01", null],
        ],
        "the UTC calendar day survives a Los Angeles session; existing rows have an unknown grade source",
      );
      assert.equal(await table("grade_rollovers"), "grade_rollovers");
      assert.deepEqual(await fenced(), ["grade_rollovers", "user_onboarding_confirmations"]);
      const policies = await q(sql`SELECT tablename FROM pg_policies WHERE tablename IN ('grade_rollovers', 'user_onboarding_confirmations') ORDER BY 1`);
      assert.deepEqual(policies.map((p: any) => p.tablename), ["grade_rollovers", "user_onboarding_confirmations"]);
      // The forward file is re-runnable (IF NOT EXISTS / DROP … IF EXISTS
      // guards) and a second conversion keeps the day.
      await tx.execute(sql.raw(up));
      const again = await q(sql`SELECT to_char(date_of_birth, 'YYYY-MM-DD') AS d FROM learners WHERE tenant_id = ${tenant}::uuid ORDER BY id`);
      assert.deepEqual(again.map((r: any) => r.d), ["2018-06-15", "2016-03-01"]);
      throw ROLLBACK;
    }),
    (err: unknown) => err === ROLLBACK,
  );
});
