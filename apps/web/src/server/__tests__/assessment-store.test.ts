/**
 * Cross-role shared assessment — the SAME instrument is served to whichever role
 * is signed in (parent / teacher / caregiver / therapist), each stored as its own
 * role-tagged row for the same learner. Verifies the multi-rater store + access.
 */
import { describe, it, expect, beforeAll } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import { learnerAssessments } from "../db/schema";
import { DEFAULT_TENANT_ID as T } from "../core/rbac";
import { canAssess, getOrCreateAssessment, saveSection } from "../services/assessment/store";

let db: Db;
beforeAll(async () => {
  db = await createTestDb();
  await seed(db);
});

// Seed: Sarah (parent) + Grandma Lee (caregiver) guard Liam; staff are tenant-scoped.
const parent = { id: "sarah", role: "parent" as const, tenantId: T };
const caregiver = { id: "grandma-lee", role: "caregiver" as const, tenantId: T };
const teacher = { id: "ms-johnson", role: "teacher" as const, tenantId: T };
const therapist = { id: "david-reyes", role: "therapist" as const, tenantId: T };
const stranger = { id: "stranger", role: "parent" as const, tenantId: T };
const learner = { id: "liam", role: "learner" as const, tenantId: T };

describe("cross-role assessment access", () => {
  it("parent and caregiver who guard the learner may assess; a stranger may not", async () => {
    expect(await canAssess(db, parent, "liam")).toBe(true);
    expect(await canAssess(db, caregiver, "liam")).toBe(true);
    expect(await canAssess(db, stranger, "liam")).toBe(false);
  });
  it("tenant-scoped staff (teacher/therapist) may assess; a learner may not", async () => {
    expect(await canAssess(db, teacher, "liam")).toBe(true);
    expect(await canAssess(db, therapist, "liam")).toBe(true);
    expect(await canAssess(db, learner, "liam")).toBe(false);
  });
});

describe("the same instrument, stored per role", () => {
  it("serves each role its own row and persists section answers", async () => {
    const p = await getOrCreateAssessment(db, parent, "liam");
    expect(p).toMatchObject({ learnerId: "liam", submitted: false });
    expect(p.completedSections).toEqual([]);

    await saveSection(db, parent, "liam", "focus", { subjects: ["math", "reading"] });
    await saveSection(db, teacher, "liam", "focus", { subjects: ["writing"] });

    const pAfter = await getOrCreateAssessment(db, parent, "liam");
    const tAfter = await getOrCreateAssessment(db, teacher, "liam");
    expect(pAfter.answers["focus.subjects"]).toEqual(["math", "reading"]);
    expect(tAfter.answers["focus.subjects"]).toEqual(["writing"]);
    expect(pAfter.completedSections).toContain("focus");

    // Two distinct rows for the same learner, discriminated by respondent role.
    const rows = await db
      .select()
      .from(learnerAssessments)
      .where(eq(learnerAssessments.learnerId, "liam"));
    const roles = rows.map((r) => r.respondentRole).sort();
    expect(roles).toEqual(["parent", "teacher"]);
  });

  it("get-or-create is idempotent per respondent (no duplicate rows)", async () => {
    await getOrCreateAssessment(db, caregiver, "liam");
    await getOrCreateAssessment(db, caregiver, "liam");
    const rows = await db
      .select()
      .from(learnerAssessments)
      .where(and(eq(learnerAssessments.learnerId, "liam"), eq(learnerAssessments.respondentId, "grandma-lee")));
    expect(rows.length).toBe(1);
  });
});
