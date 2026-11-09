/**
 * homework.session.completed → cross-service mastery write-back chain
 * (services/homework/homeworkEvents.ts).
 *
 * Proves the production guarantees for this PRD chain end-to-end on in-memory PGlite:
 *   1. publishing HOMEWORK_SESSION_COMPLETED persists the event to event_log (the durable spine).
 *   2. The durable consumer ("homework-mastery-writeback") produces its REAL side-effects exactly once:
 *        • the learner's mastery is written back onto the real store (brain_states.masteryLevels),
 *        • one MASTERY_UPDATED event is published per skill (before/after from the real prior value),
 *        • the existing progressSync consumer blends each onto the matching IEP goal (homework → IEP loop),
 *        • XP is awarded via an XP_EARNED event, and a FERPA audit entry is written.
 *   3. A redelivery of the SAME event id does NOT double-apply (no double mastery, publishes, XP, or audit).
 *
 * Self-contained: registers this chain's consumer + the real progressSync consumer (no bootstrap import —
 * other consumers may not be wired). Follows assessment-baseline-chain.test.ts (createTestDb,
 * _resetSubscribers, dispatchLocal).
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import * as s from "../db/schema";
import { EVENTS, type AivoEvent, type HomeworkSessionCompletedPayload } from "../events/types";
import { publish, dispatchLocal, _resetSubscribers } from "../events/bus";
import {
  registerHomeworkMasteryConsumer,
  _resetHomeworkConsumerForTests,
} from "../services/homework/homeworkEvents";
import { registerProgressSync } from "../services/iep/progressSync";

const T = "tenant-homework-chain";
const LEARNER = "learner-homework-1";
const PROFILE = "iep-homework-1";
const GOAL = "goal-homework-math";

const PAYLOAD: HomeworkSessionCompletedPayload = {
  sessionId: "hw-session-xyz",
  learnerId: LEARNER,
  subject: "math",
  problemsAttempted: 10,
  problemsCorrect: 8,
  masteryUpdates: { "multiplication-facts": 0.62, "place-value": 0.55 },
  completionQuality: 0.9,
  xpEarned: 120,
  durationSeconds: 540,
};

let db: Db;

/** Seed a learner brain state (the real mastery store) + an IEP goal whose domain matches the subject. */
async function seedLearner(priorMastery: Record<string, number>): Promise<void> {
  await db.insert(s.brainStates).values({
    tenantId: T,
    learnerId: LEARNER,
    masteryLevels: priorMastery,
  });
  await db.insert(s.iepGoals).values({
    id: GOAL,
    tenantId: T,
    profileId: PROFILE,
    learnerId: LEARNER,
    domain: "Math",
    text: "Math goal for homework write-back",
    pct: 40,
  });
}

async function publishHomeworkCompleted(): Promise<AivoEvent<HomeworkSessionCompletedPayload>> {
  const event = await publish(db, {
    type: EVENTS.HOMEWORK_SESSION_COMPLETED,
    tenantId: T,
    subjectId: LEARNER,
    source: "homework",
    payload: PAYLOAD as unknown as Record<string, unknown>,
  });
  return event as unknown as AivoEvent<HomeworkSessionCompletedPayload>;
}

async function masteryUpdatedEvents() {
  return db
    .select()
    .from(s.eventLog)
    .where(and(eq(s.eventLog.tenantId, T), eq(s.eventLog.type, EVENTS.MASTERY_UPDATED)));
}

async function xpEvents() {
  return db
    .select()
    .from(s.eventLog)
    .where(and(eq(s.eventLog.tenantId, T), eq(s.eventLog.type, EVENTS.XP_EARNED)));
}

async function writebackAudits() {
  return db
    .select()
    .from(s.auditEvents)
    .where(
      and(
        eq(s.auditEvents.tenantId, T),
        eq(s.auditEvents.subjectId, LEARNER),
        eq(s.auditEvents.action, "homework_mastery_writeback"),
      ),
    );
}

async function goalProgressRows() {
  return db
    .select()
    .from(s.iepGoalProgress)
    .where(and(eq(s.iepGoalProgress.tenantId, T), eq(s.iepGoalProgress.goalId, GOAL)));
}

async function brainState() {
  const [row] = await db
    .select()
    .from(s.brainStates)
    .where(and(eq(s.brainStates.tenantId, T), eq(s.brainStates.learnerId, LEARNER)));
  return row;
}

beforeEach(async () => {
  db = await createTestDb();
  _resetSubscribers();
  _resetHomeworkConsumerForTests();
});
afterEach(() => {
  _resetSubscribers();
  _resetHomeworkConsumerForTests();
});

