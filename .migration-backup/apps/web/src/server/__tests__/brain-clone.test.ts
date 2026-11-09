import { describe, it, expect, beforeAll } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T } from "../core/rbac";
import { getBrainCloneState, regenerateBrainClone, approveBrainClone } from "../services/brain/clone";
import { runTutorTurn } from "../brain/orchestrator";

let db: Db;
beforeAll(async () => { db = await createTestDb(); await seed(db); });

// Sarah guards Liam (seed guardianIds); a stranger guards no one.
const parent = { id: "sarah", role: "parent" as const, tenantId: T };
const stranger = { id: "stranger", role: "parent" as const, tenantId: T };
const goal = { skillId: "rf.3.3", subject: "reading", targetMastery: 0.8 };
const obs = { isCorrect: true, attemptsOnBeat: 1, recentMissStreak: 0, hintsUsed: 0, secondsOnBeat: 12, frustration: false };

describe("Brain-Clone review gate (PROMPT 3)", () => {
  it("regenerate RETURNS the clone to review and CLOSES the teach gate (never silently applies)", async () => {
    const before = await getBrainCloneState(db, parent, "liam");
    expect(before?.approvalStatus).toBe("approved");
    expect(before?.inReview).toBe(false);

    const r = await regenerateBrainClone(db, parent, "liam");
    expect(r.approvalStatus).toBe("pending_parent_review");
    expect(r.inReview).toBe(true);
    expect(r.version).toBe((before?.version ?? 1) + 1);

    // append-only version history captured the rebaseline
    const snaps = await db.select().from(s.brainStateSnapshots)
      .where(and(eq(s.brainStateSnapshots.learnerId, "liam"), eq(s.brainStateSnapshots.trigger, "rebaseline")));
    expect(snaps.length).toBeGreaterThan(0);

    // the orchestrator MUST refuse to teach a clone that is back in review
    await expect(runTutorTurn(db, { tenantId: T, learnerId: "liam", learnerName: "Liam", goal, observation: obs }))
      .rejects.toThrow(/teach_gate/);
  });

  it("approve makes the clone teach-ready again (gate re-opens)", async () => {
    const a = await approveBrainClone(db, parent, "liam");
    expect(a.approvalStatus).toBe("approved");
    expect(a.inReview).toBe(false);

    const snaps = await db.select().from(s.brainStateSnapshots)
      .where(and(eq(s.brainStateSnapshots.learnerId, "liam"), eq(s.brainStateSnapshots.trigger, "parent_approved")));
    expect(snaps.length).toBeGreaterThan(0);

    // teaching works once approved
    const d = await runTutorTurn(db, { tenantId: T, learnerId: "liam", learnerName: "Liam", goal, observation: obs });
    expect(d.traceId).toBeTruthy();
  });

  it("refuses a parent who does not guard the learner (cross-guardian write)", async () => {
    await expect(regenerateBrainClone(db, stranger, "liam")).rejects.toThrow(/forbidden/);
    await expect(approveBrainClone(db, stranger, "liam")).rejects.toThrow(/forbidden/);
    expect(await getBrainCloneState(db, stranger, "liam")).toBeNull();
    // unchanged: still approved after the refused writes
    expect((await getBrainCloneState(db, parent, "liam"))?.approvalStatus).toBe("approved");
  });
});
