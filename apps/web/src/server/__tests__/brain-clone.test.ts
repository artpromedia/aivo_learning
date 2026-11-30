import { describe, it, expect, beforeAll } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T } from "../core/rbac";
import { getBrainCloneState, regenerateBrainClone, approveBrainClone, brainReviewRevision } from "../services/brain/clone";
import { runTutorTurn } from "../brain/orchestrator";
import { newestBrainState } from "../services/brain/governing";
import { makeParentBrainDecision } from "@/lib/brain-clone/parent-decision";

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
    const row = await newestBrainState(db, T, "liam");
    const decision = makeParentBrainDecision(brainReviewRevision(row!), "approved", true, true);
    const [a, replay] = await Promise.all([
      approveBrainClone(db, parent, "liam", decision),
      approveBrainClone(db, parent, "liam", decision),
    ]);
    expect(a.decision).toBe("approved");
    expect(replay).toEqual(a);
    expect((await getBrainCloneState(db, parent, "liam"))?.inReview).toBe(false);

    const snaps = await db.select().from(s.brainStateSnapshots)
      .where(and(eq(s.brainStateSnapshots.learnerId, "liam"), eq(s.brainStateSnapshots.trigger, "parent_approved")));
    expect(snaps).toHaveLength(1);

    // teaching works once approved
    const d = await runTutorTurn(db, { tenantId: T, learnerId: "liam", learnerName: "Liam", goal, observation: obs });
    expect(d.traceId).toBeTruthy();
  });

  it("keeps teaching gated on stale and declined reviews", async () => {
    await regenerateBrainClone(db, parent, "liam");
    const row = await newestBrainState(db, T, "liam");
    const revision = brainReviewRevision(row!);
    await expect(approveBrainClone(db, parent, "liam",
      makeParentBrainDecision({ ...revision, brainVersion: revision.brainVersion - 1 }, "approved", true, true),
    )).rejects.toThrow("stale_brain_review");

    const decline = makeParentBrainDecision(revision, "declined", false, false);
    const receipt = await approveBrainClone(db, parent, "liam", decline);
    await expect(approveBrainClone(db, parent, "liam", decline)).resolves.toEqual(receipt);
    expect(receipt.decision).toBe("declined");
    await expect(runTutorTurn(db, { tenantId: T, learnerId: "liam", learnerName: "Liam", goal, observation: obs }))
      .rejects.toThrow(/teach_gate/);
  });

  it("refuses a parent who does not guard the learner (cross-guardian write)", async () => {
    await expect(regenerateBrainClone(db, stranger, "liam")).rejects.toThrow(/forbidden/);
    await expect(approveBrainClone(db, stranger, "liam")).rejects.toThrow(/forbidden/);
    expect(await getBrainCloneState(db, stranger, "liam")).toBeNull();
    expect((await getBrainCloneState(db, parent, "liam"))?.approvalStatus).toBe("declined");
  });
});
