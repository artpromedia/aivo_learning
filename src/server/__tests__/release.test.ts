/**
 * Release-readiness tests (PROMPT 7) — idempotent seeding (safe to re-run) and additive
 * (expand/contract) migrations (no destructive ops that would block a zero-downtime deploy/rollback).
 */
import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { createTestDb } from "../db/client";
import { seedIfEmpty } from "../db/seed";
import * as s from "../db/schema";

describe("idempotent seeding", () => {
  it("seedIfEmpty is a no-op on the second run (no duplicate rows)", async () => {
    const db = await createTestDb();
    await seedIfEmpty(db);
    const first = (await db.select().from(s.learners)).length;
    await seedIfEmpty(db); // re-run
    const second = (await db.select().from(s.learners)).length;
    expect(first).toBeGreaterThan(0);
    expect(second).toBe(first);
  });
});

describe("migration safety (expand/contract)", () => {
  it("every migration is additive — no DROP TABLE / DROP COLUMN", () => {
    const dir = path.join(process.cwd(), "src/server/db/migrations");
    const files = fs.readdirSync(dir).filter((f) => f.endsWith(".sql"));
    expect(files.length).toBeGreaterThanOrEqual(3);
    for (const f of files) {
      const sql = fs.readFileSync(path.join(dir, f), "utf8").toUpperCase();
      expect(sql.includes("DROP TABLE")).toBe(false);
      expect(sql.includes("DROP COLUMN")).toBe(false);
    }
  });
});
