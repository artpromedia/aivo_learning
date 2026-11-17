/**
 * C04 fix 2 (web-local runtime, real route handlers on PGlite).
 *
 *   1. F2 — an attempt key that already names an ENGAGEMENT event row (a
 *      hint_requested posted under it) is not a committed attempt: the
 *      answer route refuses it as a client defect (409
 *      attempt_key_collision, retryable:false), scores nothing, refuses the
 *      same key again, and a fresh key lands with a receipt. Before the fix
 *      the replay lookup found the hint row, found no verdict and answered
 *      500 answer_not_saved retryable:true forever.
 *   2. F1 — every writer of the shell payload now runs under
 *      `withLockedShell` (SELECT … FOR UPDATE in one transaction): the
 *      support-event, response-method, pause, resume and complete writers
 *      still work end-to-end through the real handlers and each one's
 *      effect lands on top of the committed attempt (applied key, outcome,
 *      credit intact). PGlite serializes on one connection, so the lost
 *      update itself cannot be reproduced here — the learning-svc suite
 *      (lesson-shell-c04-fix2-locked-writers, real Postgres) proves the
 *      concurrency contract; this suite proves the web-local mirror's
 *      writers behave identically on the locked path.
 */
import { describe, it, expect, beforeAll, vi } from "vitest";
import os from "node:os";
import path from "node:path";
import { correctAnswerFor, RESPONSE_METHODS, type Lesson } from "@aivo/lesson-shell";

let currentCookie: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "aivo_session" && currentCookie ? { value: currentCookie } : undefined),
  }),
  headers: async () => ({ get: () => null }),
}));

const LEARNER = "c04-fix2-writers-pip";

type Body = { status: string; data?: Record<string, any>; error?: { code: string; message?: string; retryable?: boolean } };

async function post(route: string, sessionId: string, body: unknown) {
  const mod = await import(`../../app/api/lesson-shell/[sessionId]/${route}/route`);
  const res: Response = await mod.POST(
    new Request(`http://localhost/api/lesson-shell/${sessionId}/${route}`, { method: "POST", body: JSON.stringify(body) }),
    { params: Promise.resolve({ sessionId }) },
  );
  return { status: res.status, body: (await res.json()) as Body };
}
const postAnswer = (sessionId: string, body: unknown) => post("answer", sessionId, body);
const postEvent = (sessionId: string, body: unknown) => post("event", sessionId, body);
const postPause = (sessionId: string) => post("pause", sessionId, {});
const postMethod = (sessionId: string, method: string) => post("response-method", sessionId, { method });
const postComplete = (sessionId: string) => post("complete", sessionId, {});

async function storedRow(sessionId: string): Promise<{ status: string; shell: { lesson: Lesson; state: any } }> {
  const { getDb } = await import("../db/client");
  const { getShellSession, shellOf } = await import("../services/lesson-shell/store");
  const row = await getShellSession(await getDb(), sessionId);
  const shell = row ? shellOf(row) : null;
  if (!row || !shell) throw new Error(`no stored shell for ${sessionId}`);
  return { status: row.status, shell: shell as never };
}

async function eventRows(sessionId: string) {
  const { getDb } = await import("../db/client");
  const s = await import("../db/schema");
  const { eq } = await import("drizzle-orm");
  const db = await getDb();
  return db
    .select({ id: s.webLessonShellEvents.id, eventType: s.webLessonShellEvents.eventType, stepId: s.webLessonShellEvents.stepId, clientEventId: s.webLessonShellEvents.clientEventId })
    .from(s.webLessonShellEvents)
    .where(eq(s.webLessonShellEvents.sessionId, sessionId));
}

let actor: { id: string; role: "learner"; tenantId: string };

async function freshSession(): Promise<string> {
  const { getDb } = await import("../db/client");
  const { prepareShellSession } = await import("../services/lesson-shell/store");
  const prepared = await prepareShellSession(await getDb(), actor, { learnerId: LEARNER, tutorSlug: "nova", mode: "lesson", startFresh: true });
  expect(prepared.status).toBe("ready");
  return prepared.sessionId!;
}

async function resumeSession(sessionId: string) {
  const { getDb } = await import("../db/client");
  const { prepareShellSession } = await import("../services/lesson-shell/store");
  return prepareShellSession(await getDb(), actor, { learnerId: LEARNER, tutorSlug: "nova", mode: "lesson", resumeSessionId: sessionId });
}

async function walkToScoredChoice(sessionId: string, keyPrefix: string) {
  const { shell } = await storedRow(sessionId);
  // From the CURRENT cursor: steps already answered are never revisited.
  for (const step of shell.lesson.steps.slice(shell.state.stepIndex)) {
    const correctIdx = (step.choices ?? []).findIndex((c) => c.correct === true);
    // A scored choice step WITH hint rungs (a hint_requested on it walks the
    // I'm-stuck ladder and bumps hintsUsed; a step without rungs only ticks).
    const scored =
      !step.scene && (step.kind === "mcq" || step.kind === "guided") && correctIdx >= 0 && (step.choices?.length ?? 0) >= 2 && (step.hints?.length ?? 0) > 0;
    if (scored) return { step, correctIdx };
    const r = await postAnswer(sessionId, { stepId: step.id, response: correctAnswerFor(step), hintsUsed: 0, inputMode: "tap", clientEventId: `${keyPrefix}-walk-${step.id}` });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
  }
  throw new Error("no scored choice step in the served lesson");
}

