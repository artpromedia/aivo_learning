/**
 * C04 — durable answer receipts and recoverable retries (web-local runtime).
 *
 * The REAL store (`prepareShellSession`) and the REAL answer route handler
 * against PGlite — the same contract the learning-svc suite proves
 * (services/learning-svc/tests/lesson-shell-answer-receipts.test.ts):
 *
 *   1. original + replayed responses carry the same canonical receipt; the
 *      receipt resolves to the `web_lesson_shell_events` verdict row; one
 *      attempt row, one outcome, credit once; a reused key with a different
 *      response is a 409 idempotency_key_reused that records nothing;
 *   2. fault injection between the state write and the event writes: 500
 *      answer_not_saved, nothing persisted, the same-key retry commits once
 *      (correct / incorrect / support);
 *   3. lost response → the retry replays the original verdict verbatim,
 *      including after a pause → resume restart.
 */
import { describe, it, expect, beforeAll, afterEach } from "vitest";
import os from "node:os";
import path from "node:path";
import { vi } from "vitest";
import { correctAnswerFor, type AnswerReceipt, type Lesson, type Step } from "@aivo/lesson-shell";

let currentCookie: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "aivo_session" && currentCookie ? { value: currentCookie } : undefined),
  }),
  headers: async () => ({ get: () => null }),
}));

const LEARNER = "c04-receipt-pip";

type Body = { status: string; data?: Record<string, any>; error?: { code: string; message?: string; attemptKey?: string; retryable?: boolean } };

async function json(res: Response): Promise<Body> {
  return res.json() as Promise<Body>;
}

async function postAnswer(sessionId: string, body: unknown) {
  const { POST } = await import("../../app/api/lesson-shell/[sessionId]/answer/route");
  const res = await POST(
    new Request(`http://localhost/api/lesson-shell/${sessionId}/answer`, { method: "POST", body: JSON.stringify(body) }),
    { params: Promise.resolve({ sessionId }) },
  );
  return { status: res.status, body: await json(res) };
}

async function postPause(sessionId: string) {
  const { POST } = await import("../../app/api/lesson-shell/[sessionId]/pause/route");
  return POST(new Request(`http://localhost/api/lesson-shell/${sessionId}/pause`, { method: "POST", body: "{}" }), {
    params: Promise.resolve({ sessionId }),
  });
}

async function storedShell(sessionId: string): Promise<{ lesson: Lesson; state: any }> {
  const { getDb } = await import("../db/client");
  const { getShellSession, shellOf } = await import("../services/lesson-shell/store");
  const row = await getShellSession(await getDb(), sessionId);
  const shell = row ? shellOf(row) : null;
  if (!shell) throw new Error(`no stored shell for ${sessionId}`);
  return shell as never;
}

async function eventRows(sessionId: string, stepId?: string) {
  const { getDb } = await import("../db/client");
  const s = await import("../db/schema");
  const { and, eq } = await import("drizzle-orm");
  const db = await getDb();
  return db
    .select({ id: s.webLessonShellEvents.id, eventType: s.webLessonShellEvents.eventType, clientEventId: s.webLessonShellEvents.clientEventId })
    .from(s.webLessonShellEvents)
    .where(stepId ? and(eq(s.webLessonShellEvents.sessionId, sessionId), eq(s.webLessonShellEvents.stepId, stepId)) : eq(s.webLessonShellEvents.sessionId, sessionId));
}

/** The tutor agent's receipt resolution, on the web-local event table. */
async function resolveReceipt(receipt: AnswerReceipt) {
  const { getDb } = await import("../db/client");
  const s = await import("../db/schema");
  const { and, eq, inArray } = await import("drizzle-orm");
  const db = await getDb();
  const [row] = await db
    .select({ id: s.webLessonShellEvents.id, eventType: s.webLessonShellEvents.eventType })
    .from(s.webLessonShellEvents)
    .where(
      and(
        eq(s.webLessonShellEvents.sessionId, receipt.lessonSessionId),
        eq(s.webLessonShellEvents.stepId, receipt.stepId),
        eq(s.webLessonShellEvents.clientEventId, receipt.clientEventId),
        eq(s.webLessonShellEvents.learnerId, LEARNER),
        inArray(s.webLessonShellEvents.eventType, ["answer_correct", "answer_incorrect", "scaffold_applied", "response_submitted"]),
      ),
    )
    .limit(1);
  return row ?? null;
}

