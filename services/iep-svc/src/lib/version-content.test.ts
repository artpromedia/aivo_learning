/**
 * DV6 / audit DB5: the content hash selects a frozen set of columns, so a
 * column a migration adds to a signed child table never changes the hash of
 * a version signed before it. The real-Postgres case proves a version hashed
 * with the old whole-row select still verifies under explicit selection.
 */
import { beforeAll, describe, expect, it } from "vitest";
import { eq, getTableColumns, sql } from "drizzle-orm";
import * as dbModule from "@aivo/db";
import { createDb, spedGoals, spedIepPlans, spedIepVersions, spedObjectives, type Database } from "@aivo/db";
import { contentHashOf } from "./canonical-json.js";
import {
  VERSION_CONTENT_COLUMNS,
  assembleVersionContent,
  computeVersionContentHash,
  pickColumns,
} from "./version-content.js";

const tables = Object.keys(VERSION_CONTENT_COLUMNS) as (keyof typeof VERSION_CONTENT_COLUMNS)[];

function table(name: string): Record<string, unknown> {
  return (dbModule as unknown as Record<string, Record<string, unknown>>)[name]!;
}

describe("version content explicit columns", () => {
  it("every frozen column exists on its table", () => {
    for (const name of tables) {
      const columns = Object.keys(getTableColumns(table(name) as never));
      for (const column of VERSION_CONTENT_COLUMNS[name]) expect(columns, `${name}.${column}`).toContain(column);
    }
  });

  it("refuses a column the table does not have", () => {
    expect(() => pickColumns(spedGoals, ["statement", "notAColumn"])).toThrow(/notAColumn/);
  });

  it("selects explicit columns and ignores a column added later", async () => {
    const selections: Record<string, unknown>[] = [];
    const fullRow = (fields: Record<string, unknown>) => {
      const row: Record<string, unknown> = { addedByLaterMigration: "x" };
      for (const key of Object.keys(fields)) row[key] = `v:${key}`;
      return row;
    };
    const fakeDb = {
      select(fields?: Record<string, unknown>) {
        if (!fields) throw new Error("whole-row select is not allowed for hashed content");
        selections.push(fields);
        const project = (row: Record<string, unknown>) =>
          Object.fromEntries(Object.keys(fields).map((k) => [k, row[k]]));
        const chain = {
          from: () => chain,
          where: () => chain,
          orderBy: async () => [project(fullRow(fields))],
        };
        return chain;
      },
    };
    const content = await assembleVersionContent(fakeDb as never, crypto.randomUUID());
    expect(selections).toHaveLength(tables.length);
    expect(JSON.stringify(content)).not.toContain("addedByLaterMigration");
    const goals = content.goals as Record<string, unknown>[];
    expect(Object.keys(goals[0]!).sort()).toEqual([...VERSION_CONTENT_COLUMNS.spedGoals].sort());
  });
});

let db: Database | null = null;
let skipReason = "";

beforeAll(() => {
  const url = process.env.AIVO_TEST_DATABASE_URL;
  if (!url) {
    skipReason = "AIVO_TEST_DATABASE_URL not set (no reachable Postgres)";
    return;
  }
  db = createDb(url);
});

describe("version content hash on real Postgres", () => {
  it("matches the whole-row hash an existing signature was made over", async (ctx) => {
    if (!db) return ctx.skip(skipReason);
    const tenantId = crypto.randomUUID();
    const districtId = crypto.randomUUID();
    const schoolId = crypto.randomUUID();
    const learnerId = crypto.randomUUID();
    const actorId = crypto.randomUUID();
    const [plan] = await db
      .insert(spedIepPlans)
      .values({ tenantId, districtId, schoolId, learnerId, lifecycleState: "active", createdBy: actorId })
      .returning();
    const versionId = crypto.randomUUID();
    await db.insert(spedIepVersions).values({
      id: versionId,
      tenantId,
      districtId,
      schoolId,
      learnerId,
      planId: plan!.id,
      versionNumber: 1,
      state: "draft",
      contentHash: "pending",
      reason: "initial",
      createdBy: actorId,
    });
    const scope = { tenantId, districtId, schoolId, learnerId, planId: plan!.id, versionId, createdBy: actorId };
    const [goal] = await db
      .insert(spedGoals)
      .values({ ...scope, statement: "Read 90 wcpm.", domain: "reading", baselineStatement: "40 wcpm.", targetStatement: "90 wcpm.", objectivesRequired: true })
      .returning({ id: spedGoals.id });
    await db
      .insert(spedObjectives)
      .values({ ...scope, goalId: goal!.id, statement: "Read 65 wcpm.", sequence: 1, criterion: "65 wcpm twice" });

    // Reproduce the whole-row hash over the columns that existed when
    // signatures were made, regardless of which later migrations are applied.
    const legacy = {
      ...await assembleVersionContent(db, versionId),
      goals: await db.select(pickColumns(spedGoals, VERSION_CONTENT_COLUMNS.spedGoals) as Pick<
        typeof spedGoals, (typeof VERSION_CONTENT_COLUMNS.spedGoals)[number]
      >)
        .from(spedGoals).where(eq(spedGoals.versionId, versionId)),
      objectives: await db.select(pickColumns(spedObjectives, VERSION_CONTENT_COLUMNS.spedObjectives) as Pick<
        typeof spedObjectives, (typeof VERSION_CONTENT_COLUMNS.spedObjectives)[number]
      >)
        .from(spedObjectives).where(eq(spedObjectives.versionId, versionId)),
    };
    const priorHash = contentHashOf(legacy);
    expect(await computeVersionContentHash(db, versionId)).toBe(priorHash);

    await db.transaction(async (tx) => {
      // Shadow only this connection's objective table to exercise both
      // schemas without changing shared tables or signed rows.
      await tx.execute(sql`CREATE TEMP TABLE sped_objectives ON COMMIT DROP AS
        SELECT * FROM ${spedObjectives} WHERE ${spedObjectives.versionId} = ${versionId}`);
      await tx.execute(sql`ALTER TABLE pg_temp.sped_objectives
        DROP COLUMN IF EXISTS skill_refs, DROP COLUMN IF EXISTS standard_refs`);
      expect(await computeVersionContentHash(tx, versionId)).toBe(priorHash);

      await tx.execute(sql`ALTER TABLE pg_temp.sped_objectives
        ADD COLUMN skill_refs jsonb NOT NULL DEFAULT '[]'::jsonb,
        ADD COLUMN standard_refs jsonb NOT NULL DEFAULT '[]'::jsonb`);
      expect(await computeVersionContentHash(tx, versionId)).toBe(priorHash);

      const skillRefs = [{ skillId: "fluency" }];
      const standardRefs = [{ framework: "CCSS", code: "RF.3.4" }];
      await tx.execute(sql`UPDATE pg_temp.sped_objectives SET skill_refs = ${JSON.stringify(skillRefs)}::jsonb`);
      const skillOnly = contentHashOf({ ...legacy, objectives: [{ ...legacy.objectives[0], skillRefs }] });
      expect(skillOnly).not.toBe(priorHash);
      expect(await computeVersionContentHash(tx, versionId)).toBe(skillOnly);

      await tx.execute(sql`UPDATE pg_temp.sped_objectives SET standard_refs = ${JSON.stringify(standardRefs)}::jsonb`);
      const withLinks = contentHashOf({ ...legacy, objectives: [{ ...legacy.objectives[0], skillRefs, standardRefs }] });
      expect(withLinks).not.toBe(skillOnly);
      expect(await computeVersionContentHash(tx, versionId)).toBe(withLinks);
    });
  });
});