beforeAll(async () => {
  process.env.PGLITE_DATA_DIR = path.join(os.tmpdir(), `aivo-c04-fix2-writers-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const { getDb } = await import("../db/client");
  const { DEFAULT_TENANT_ID } = await import("../core/rbac");
  actor = { id: LEARNER, role: "learner", tenantId: DEFAULT_TENANT_ID };
  const db = await getDb();
  const s = await import("../db/schema");
  await db
    .insert(s.learners)
    .values({ id: LEARNER, tenantId: DEFAULT_TENANT_ID, firstName: "Pip", lastName: "Writers", grade: "Grade 3", guardianIds: [] })
    .onConflictDoNothing();
  await db.insert(s.brainStates).values({ tenantId: DEFAULT_TENANT_ID, learnerId: LEARNER, approvalStatus: "approved", masteryLevels: { math: 0.5 } });
  await db.insert(s.learnerBaselines).values({ tenantId: DEFAULT_TENANT_ID, learnerId: LEARNER, score: 4, total: 5, responses: [] }).onConflictDoNothing();
  const { sealSession } = await import("../../lib/auth/cookie-crypto");
  currentCookie = await sealSession({ userId: LEARNER, role: "learner", tenantId: DEFAULT_TENANT_ID });
}, 120_000);

describe("C04 fix 2 web-local: replay lookup is namespace-aware (F2)", () => {
  it("an attempt key naming an engagement event row is 409 attempt_key_collision (never a retryable 500); nothing scored; a fresh key lands", async () => {
    const sessionId = await freshSession();
    const { step, correctIdx } = await walkToScoredChoice(sessionId, "ek");
    const before = await storedRow(sessionId);

    const hint = await postEvent(sessionId, { eventType: "hint_requested", stepId: step.id, clientEventId: "eng-key" });
    expect(hint.status, JSON.stringify(hint.body)).toBe(200);
    expect((await eventRows(sessionId)).some((r) => r.clientEventId === "eng-key" && r.eventType === "hint_requested")).toBe(true);

    const collided = await postAnswer(sessionId, { stepId: step.id, response: { choiceIndex: correctIdx }, hintsUsed: 1, inputMode: "tap", clientEventId: "eng-key" });
    expect(collided.status, `got ${collided.status} ${JSON.stringify(collided.body)}`).toBe(409);
    expect(collided.body.error?.code).toBe("attempt_key_collision");
    expect(collided.body.error?.retryable).toBe(false);
    const mid = await storedRow(sessionId);
    expect(mid.shell.state.outcomes.filter((o: any) => o.stepId === step.id)).toHaveLength(0);
    expect(mid.shell.state.stars).toBe(before.shell.state.stars);
    expect(mid.shell.state.applied[step.id]).toBeUndefined();
    // Deterministic: the same key is refused the same way; the hint row is untouched.
    const again = await postAnswer(sessionId, { stepId: step.id, response: { choiceIndex: correctIdx }, hintsUsed: 1, inputMode: "tap", clientEventId: "eng-key" });
    expect(again.status).toBe(409);
    expect(again.body.error?.code).toBe("attempt_key_collision");
    const rows = await eventRows(sessionId);
    expect(rows.filter((r) => r.clientEventId === "eng-key")).toHaveLength(1);
    expect(rows.find((r) => r.clientEventId === "eng-key")?.eventType).toBe("hint_requested");
    expect(rows.some((r) => r.clientEventId === "eng-key:verdict")).toBe(false);

    const fresh = await postAnswer(sessionId, { stepId: step.id, response: { choiceIndex: correctIdx }, hintsUsed: 1, inputMode: "tap", clientEventId: "eng-key2" });
    expect(fresh.status, JSON.stringify(fresh.body)).toBe(200);
    expect(fresh.body.data?.replayed).toBe(false);
    expect(fresh.body.data?.receipt?.receiptId).toBeTruthy();
    expect((await storedRow(sessionId)).shell.state.applied[step.id]).toBe("eng-key2");
  });
});

describe("C04 fix 2 web-local: every shell writer runs under the row lock (F1 mirror)", () => {
  it("support event, response method, pause, resume and complete each land on top of the committed attempt through the locked path", async () => {
    const sessionId = await freshSession();
    const { step, correctIdx } = await walkToScoredChoice(sessionId, "lw");
    const a = await postAnswer(sessionId, { stepId: step.id, response: { choiceIndex: correctIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: "lw-c" });
    expect(a.status, JSON.stringify(a.body)).toBe(200);
    expect(a.body.data?.result).toBe("correct");
    // Move on to the next step that has hint rungs; the writers below land
    // on top of everything committed so far.
    const { step: nextStep, correctIdx: nextCorrectIdx } = await walkToScoredChoice(sessionId, "lw2");
    const committed = await storedRow(sessionId);
    const stepIndex = committed.shell.state.stepIndex;
    const stars = committed.shell.state.stars;
    expect(committed.shell.lesson.steps[stepIndex].id).toBe(nextStep.id);

    const intact = (st: any, label: string) => {
      expect(st.applied[step.id], label).toBe("lw-c");
      expect(st.outcomes.filter((o: any) => o.stepId === step.id), label).toHaveLength(1);
      expect(st.stars, label).toBe(stars);
      expect(st.stepIndex, label).toBe(stepIndex);
    };

    // hint on the current step (locked read-modify-write)
    const hint = await postEvent(sessionId, { eventType: "hint_requested", stepId: nextStep.id, clientEventId: "lw-hint" });
    expect(hint.status, JSON.stringify(hint.body)).toBe(200);
    expect(hint.body.data?.shellState?.hintsUsed).toBe(1);
    let st = (await storedRow(sessionId)).shell.state;
    intact(st, "after hint");
    expect(st.hintsUsed).toBe(1);

    // response method
    const method = RESPONSE_METHODS.find((m) => m !== st.responseMethod)!;
    const m = await postMethod(sessionId, method);
    expect(m.status, JSON.stringify(m.body)).toBe(200);
    st = (await storedRow(sessionId)).shell.state;
    intact(st, "after method");
    expect(st.responseMethod).toBe(method);
    expect(st.hintsUsed).toBe(1);

    // pause
    const p = await postPause(sessionId);
    expect(p.status, JSON.stringify(p.body)).toBe(200);
    st = (await storedRow(sessionId)).shell.state;
    intact(st, "after pause");
    expect(st.paused).toBe(true);
    expect(st.responseMethod).toBe(method);

    // resume (store.prepareShellSession under the lock)
    const resumed = await resumeSession(sessionId);
    expect(resumed.status).toBe("ready");
    expect(resumed.sessionId).toBe(sessionId);
    expect(resumed.stepIndex).toBe(stepIndex);
    st = (await storedRow(sessionId)).shell.state;
    intact(st, "after resume");
    expect(st.paused).toBe(false);
    expect(st.pausedAt).toBeNull();
    expect(st.hintsUsed).toBe(1);
    expect(st.responseMethod).toBe(method);

    // the learner continues; a same-key retry of the earlier attempt replays
    const onward = await postAnswer(sessionId, { stepId: nextStep.id, response: { choiceIndex: nextCorrectIdx }, hintsUsed: 1, inputMode: "tap", clientEventId: "lw-next" });
    expect(onward.status, JSON.stringify(onward.body)).toBe(200);
    const replay = await postAnswer(sessionId, { stepId: step.id, response: { choiceIndex: correctIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: "lw-c" });
    expect(replay.status).toBe(200);
    expect(replay.body.data?.replayed).toBe(true);
    expect(replay.body.data?.receipt?.receiptId).toBe(a.body.data?.receipt?.receiptId);

    // complete (claimed under the lock), idempotent on repeat
    const c = await postComplete(sessionId);
    expect(c.status, JSON.stringify(c.body)).toBe(200);
    expect(c.body.data?.status).toBe("COMPLETED");
    expect(c.body.data?.settlement).toBe("settlement-pending");
    expect(c.body.data).not.toHaveProperty("learnerRecognition");
    const done = await storedRow(sessionId);
    expect(done.status).toBe("completed");
    expect(done.shell.state.completedAt).toBeTruthy();
    expect(done.shell.state.applied[step.id]).toBe("lw-c");
    expect(done.shell.state.applied[nextStep.id]).toBe("lw-next");
    expect(done.shell.state.hintsUsed).toBe(1);
    const c2 = await postComplete(sessionId);
    expect(c2.status).toBe(200);
    expect(c2.body.data?.status).toBe("COMPLETED");
    expect(c2.body.data?.settlement).toBe("settlement-pending");
    expect(c2.body.data).not.toHaveProperty("learnerRecognition");
    // The summary is rebuilt per call (its clock fields carry the call's
    // `now`, as before this fix); the learning evidence it carries and the
    // stored state are what must not move on a repeat.
    expect(c2.body.data?.summary?.masteryTo).toBe(c.body.data?.summary?.masteryTo);
    expect(c2.body.data?.summary?.masteryFrom).toBe(c.body.data?.summary?.masteryFrom);
    expect(c2.body.data?.summary?.stars).toBe(c.body.data?.summary?.stars);
    expect((await storedRow(sessionId)).shell.state).toEqual(done.shell.state);
    const attempts = (await eventRows(sessionId)).filter((r) => r.stepId === step.id && r.eventType === "response_submitted" && !r.clientEventId?.endsWith(":verdict"));
    expect(attempts).toHaveLength(1);
  });
});