let T: string;
let actor: { id: string; role: "learner"; tenantId: string };

async function freshSession(): Promise<string> {
  const { getDb } = await import("../db/client");
  const { prepareShellSession } = await import("../services/lesson-shell/store");
  const db = await getDb();
  const prepared = await prepareShellSession(db, actor, { learnerId: LEARNER, tutorSlug: "nova", mode: "lesson", startFresh: true });
  expect(prepared.status).toBe("ready");
  return prepared.sessionId!;
}

async function walkToScoredChoice(sessionId: string, keyPrefix: string) {
  const { lesson } = await storedShell(sessionId);
  for (const [index, step] of lesson.steps.entries()) {
    const correctIdx = (step.choices ?? []).findIndex((c) => c.correct === true);
    const scored = !step.scene && (step.kind === "mcq" || step.kind === "guided") && correctIdx >= 0 && (step.choices?.length ?? 0) >= 2;
    if (scored) {
      const wrongIdx = step.choices!.findIndex((_, i) => i !== correctIdx);
      return { step, index, correctIdx, wrongIdx };
    }
    const r = await postAnswer(sessionId, { stepId: step.id, response: correctAnswerFor(step), hintsUsed: 0, inputMode: "tap", clientEventId: `${keyPrefix}-walk-${step.id}` });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
    expect(r.body.data!.receipt?.receiptId).toBeTruthy();
  }
  throw new Error("no scored choice step in the served lesson");
}

function expectReceipt(receipt: unknown, sessionId: string, stepId: string, attemptKey: string): AnswerReceipt {
  const r = receipt as AnswerReceipt;
  expect(r).toBeTruthy();
  expect(r).toMatchObject({ kind: "lesson_shell_step", lessonSessionId: sessionId, stepId, attemptKey, clientEventId: `${attemptKey}:verdict` });
  expect(typeof r.receiptId).toBe("string");
  expect(r.receiptId.length).toBeGreaterThan(0);
  expect(Number.isNaN(Date.parse(r.recordedAt))).toBe(false);
  return r;
}