describe("homework.session.completed mastery write-back chain", () => {
  it("publishing persists the event to event_log", async () => {
    await seedLearner({ "multiplication-facts": 0.5 });
    registerHomeworkMasteryConsumer();

    const event = await publishHomeworkCompleted();

    const logged = await db
      .select()
      .from(s.eventLog)
      .where(and(eq(s.eventLog.tenantId, T), eq(s.eventLog.type, EVENTS.HOMEWORK_SESSION_COMPLETED)));
    expect(logged).toHaveLength(1);
    expect(logged[0].id).toBe(event.id);
    expect(logged[0].subjectId).toBe(LEARNER);
    const payload = logged[0].payload as HomeworkSessionCompletedPayload;
    expect(payload.sessionId).toBe("hw-session-xyz");
    expect(payload.subject).toBe("math");
  });

  it("the durable consumer writes back mastery + publishes MASTERY_UPDATED per skill + awards XP exactly once", async () => {
    // Prior reading for one skill so before/after comes from the REAL store, not a guess.
    await seedLearner({ "multiplication-facts": 0.5 });
    registerHomeworkMasteryConsumer();
    registerProgressSync();

    await publishHomeworkCompleted();

    // (a) The real mastery store was updated to the new absolute values.
    const state = await brainState();
    const levels = state.masteryLevels as Record<string, number>;
    expect(levels["multiplication-facts"]).toBeCloseTo(0.62, 5);
    expect(levels["place-value"]).toBeCloseTo(0.55, 5);

    // (b) One MASTERY_UPDATED published per skill, carrying the real before/after.
    const masteryEvents = await masteryUpdatedEvents();
    expect(masteryEvents).toHaveLength(2);
    const bySkill = new Map(
      masteryEvents.map((e) => {
        const p = e.payload as { skill: string; before: number; after: number; subject: string };
        return [p.skill, p];
      }),
    );
    expect(bySkill.get("multiplication-facts")).toMatchObject({ before: 0.5, after: 0.62, subject: "math" });
    expect(bySkill.get("place-value")).toMatchObject({ before: 0, after: 0.55, subject: "math" });

    // (c) progressSync consumed the MASTERY_UPDATED and wrote it back onto the matching IEP goal.
    const progress = await goalProgressRows();
    expect(progress.length).toBe(2);
    expect(progress.every((r) => r.source === "ai")).toBe(true);

    // (d) XP awarded exactly once with the payload's amount.
    const xp = await xpEvents();
    expect(xp).toHaveLength(1);
    expect((xp[0].payload as { amount: number }).amount).toBe(120);

    // (e) FERPA audit written exactly once.
    const audits = await writebackAudits();
    expect(audits).toHaveLength(1);
    expect(audits[0].outcome).toBe("OK");
    expect((audits[0].details as { skills?: string[] }).skills).toEqual([
      "multiplication-facts",
      "place-value",
    ]);

    // (f) The durable offset was committed for this consumer + event.
    const offsets = await db
      .select()
      .from(s.eventConsumerOffsets)
      .where(
        and(
          eq(s.eventConsumerOffsets.consumerId, "homework-mastery-writeback"),
          eq(s.eventConsumerOffsets.eventType, EVENTS.HOMEWORK_SESSION_COMPLETED),
        ),
      );
    expect(offsets).toHaveLength(1);
  });

  it("redelivery of the same event id does NOT double-apply (idempotent)", async () => {
    await seedLearner({ "multiplication-facts": 0.5 });
    registerHomeworkMasteryConsumer();

    // First delivery happens inside publish (fan-out). Capture the built event to redeliver it.
    const event = await publishHomeworkCompleted();

    // Redeliver the SAME event id twice more.
    await dispatchLocal(db, event as unknown as AivoEvent);
    await dispatchLocal(db, event as unknown as AivoEvent);

    // Still exactly 2 MASTERY_UPDATED (one per skill), 1 XP, 1 audit despite three deliveries.
    expect(await masteryUpdatedEvents()).toHaveLength(2);
    expect(await xpEvents()).toHaveLength(1);
    expect(await writebackAudits()).toHaveLength(1);

    // Mastery is the absolute set value, not compounded by replay.
    const levels = (await brainState()).masteryLevels as Record<string, number>;
    expect(levels["multiplication-facts"]).toBeCloseTo(0.62, 5);

    // A single committed offset.
    const offsets = await db
      .select()
      .from(s.eventConsumerOffsets)
      .where(eq(s.eventConsumerOffsets.consumerId, "homework-mastery-writeback"));
    expect(offsets).toHaveLength(1);
  });

  it("publishes the mastery deltas even when the learner has no brain state yet (loop still runs)", async () => {
    // No brain state seeded — the homework engine can complete a session before a Brain Clone exists.
    registerHomeworkMasteryConsumer();

    await publishHomeworkCompleted();

    // before defaults to 0 (no prior store), after is the session value; both skills published so the
    // MASTERY_UPDATED → IEP write-back loop still fires for any downstream consumer.
    const masteryEvents = await masteryUpdatedEvents();
    expect(masteryEvents).toHaveLength(2);
    expect(masteryEvents.every((e) => (e.payload as { before: number }).before === 0)).toBe(true);
    expect(
      masteryEvents.map((e) => (e.payload as { skill: string }).skill).sort(),
    ).toEqual(["multiplication-facts", "place-value"]);

    // XP awarded and the action is auditable even without a brain state.
    expect(await xpEvents()).toHaveLength(1);
    expect(await writebackAudits()).toHaveLength(1);
  });
});
