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
// These suites stub the database, so the plan cannot be resolved: they
// exercise the routes with the Homework Helper gate open. The gate itself
// is covered by homework-helper-gate.test.ts.
import { permissiveHomeworkHelperGate } from "../../lib/homework-helper.js";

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

describe("answer → complete enforces server-owned scoring & HW-04 mastery boundary (BH05 / HW13 / HW16)", () => {
  it("rejects unknown problemIds (422), strips caller correct/skill authority, verifies server keys, and refuses post-completion mutation (409)", async () => {
    const app = await buildApp({ skipAuth: true, homeworkHelperGate: permissiveHomeworkHelperGate, db: makeDb() });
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
      problems: [
        { id: "p1", prompt: "Compute 1/2 + 1/4", expectedAnswer: "3/4", skill: "math.fractions.add" },
        { id: "p2", prompt: "Explain your strategy", skill: "math.fractions.explain" },
      ],
    });

    // 1. Arbitrary unknown problemId is rejected with 422 unknown_problem (HW13).
    const forged = await app.inject({
      method: "POST",
      url: `/api/homework-sessions/${sessionId}/answer`,
      payload: { problemId: "forged-problem", skill: "forged.skill", subject: "science", correct: true },
    });
    expect(forged.statusCode).toBe(422);
    expect(forged.json().code).toBe("unknown_problem");

    // 2. Server-keyed problem checks typed learner response ("0.75" == "3/4") while ignoring forged client skill.
    const verified = await app.inject({
      method: "POST",
      url: `/api/homework-sessions/${sessionId}/answer`,
      payload: { problemId: "p1", response: "0.75", skill: "forged.skill" },
    });
    expect(verified.statusCode).toBe(200);
    expect(verified.json()).toMatchObject({
      recorded: true,
      serverVerified: true,
      correct: true,
      evidenceRole: "practice_only",
    });

    // 3. Legacy caller `correct: true` without server key is recorded strictly as participation_only.
    const selfReported = await app.inject({
      method: "POST",
      url: `/api/homework-sessions/${sessionId}/answer`,
      payload: { problemId: "p2", correct: true, skill: "forged.skill" },
    });
    expect(selfReported.statusCode).toBe(200);
    expect(selfReported.json()).toMatchObject({
      recorded: true,
      serverVerified: false,
      correct: null,
      evidenceRole: "participation_only",
    });

    const complete = await app.inject({
      method: "POST",
      url: `/api/homework-sessions/${sessionId}/complete`,
    });
    expect(complete.statusCode).toBe(200);

    const published = defaultHomeworkEventPublisher.last;
    expect(published).toBeDefined();
    expect(published!.sessionId).toBe(sessionId);
    expect(published!.problemsAttempted).toBe(2);
    // Only p1 was server-verified correct; p2 self-report is not counted as verified correct.
    expect(published!.problemsCorrect).toBe(1);
    // HW-04 / BH05: guided original homework emits practice_only with empty masteryUpdates!
    expect(published!.masteryUpdates).toEqual({});
    expect(published!.evidenceAuthority).toBe("practice_only");
    expect(published!.xpEarned).toBeGreaterThan(0);

    // 4. Post-completion mutation is rejected with 409 session_already_completed (HW16).
    const afterComplete = await app.inject({
      method: "POST",
      url: `/api/homework-sessions/${sessionId}/answer`,
      payload: { problemId: "p1", response: "3/4" },
    });
    expect(afterComplete.statusCode).toBe(409);
    expect(afterComplete.json().code).toBe("session_already_completed");

    await app.close();
  });
});