beforeAll(async () => {
  process.env.PGLITE_DATA_DIR = path.join(os.tmpdir(), `aivo-c04-receipts-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const { getDb } = await import("../db/client");
  const { DEFAULT_TENANT_ID } = await import("../core/rbac");
  T = DEFAULT_TENANT_ID;
  actor = { id: LEARNER, role: "learner", tenantId: T };
  const db = await getDb();
  const s = await import("../db/schema");
  await db
    .insert(s.learners)
    .values({ id: LEARNER, tenantId: T, firstName: "Pip", lastName: "Receipt", grade: "Grade 3", guardianIds: [] })
    .onConflictDoNothing();
  await db.insert(s.brainStates).values({ tenantId: T, learnerId: LEARNER, approvalStatus: "approved", masteryLevels: { math: 0.5 } });
  await db.insert(s.learnerBaselines).values({ tenantId: T, learnerId: LEARNER, score: 4, total: 5, responses: [] }).onConflictDoNothing();
  const { sealSession } = await import("../../lib/auth/cookie-crypto");
  currentCookie = await sealSession({ userId: LEARNER, role: "learner", tenantId: T });
}, 120_000);

afterEach(async () => {
  const { clearAnswerPersistenceFaults } = await import("../services/lesson-shell/answerPersistence");
  clearAnswerPersistenceFaults();
});

describe("C04 web-local: canonical receipts on original and replayed answers", () => {
  it("returns the receipt, resolves it, replays under the same receipt, records one attempt, refuses a reused key", async () => {
    const sessionId = await freshSession();
    const { step, correctIdx } = await walkToScoredChoice(sessionId, "r1");
    const key = "r1-correct";

    const first = await postAnswer(sessionId, { stepId: step.id, response: { choiceIndex: correctIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: key });
    expect(first.status, JSON.stringify(first.body)).toBe(200);
    const v1 = first.body.data!;
    expect(v1.result).toBe("correct");
    expect(v1.replayed).toBe(false);
    const receipt = expectReceipt(v1.receipt, sessionId, step.id, key);
    expect(receipt.eventType).toBe("answer_correct");
    const resolved = await resolveReceipt(receipt);
    expect(resolved?.id).toBe(receipt.receiptId);

    const replay = await postAnswer(sessionId, { stepId: step.id, response: { choiceIndex: correctIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: key });
    expect(replay.status).toBe(200);
    const v2 = replay.body.data!;
    expect(v2.replayed).toBe(true);
    expect(v2.result).toBe("correct");
    expect(v2.feedback).toBe(v1.feedback);
    expect(v2.masteryDelta).toBe(v1.masteryDelta);
    expect(v2.stars).toBe(v1.stars);
    expect(v2.masteryEst).toBe(v1.masteryEst);
    expect(v2.receipt).toEqual(v1.receipt);

    const rows = await eventRows(sessionId, step.id);
    expect(rows.filter((r) => r.eventType === "response_submitted" && r.clientEventId === key)).toHaveLength(1);
    expect(rows.filter((r) => r.clientEventId === `${key}:verdict`)).toHaveLength(1);
    const shell = await storedShell(sessionId);
    expect(shell.state.outcomes.filter((o: any) => o.stepId === step.id)).toHaveLength(1);
    expect(shell.state.applied[step.id]).toBe(key);

    const otherIdx = step.choices!.findIndex((_, i) => i !== correctIdx);
    const reused = await postAnswer(sessionId, { stepId: step.id, response: { choiceIndex: otherIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: key });
    expect(reused.status).toBe(409);
    expect(reused.body.error?.code).toBe("idempotency_key_reused");
    expect((await eventRows(sessionId, step.id)).length).toBe(rows.length);
    expect((await storedShell(sessionId)).state.stars).toBe(v1.stars);
  });

  for (const scenario of [
    { fault: "after_state_write" as const, expect: "correct" as const },
    { fault: "after_attempt_event" as const, expect: "incorrect" as const },
    { fault: "after_verdict_event" as const, expect: "support" as const },
  ]) {
    it(`fault at ${scenario.fault} on a ${scenario.expect} step: nothing persists, the same-key retry commits once`, async () => {
      const { injectAnswerPersistenceFault } = await import("../services/lesson-shell/answerPersistence");
      const sessionId = await freshSession();
      const { step, correctIdx, wrongIdx } = await walkToScoredChoice(sessionId, `f-${scenario.fault}`);
      let hintsUsed = 0;
      if (scenario.expect === "support") {
        const w1 = await postAnswer(sessionId, { stepId: step.id, response: { choiceIndex: wrongIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: "f-w1" });
        expect(w1.body.data!.result).toBe("incorrect");
        hintsUsed = 1;
      }
      const before = await storedShell(sessionId);
      const rowsBefore = await eventRows(sessionId);
      const response = { choiceIndex: scenario.expect === "correct" ? correctIdx : wrongIdx };
      const key = `f-${scenario.fault}-attempt`;

      injectAnswerPersistenceFault(scenario.fault);
      const failed = await postAnswer(sessionId, { stepId: step.id, response, hintsUsed, inputMode: "tap", clientEventId: key });
      expect(failed.status, JSON.stringify(failed.body)).toBe(500);
      expect(failed.body.status).toBe("error");
      expect(failed.body.error?.code).toBe("answer_not_saved");
      expect(failed.body.error?.retryable).toBe(true);
      expect(failed.body.error?.attemptKey).toBe(key);
      expect(failed.body.data).toBeUndefined();

      const after = await storedShell(sessionId);
      expect(after.state).toEqual(before.state);
      const rowsAfter = await eventRows(sessionId);
      expect(rowsAfter.length).toBe(rowsBefore.length);

      const retry = await postAnswer(sessionId, { stepId: step.id, response, hintsUsed, inputMode: "tap", clientEventId: key });
      expect(retry.status, JSON.stringify(retry.body)).toBe(200);
      const v = retry.body.data!;
      expect(v.result).toBe(scenario.expect);
      expect(v.replayed).toBe(false);
      const receipt = expectReceipt(v.receipt, sessionId, step.id, key);
      expect((await resolveReceipt(receipt))?.id).toBe(receipt.receiptId);
      if (scenario.expect === "support") {
        expect(v.reveal).toBeTruthy();
        expect(receipt.eventType).toBe("scaffold_applied");
      }
      if (scenario.expect === "incorrect") {
        expect(v.revealHint).toBeTruthy();
        expect(v.advance).toBe(false);
        expect(receipt.eventType).toBe("answer_incorrect");
      }
      const rows = await eventRows(sessionId, step.id);
      expect(rows.filter((r) => r.eventType === "response_submitted" && r.clientEventId === key)).toHaveLength(1);
      expect(rows.filter((r) => r.clientEventId === `${key}:verdict`)).toHaveLength(1);
      const shell = await storedShell(sessionId);
      if (scenario.expect === "incorrect") {
        expect(shell.state.attempts).toBe(1);
      } else {
        expect(shell.state.outcomes.filter((o: any) => o.stepId === step.id)).toHaveLength(1);
        expect(shell.state.stars).toBe(before.state.stars + v.starsDelta);
      }

      const replay = await postAnswer(sessionId, { stepId: step.id, response, hintsUsed, inputMode: "tap", clientEventId: key });
      expect(replay.body.data!.replayed).toBe(true);
      expect(replay.body.data!.receipt).toEqual(v.receipt);
      expect((await storedShell(sessionId)).state.stars).toBe(shell.state.stars);
    });
  }

  it("lost response: the retry replays the original verdict verbatim (incorrect, support across pause/resume, correct)", async () => {
    const sessionId = await freshSession();
    const { step, wrongIdx } = await walkToScoredChoice(sessionId, "lost");

    const w1 = (await postAnswer(sessionId, { stepId: step.id, response: { choiceIndex: wrongIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: "lost-w1" })).body.data!;
    expect(w1.result).toBe("incorrect");
    const w1Retry = (await postAnswer(sessionId, { stepId: step.id, response: { choiceIndex: wrongIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: "lost-w1" })).body.data!;
    expect(w1Retry.replayed).toBe(true);
    expect(w1Retry.result).toBe("incorrect");
    expect(w1Retry.advance).toBe(false);
    expect(w1Retry.revealHint).toBe(w1.revealHint);
    expect(w1Retry.receipt).toEqual(w1.receipt);
    expect((await storedShell(sessionId)).state.attempts).toBe(1);

    const w2 = (await postAnswer(sessionId, { stepId: step.id, response: { choiceIndex: wrongIdx }, hintsUsed: 1, inputMode: "tap", clientEventId: "lost-w2" })).body.data!;
    expect(w2.result).toBe("support");
    expect(w2.reveal).toBeTruthy();
    // Restart: pause, resume through the real store, then retry the lost attempt.
    expect((await postPause(sessionId)).status).toBe(200);
    const { getDb } = await import("../db/client");
    const { prepareShellSession } = await import("../services/lesson-shell/store");
    const resumed = await prepareShellSession(await getDb(), actor, { learnerId: LEARNER, tutorSlug: "nova", mode: "lesson", resumeSessionId: sessionId });
    expect(resumed.status).toBe("ready");
    expect(resumed.sessionId).toBe(sessionId);
    expect(resumed.stepIndex).toBe((await storedShell(sessionId)).state.stepIndex);
    const w2Retry = (await postAnswer(sessionId, { stepId: step.id, response: { choiceIndex: wrongIdx }, hintsUsed: 1, inputMode: "tap", clientEventId: "lost-w2" })).body.data!;
    expect(w2Retry.replayed).toBe(true);
    expect(w2Retry.result).toBe("support");
    expect(w2Retry.reveal).toEqual(w2.reveal);
    expect(w2Retry.revealAnotherWay).toBe(w2.revealAnotherWay);
    expect(w2Retry.masteryDelta).toBe(w2.masteryDelta);
    expect(w2Retry.receipt).toEqual(w2.receipt);
    expect((await resolveReceipt(w2Retry.receipt))?.id).toBe(w2.receipt.receiptId);
    const shell = await storedShell(sessionId);
    expect(shell.state.outcomes.filter((o: any) => o.stepId === step.id)).toHaveLength(1);
    const rows = await eventRows(sessionId, step.id);
    expect(rows.filter((r) => r.eventType === "response_submitted" && !r.clientEventId?.endsWith(":verdict"))).toHaveLength(2);

    const next = shell.lesson.steps[shell.state.stepIndex] as Step;
    const c = (await postAnswer(sessionId, { stepId: next.id, response: correctAnswerFor(next), hintsUsed: 0, inputMode: "tap", clientEventId: "lost-c" })).body.data!;
    const cRetry = (await postAnswer(sessionId, { stepId: next.id, response: correctAnswerFor(next), hintsUsed: 0, inputMode: "tap", clientEventId: "lost-c" })).body.data!;
    expect(cRetry.replayed).toBe(true);
    expect(cRetry.result).toBe(c.result);
    expect(cRetry.receipt).toEqual(c.receipt);
    expect(cRetry.stars).toBe(c.stars);
  });
});

describe("C04 fix 1 web-local: attempt-key namespace", () => {
  it("refuses a reserved key at the wire (400, answer + event) and answers a pre-empted receipt slot with 409 attempt_key_collision, never a retryable 500", async () => {
    const sessionId = await freshSession();
    const { step, correctIdx, wrongIdx } = await walkToScoredChoice(sessionId, "ns");
    const before = await storedShell(sessionId);
    const { POST: postEvent } = await import("../../app/api/lesson-shell/[sessionId]/event/route");

    for (const key of ["Z:verdict", "X:scaffold", "k:stage", "k:adjust", "plain:colon", "with space"]) {
      const r = await postAnswer(sessionId, { stepId: step.id, response: { choiceIndex: wrongIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: key });
      expect(r.status, `${key}: ${JSON.stringify(r.body)}`).toBe(400);
      expect(r.body.error?.code).toBe("invalid_answer");
      const ev = await postEvent(
        new Request(`http://localhost/api/lesson-shell/${sessionId}/event`, {
          method: "POST",
          body: JSON.stringify({ eventType: "hint_requested", stepId: step.id, clientEventId: key }),
        }),
        { params: Promise.resolve({ sessionId }) },
      );
      expect(ev.status, `event ${key}`).toBe(400);
    }
    expect((await storedShell(sessionId)).state).toEqual(before.state);
    expect(await eventRows(sessionId, step.id)).toHaveLength(0);

    // Defence in depth: the `<key>:verdict` slot already holds a DIFFERENT
    // event (a row that predates the namespace rule) → 409, nothing written,
    // no retry promise; a fresh key then lands and its receipt resolves.
    const { getDb } = await import("../db/client");
    const s = await import("../db/schema");
    await (await getDb())
      .insert(s.webLessonShellEvents)
      .values({ tenantId: T, sessionId, learnerId: LEARNER, tutorSlug: "nova", eventType: "hint_requested", stepId: step.id, payload: {}, clientEventId: "D:verdict" });
    const collided = await postAnswer(sessionId, { stepId: step.id, response: { choiceIndex: correctIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: "D" });
    expect(collided.status, JSON.stringify(collided.body)).toBe(409);
    expect(collided.body.error).toMatchObject({ code: "attempt_key_collision", retryable: false, attemptKey: "D" });
    expect((await storedShell(sessionId)).state).toEqual(before.state);
    const rows = await eventRows(sessionId, step.id);
    expect(rows.some((r) => r.clientEventId === "D")).toBe(false);
    expect(rows.find((r) => r.clientEventId === "D:verdict")?.eventType).toBe("hint_requested");
    expect((await postAnswer(sessionId, { stepId: step.id, response: { choiceIndex: correctIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: "D" })).status).toBe(409);

    const fresh = await postAnswer(sessionId, { stepId: step.id, response: { choiceIndex: correctIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: "D2" });
    expect(fresh.status, JSON.stringify(fresh.body)).toBe(200);
    expect(fresh.body.data!.result).toBe("correct");
    expect(fresh.body.data!.replayed).toBe(false);
    const receipt = expectReceipt(fresh.body.data!.receipt, sessionId, step.id, "D2");
    expect(receipt.eventType).toBe("answer_correct");
    expect((await resolveReceipt(receipt))?.id).toBe(receipt.receiptId);
    const shell = await storedShell(sessionId);
    expect(shell.state.outcomes.filter((o: any) => o.stepId === step.id)).toHaveLength(1);
    expect(shell.state.stars).toBe(before.state.stars + fresh.body.data!.starsDelta);
  });
});
