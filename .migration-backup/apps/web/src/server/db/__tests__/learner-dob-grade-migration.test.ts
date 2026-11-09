import { describe, expect, it } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { sql } from "drizzle-orm";
import { createTestDb } from "../client";

/** Up files split on drizzle's breakpoints; generated down files are one statement per `;`. */
const run = async (db: Awaited<ReturnType<typeof createTestDb>>, file: string) => {
  const text = fs.readFileSync(path.join(process.cwd(), "src/server/db/migrations", file), "utf8");
  const parts = text.includes("--> statement-breakpoint")
    ? text.split("--> statement-breakpoint")
    : text.split("\n").filter((line) => !line.trim().startsWith("--")).join("\n").split(/;\s*(?:\n|$)/);
  for (const part of parts.filter((p) => p.trim())) {
    await db.execute(sql.raw(part));
  }
};

const learnerColumns = async (db: Awaited<ReturnType<typeof createTestDb>>) =>
  (await db.execute(sql`SELECT column_name, data_type FROM information_schema.columns WHERE table_name = 'learners'`)).rows as Array<{ column_name: string; data_type: string }>;

const NEW_COLUMNS = ["country", "date_of_birth", "grade_needs_confirmation", "grade_rule_version", "grade_school_year", "grade_source", "postal_code", "schooling_mode"];

describe("0070_learner_dob_grade_provenance up/down/up", () => {
  it("adds a calendar-date date_of_birth plus grade provenance, keeps the day in any time zone, and reverses cleanly", async () => {
    const db = await createTestDb();
    const cols = await learnerColumns(db);
    expect(cols.filter((c) => NEW_COLUMNS.includes(c.column_name)).map((c) => c.column_name).sort()).toEqual(NEW_COLUMNS);
    expect(cols.find((c) => c.column_name === "date_of_birth")?.data_type).toBe("date");

    // A calendar date reads back as the same day whatever the session time zone.
    for (const tz of ["America/Los_Angeles", "UTC", "Asia/Kolkata"]) {
      await db.execute(sql.raw(`SET TIME ZONE '${tz}'`));
      const id = `mig-${tz}`;
      await db.execute(sql`INSERT INTO learners (id, tenant_id, first_name, last_name, grade, date_of_birth, grade_source) VALUES (${id}, 't', 'A', '', 'K', '2020-03-10', 'suggested_auto')`);
      const [row] = (await db.execute(sql`SELECT date_of_birth::text AS dob, grade_needs_confirmation FROM learners WHERE id = ${id}`)).rows as Array<{ dob: string; grade_needs_confirmation: boolean }>;
      expect(row.dob).toBe("2020-03-10");
      expect(row.grade_needs_confirmation).toBe(false);
    }
    await db.execute(sql.raw(`SET TIME ZONE 'UTC'`));
    await expect(db.execute(sql`INSERT INTO learners (id, tenant_id, first_name, last_name, grade, grade_source) VALUES ('bad', 't', 'A', '', 'K', 'guessed')`)).rejects.toThrow();

    await run(db, "down/0071_user_onboarding_confirmations.down.sql");
    await run(db, "down/0070_learner_dob_grade_provenance.down.sql");
    expect((await learnerColumns(db)).filter((c) => NEW_COLUMNS.includes(c.column_name))).toHaveLength(0);
    // The rows themselves survive the down migration.
    expect((await db.execute(sql`SELECT id FROM learners WHERE id LIKE 'mig-%'`)).rows).toHaveLength(3);

    await run(db, "0070_learner_dob_grade_provenance.sql");
    await run(db, "0071_user_onboarding_confirmations.sql");
    expect((await learnerColumns(db)).filter((c) => NEW_COLUMNS.includes(c.column_name))).toHaveLength(NEW_COLUMNS.length);
  });
});

describe("0071_user_onboarding_confirmations up/down/up", () => {
  it("keeps one row per user, kind and document version, and refuses an unknown kind", async () => {
    const db = await createTestDb();
    await db.execute(sql`INSERT INTO user_onboarding_confirmations (id, tenant_id, user_id, kind, document_version) VALUES ('a', 't', 'u', 'terms', 'v1'), ('b', 't', 'u', 'guardian_attestation', 'v1')`);
    await expect(db.execute(sql`INSERT INTO user_onboarding_confirmations (id, tenant_id, user_id, kind, document_version) VALUES ('c', 't', 'u', 'terms', 'v1')`)).rejects.toThrow();
    await expect(db.execute(sql`INSERT INTO user_onboarding_confirmations (id, tenant_id, user_id, kind, document_version) VALUES ('d', 't', 'u', 'cookies', 'v1')`)).rejects.toThrow();
    await run(db, "down/0071_user_onboarding_confirmations.down.sql");
    expect((await db.execute(sql`SELECT table_name FROM information_schema.tables WHERE table_name = 'user_onboarding_confirmations'`)).rows).toHaveLength(0);
    await run(db, "0071_user_onboarding_confirmations.sql");
    expect((await db.execute(sql`SELECT * FROM user_onboarding_confirmations`)).rows).toHaveLength(0);
  });
});
