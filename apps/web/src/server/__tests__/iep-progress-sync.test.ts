import { beforeEach, afterEach, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T, type Actor } from "../core/rbac";
import { publish, _resetSubscribers } from "../events/bus";
import { EVENTS } from "../events/types";
import { recomputeProgress, statusFromPct, recordGoalProgress, getGoalTimeline, registerProgressSync } from "../services/iep/progressSync";

afterEach(() => _resetSubscribers());

describe("recomputeProgress (pure)", () => {
  it("weights recent evidence more than old", () => {
    const now = new Date("2026-06-20T00:00:00Z");
    const old = new Date("2026-05-01T00:00:00Z"); // ~50 days earlier
    // old low + recent high → blended pulled toward recent
    const blended = recomputeProgress([
      { value: 20, weight: 1, observedAt: old },
      { value: 90, weight: 1, observedAt: now },
    ], now);
    expect(blended).toBeGreaterThan(70);
  });
  it("returns the constant when all observations agree", () => {
    const now = new Date();
    expect(recomputeProgress([{ value: 75, weight: 1, observedAt: now }, { value: 75, weight: 1, observedAt: now }], now)).toBe(75);
  });
  it("statusFromPct bands match the seed vocabulary", () => {
    expect(statusFromPct(85).statusKind).toBe("on_track");
    expect(statusFromPct(60).statusKind).toBe("monitor");
    expect(statusFromPct(30).statusKind).toBe("off_track");
  });
});

describe("recordGoalProgress + timeline", () => {
  let db: Db;
  const teacher: Actor = { id: "ppl-alvarez", role: "teacher", tenantId: T };
  beforeEach(async () => {
    db = await createTestDb();
    await seed(db);
  });

  it("shows linked mastery in the timeline without changing the measured percentage or status", async () => {
    const [goal] = await db.select().from(s.iepGoals).where(and(eq(s.iepGoals.tenantId, T), eq(s.iepGoals.learnerId, "liam")));
    const manual = await recordGoalProgress(db, { tenantId: T, learnerId: "liam", goalId: goal.id, source: "manual", value: 60, note: "teacher check" });
    const updated = await recordGoalProgress(db, { tenantId: T, learnerId: "liam", goalId: goal.id, source: "ai", value: 90, note: "tutor session" });
    expect(updated).toBeTruthy();
    expect(updated!.pct).toBe(60);
    expect(updated!.statusKind).toBe(manual!.statusKind);

    const timeline = await getGoalTimeline(db, teacher, "liam", goal.id);
    expect(timeline!.map((e) => e.source).sort()).toEqual(["ai", "manual"]);

    const audit = await db.select().from(s.auditEvents).where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, "goal_progress_recorded")));
    expect(audit.length).toBe(2);
  });

  it("requires a learner-scoped explicit goal id and ignores unlinked subject matches", async () => {
    registerProgressSync();
    const [readingGoal] = await db.select().from(s.iepGoals).where(and(eq(s.iepGoals.tenantId, T), eq(s.iepGoals.learnerId, "liam"), eq(s.iepGoals.domain, "Reading")));
    const event = { type: EVENTS.MASTERY_UPDATED, tenantId: T, subjectId: "liam", source: "brain", payload: { learnerId: "liam", subject: "reading", skill: "rf.3.3", before: 0.5, after: 0.88 } };
    await publish(db, event);
    await publish(db, { ...event, subjectId: "other", payload: { ...event.payload, learnerId: "other", goalId: readingGoal.id } });
    await publish(db, { ...event, payload: { ...event.payload, goalId: readingGoal.id } });
    const entries = await db.select().from(s.iepGoalProgress).where(and(eq(s.iepGoalProgress.tenantId, T), eq(s.iepGoalProgress.goalId, readingGoal.id), eq(s.iepGoalProgress.source, "ai")));
    expect(entries.length).toBe(1);
    expect(entries[0].value).toBe(88);
  });

  it("getGoalTimeline denies cross-tenant access", async () => {
    const [goal] = await db.select().from(s.iepGoals).where(eq(s.iepGoals.tenantId, T));
    const other: Actor = { id: "x", role: "teacher", tenantId: "tenant-other" };
    expect(await getGoalTimeline(db, other, "liam", goal.id)).toBeNull();
  });
});
