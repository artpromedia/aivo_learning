/**
 * AIVO-P1-12 — parent-initiated Brain Clone build (the pre-build recovery path).
 *
 * Since approval refuses to fabricate a clone (AIVO-P0-04), a learner whose
 * event-driven build never ran was stuck at an honest dead end: readiness said
 * "ready", nothing built, approval refused. initiateBrainCloneBuild is the
 * recovery — the SAME gated build, human-initiated. These tests pin that it
 * can only RE-RUN the trigger, never bypass a gate:
 *
 *   - no baseline → blocked (plain-language blocker), nothing created;
 *   - baseline but no consent → blocked, nothing created (COPPA holds);
 *   - both → builds a clone born pending_parent_review — NEVER approved;
 *   - already built → idempotent no-op;
 *   - cross-guardian actors are refused.
 */
import { describe, it, expect, beforeAll } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T } from "../core/rbac";
import { initiateBrainCloneBuild } from "../services/brain/cloneEvents";

const LEARNER = "test-build-init-learner";
const parent = { id: "sarah", role: "parent" as const, tenantId: T };

let db: Db;
beforeAll(async () => {
  db = await createTestDb();
  await seed(db);
  await db.insert(s.learners).values({
    id: LEARNER,
    tenantId: T,
    firstName: "Build",
    lastName: "Init",
    grade: "Grade 2",
    functioningLevel: "STANDARD",
    guardianIds: ["sarah"],
  });
});

async function cloneRow() {
  const rows = await db
    .select()
    .from(s.brainStates)
    .where(and(eq(s.brainStates.tenantId, T), eq(s.brainStates.learnerId, LEARNER)));
  return rows[0] ?? null;
}

describe("initiateBrainCloneBuild", () => {
  it("refuses a non-guardian actor", async () => {
    const stranger = { id: "stranger", role: "parent" as const, tenantId: T };
    await expect(initiateBrainCloneBuild(db, stranger, LEARNER)).rejects.toThrow(/forbidden/);
  });

  it("blocks without a baseline and creates nothing", async () => {
    const r = await initiateBrainCloneBuild(db, parent, LEARNER);
    expect(r.outcome).toBe("blocked");
    expect(r.blockers?.join(" ")).toMatch(/baseline/i);
    expect(await cloneRow()).toBeNull();
  });

  it("blocks without consent even with a baseline — the COPPA gate holds", async () => {
    await db.insert(s.learnerBaselines).values({ tenantId: T, learnerId: LEARNER, score: 5, total: 6 });
    const r = await initiateBrainCloneBuild(db, parent, LEARNER);
    expect(r.outcome).toBe("blocked");
    expect(r.blockers?.join(" ")).toMatch(/consent/i);
    expect(await cloneRow()).toBeNull();
  });

  it("builds once everything is present — born pending review, NEVER approved", async () => {
    await db.insert(s.consents).values({ tenantId: T, learnerId: LEARNER, guardianId: "sarah", status: "active" });
    const r = await initiateBrainCloneBuild(db, parent, LEARNER);
    expect(r.outcome).toBe("built");
    const row = await cloneRow();
    expect(row).not.toBeNull();
    // The human gate is untouched: initiation must not open the teach gate.
    expect(row!.approvalStatus).toBe("pending_parent_review");
  });

  it("a second initiation is an idempotent no-op", async () => {
    const r = await initiateBrainCloneBuild(db, parent, LEARNER);
    expect(r.outcome).toBe("already_built");
  });

  it("audits every attempt with its outcome", async () => {
    const rows = await db
      .select()
      .from(s.auditEvents)
      .where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.subjectId, LEARNER)));
    const outcomes = rows
      .filter((r) => r.action === "initiate_brain_clone_build")
      .map((r) => (r.details as { outcome?: string }).outcome);
    expect(outcomes).toContain("blocked_no_baseline");
    expect(outcomes).toContain("blocked_no_consent");
    expect(outcomes).toContain("built");
    expect(outcomes).toContain("already_built");
  });
});
