/**
 * Production data-path test for the homework.session.completed chain.
 *
 * Review found that summarizeCompletedSession could only ever emit empty mastery
 * because nothing in production CAPTURED per-problem outcomes. This proves the fix:
 * the real grading seam POST /api/homework-sessions/:id/answer records {skill,correct}
 * onto the session, and at /complete the published event carries REAL mastery — not
 * a fabricated or empty payload. Uses the in-memory publisher (buildApp default).
 */
import { afterEach, describe, expect, it } from "vitest";
import { buildApp } from "../../server.js";
import { initialStepState } from "../../services/homework-step-engine.js";
import {
  clearHomeworkSessionsForTest,
  createSessionForTest,
} from "../homework-sessions.js";
import { defaultHomeworkEventPublisher } from "../../lib/homework-events.js";

const learnerId = "11111111-1111-1111-1111-111111111111";
const parentId = "33333333-3333-3333-3333-333333333333";
const tenantId = "00000000-0000-0000-0000-000000000001";

/**
 * Db stub: requireLearnerAccess needs the single learners lookup; persistHomeworkSessionState
 * needs db.update(...).set().where().returning() to resolve to a row. Writes are no-ops.
 */
function makeDb() {
  const learnerRow = [{ id: learnerId, userId: "u", parentId, tenantId }];
  return {
    select() {
      return { from() { return { where() { return { limit: async () => learnerRow }; } }; } };
    },
    update() {
      return { set() { return { where() { return { returning: async () => [{ id: "row" }] }; } }; } };
    },
    insert() {
      return {
        values() {
          const done = { returning: async () => [{ id: "row" }] };
          // IX04: the completion's LMS outbox enqueue (onConflictDoNothing).
          return { ...done, onConflictDoNothing: () => done };
        },
      };
    },
    // IX04: completion runs in a transaction (session write + LMS outbox row).
    async transaction(fn: (tx: unknown) => Promise<unknown>) {
      return fn(this);
    },
  } as any;
}

afterEach(() => {
  clearHomeworkSessionsForTest();
  defaultHomeworkEventPublisher.clear();
});

describe("answer → complete emits real mastery", () => {
  it("captures per-problem outcomes and publishes them in homework.session.completed", async () => {
    const app = await buildApp({ skipAuth: true, db: makeDb() });
    app.addHook("onRequest", async (req) => {
      (req as any).enterpriseContext = {
        actorId: parentId,
        actorRole: "parent",
        tenant: { tenantId, role: "parent" },
        sourceService: "test",
      };
    });
    await app.ready();

    const sessionId = "session-answer-flow-1";
    createSessionForTest({
      id: sessionId,
      learnerId,
      tenantId,
      subject: "math",
      stepState: initialStepState(),
      events: [{ at: "2026-06-28T00:00:00.000Z", eventType: "start" }],
      problems: [],
    });

    // Record two answers on the math.addition skill: one correct, one wrong.
    for (const [problemId, correct] of [["p1", true], ["p2", false]] as const) {
      const res = await app.inject({
        method: "POST",
        url: `/api/homework-sessions/${sessionId}/answer`,
        payload: { problemId, skill: "math.addition", correct },
      });
      expect(res.statusCode).toBe(200);
    }

    const complete = await app.inject({
      method: "POST",
      url: `/api/homework-sessions/${sessionId}/complete`,
    });
    expect(complete.statusCode).toBe(200);

    const published = defaultHomeworkEventPublisher.last;
    expect(published).toBeDefined();
    expect(published!.sessionId).toBe(sessionId);
    expect(published!.problemsAttempted).toBe(2);
    expect(published!.problemsCorrect).toBe(1);
    // REAL mastery: 1 of 2 correct on math.addition → 0.5 (not empty, not fabricated).
    expect(published!.masteryUpdates["math.addition"]).toBeCloseTo(0.5, 5);
    expect(published!.completionQuality).toBeCloseTo(0.5, 5);
    expect(published!.xpEarned).toBeGreaterThan(0);

    await app.close();
  });
});
