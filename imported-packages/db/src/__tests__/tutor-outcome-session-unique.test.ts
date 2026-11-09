/**
 * Migrations 0280 + 0281 — tutor outcome-record uniqueness and served-surface
 * scoring truth (F05-B/F06c durability, F13 follow-up).
 *
 * 0280 turns the one-outcome-record-per-session invariant into a UNIQUE
 * partial index the database enforces (both tutor-svc writers race through
 * ON CONFLICT DO NOTHING against it), with a preflight that REFUSES to apply
 * over existing duplicates instead of deleting evidence rows. 0281 creates
 * tutor_served_surfaces — the only table a scoring receipt's spec may
 * resolve from. These pins keep the schema, the forward SQL, the journal and
 * the down files aligned; the testcontainer parity suite
 * (schema-migration-parity.test.ts) proves the columns against a real
 * migrated Postgres.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { getTableConfig } from "drizzle-orm/pg-core";
import { tutorOutcomeRecords, tutorServedSurfaces } from "../schema/learning.js";

const DB_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const read = (rel: string) => readFileSync(path.join(DB_ROOT, rel), "utf8");

describe("tutor_outcome_records — one record per session (migration 0280)", () => {
  it("the schema declares the UNIQUE partial session index, replacing the plain one", () => {
    const config = getTableConfig(tutorOutcomeRecords);
    const names = config.indexes.map((ix) => ix.config.name);
    expect(names).toContain("tutor_outcome_records_session_uq");
    expect(names).not.toContain("tutor_outcome_records_session_idx");
    const sessionUq = config.indexes.find(
      (ix) => ix.config.name === "tutor_outcome_records_session_uq",
    )!;
    expect(sessionUq.config.unique).toBe(true);
    expect(sessionUq.config.where).toBeDefined();
  });

  it("the forward migration preflights duplicates by RAISING, never deleting", () => {
    const sql = read("drizzle/0280_tutor_outcome_records_session_unique.sql");
    expect(sql).toContain("RAISE EXCEPTION");
    expect(sql).toMatch(/CREATE UNIQUE INDEX IF NOT EXISTS "tutor_outcome_records_session_uq"/);
    expect(sql).toMatch(/WHERE "session_id" IS NOT NULL/);
    expect(sql).toMatch(/DROP INDEX IF EXISTS "tutor_outcome_records_session_idx"/);
    // Loud refusal, not silent cleanup: no row deletion anywhere.
    expect(sql).not.toMatch(/\bDELETE\s+FROM\b/i);
  });

  it("the down migration restores the plain index and drops the unique one", () => {
    const down = read("drizzle/down/0280_tutor_outcome_records_session_unique.down.sql");
    expect(down).toMatch(/DROP INDEX IF EXISTS "tutor_outcome_records_session_uq"/);
    expect(down).toMatch(/CREATE INDEX IF NOT EXISTS "tutor_outcome_records_session_idx"/);
  });
});

describe("tutor_served_surfaces — receipt scoring truth (migration 0281)", () => {
  it("exposes the table with the resolution columns surface-submit keys on", () => {
    const columns = Object.keys(tutorServedSurfaces);
    for (const col of ["id", "tenantId", "learnerId", "tutorKey", "surfaceId", "scoring", "createdAt"]) {
      expect(columns, `missing column mapping: ${col}`).toContain(col);
    }
  });

  it("forward migration creates the table + lookup index; down drops both", () => {
    const sql = read("drizzle/0281_tutor_served_surfaces.sql");
    expect(sql).toMatch(/CREATE TABLE IF NOT EXISTS "tutor_served_surfaces"/);
    expect(sql).toMatch(/"scoring" jsonb NOT NULL/);
    expect(sql).toMatch(/"tutor_served_surfaces_learner_surface_idx"/);
    const down = read("drizzle/down/0281_tutor_served_surfaces.down.sql");
    expect(down).toMatch(/DROP TABLE IF EXISTS "tutor_served_surfaces"/);
  });

  it("both migrations are journaled in order (idx 280, 281)", () => {
    const journal = JSON.parse(read("drizzle/meta/_journal.json")) as {
      entries: Array<{ idx: number; tag: string }>;
    };
    const byTag = new Map(journal.entries.map((e) => [e.tag, e.idx]));
    expect(byTag.get("0280_tutor_outcome_records_session_unique")).toBe(280);
    expect(byTag.get("0281_tutor_served_surfaces")).toBe(281);
  });
});
