/**
 * C04 fix 3 (web-local runtime) — a replay is the ORIGINAL verdict, and only
 * rows the answer commit wrote may feed it. Mirror of
 * services/learning-svc/tests/lesson-shell-c04-fix3-adjust-slot.test.ts
 * against the REAL route handlers + PGlite.
 *
 *   1. The response-method route enforces the attempt-key namespace (400
 *      `invalid_event` before anything is written); a well-formed key lands
 *      once; the replay of an attempt stays verbatim.
 *   2. A foreign row planted DIRECTLY in `<K>:adjust` → the replay of K is
 *      409 attempt_key_collision, nothing changes, the session is not wedged.
 *   3. A real continuation (check step wrong twice → support + reteach)
 *      replays verbatim under the same receipt.
 */
import { describe, it, expect, beforeAll, vi } from "vitest";
import os from "node:os";
import path from "node:path";
import { correctAnswerFor, type Lesson, type Step } from "@aivo/lesson-shell";

let currentCookie: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "aivo_session" && currentCookie ? { value: currentCookie } : undefined),
  }),
  headers: async () => ({ get: () => null }),
}));

const LEARNER = "c04-fix3-adjust-slot-ada";

type Body = { status: string; data?: Record<string, any>; error?: { code: string; message?: string; retryable?: boolean } };

async function post(route: "answer" | "response-method", sessionId: string, body: unknown) {
  const mod =
    route === "answer"
      ? await import("../../app/api/lesson-shell/[sessionId]/answer/route")
      : await import("../../app/api/lesson-shell/[sessionId]/response-method/route");
  const res = await mod.POST(
    new Request(`http://localhost/api/lesson-shell/${sessionId}/${route}`, { method: "POST", body: JSON.stringify(body) }),
    { params: Promise.resolve({ sessionId }) },
  );
  return { status: res.status, body: (await res.json()) as Body };
}
const postAnswer = (sessionId: string, body: unknown) => post("answer", sessionId, body);
const postMethod = (sessionId: string, body: unknown) => post("response-method", sessionId, body);

async function storedShell(sessionId: string): Promise<{ lesson: Lesson; state: any }> {
  const { getDb } = await import("../db/client");
  const { getShellSession, shellOf } = await import("../services/lesson-shell/store");
  const row = await getShellSession(await getDb(), sessionId);
  const shell = row ? shellOf(row) : null;
  if (!shell) throw new Error(`no stored shell for ${sessionId}`);
  return shell as never;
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
let tenantId: string;

async function freshSession(): Promise<string> {
  const { getDb } = await import("../db/client");
  const { prepareShellSession } = await import("../services/lesson-shell/store");
  const prepared = await prepareShellSession(await getDb(), actor, { learnerId: LEARNER, tutorSlug: "nova", mode: "lesson", startFresh: true });
  expect(prepared.status).toBe("ready");
  return prepared.sessionId!;
}

const isChoiceStep = (step: Step) => !step.scene && Array.isArray(step.choices) && step.choices.length >= 2 && step.choices.some((c) => c.correct === true);

async function walkTo(sessionId: string, keyPrefix: string, preferCheck: boolean) {
  const { lesson } = await storedShell(sessionId);
  const hasCheck = lesson.steps.some((s) => isChoiceStep(s) && s.isCheck);
  for (const step of lesson.steps) {
    const wanted = isChoiceStep(step) && (!preferCheck || !hasCheck || step.isCheck);
    if (wanted) {
      const correctIdx = step.choices!.findIndex((c) => c.correct === true);
      const wrongIdx = step.choices!.findIndex((_, i) => i !== correctIdx);
      return { step, correctIdx, wrongIdx, isCheck: Boolean(step.isCheck) };
    }
    const r = await postAnswer(sessionId, { stepId: step.id, response: correctAnswerFor(step), hintsUsed: 0, inputMode: "tap", clientEventId: `${keyPrefix}-walk-${step.id}` });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
  }
  throw new Error("no scored choice step in the served lesson");
}

const attemptState = (st: any) => ({ applied: st.applied, outcomes: st.outcomes, stars: st.stars, attempts: st.attempts, stepIndex: st.stepIndex, hintLevel: st.hintLevel });

beforeAll(async () => {
  process.env.PGLITE_DATA_DIR = path.join(os.tmpdir(), `aivo-c04-fix3-adjust-slot-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const { getDb } = await import("../db/client");
  const { DEFAULT_TENANT_ID } = await import("../core/rbac");
  tenantId = DEFAULT_TENANT_ID;
  actor = { id: LEARNER, role: "learner", tenantId: DEFAULT_TENANT_ID };
  const db = await getDb();
  const s = await import("../db/schema");
  await db
    .insert(s.learners)
    .values({ id: LEARNER, tenantId: DEFAULT_TENANT_ID, firstName: "Ada", lastName: "Adjust", grade: "Grade 3", guardianIds: [] })
    .onConflictDoNothing();
  await db.insert(s.brainStates).values({ tenantId: DEFAULT_TENANT_ID, learnerId: LEARNER, approvalStatus: "approved", masteryLevels: { math: 0.5 } });
  await db.insert(s.learnerBaselines).values({ tenantId: DEFAULT_TENANT_ID, learnerId: LEARNER, score: 4, total: 5, responses: [] }).onConflictDoNothing();
  const { sealSession } = await import("../../lib/auth/cookie-crypto");
  currentCookie = await sealSession({ userId: LEARNER, role: "learner", tenantId: DEFAULT_TENANT_ID });
}, 120_000);

describe("C04 fix 3 (web-local): a replay draws only on the attempt's own rows", () => {
  it("response-method route: a client key outside the attempt-key namespace is 400 before anything is written; a well-formed key lands once; the replay stays verbatim", async () => {
    const sessionId = await freshSession();
    const { step, correctIdx } = await walkTo(sessionId, "ns", false);
    const key = "ns-K";

    const original = await postAnswer(sessionId, { stepId: step.id, response: { choiceIndex: correctIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: key });
    expect(original.status, JSON.stringify(original.body)).toBe(200);
    expect(original.body.data?.result).toBe("correct");
    expect(original.body.data?.replacementSteps).toBeNull();

    const methodBefore = (await storedShell(sessionId)).state.responseMethod ?? null;
    const rowsBefore = (await eventRows(sessionId)).length;
    for (const bad of [`${key}:adjust`, `${key}:verdict`, `${key}:scaffold`, `${key}:stage`, "a b", "", " ", "x".repeat(129)]) {
      const r = await postMethod(sessionId, { method: "voice", clientEventId: bad });
      expect(r.status, `key ${JSON.stringify(bad)}: ${JSON.stringify(r.body)}`).toBe(400);
      expect(r.body.error?.code).toBe("invalid_event");
    }
    expect((await eventRows(sessionId)).length).toBe(rowsBefore);
    expect((await storedShell(sessionId)).state.responseMethod ?? null).toBe(methodBefore);

    const okKey = "ns-method-1";
    const first = await postMethod(sessionId, { method: "voice", clientEventId: okKey });
    expect(first.status, JSON.stringify(first.body)).toBe(200);
    const again = await postMethod(sessionId, { method: "voice", clientEventId: okKey });
    expect(again.status).toBe(200);
    const methodRows = (await eventRows(sessionId)).filter((r) => r.clientEventId === okKey);
    expect(methodRows.length).toBe(1);
    expect(methodRows[0].eventType).toBe("response_method_changed");
    expect((await storedShell(sessionId)).state.responseMethod).toBe("voice");

    const replay = await postAnswer(sessionId, { stepId: step.id, response: { choiceIndex: correctIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: key });
    expect(replay.status, JSON.stringify(replay.body)).toBe(200);
    expect(replay.body.data?.replayed).toBe(true);
    expect(replay.body.data?.result).toBe("correct");
    expect(replay.body.data?.receipt).toEqual(original.body.data?.receipt);
    expect(replay.body.data?.replacementSteps).toBeNull();
    expect((await storedShell(sessionId)).state.outcomes.filter((o: any) => o.stepId === step.id).length).toBe(1);
  });

  it("defence in depth: a foreign row planted directly in `<K>:adjust` makes the replay of K a 409 attempt_key_collision, nothing changes, and the session is not wedged", async () => {
    const sessionId = await freshSession();
    const { step, correctIdx } = await walkTo(sessionId, "pl", false);
    const key = "pl-K";

    const original = await postAnswer(sessionId, { stepId: step.id, response: { choiceIndex: correctIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: key });
    expect(original.status, JSON.stringify(original.body)).toBe(200);
    expect(original.body.data?.result).toBe("correct");
    const before = attemptState((await storedShell(sessionId)).state);

    const { getDb } = await import("../db/client");
    const s = await import("../db/schema");
    await (await getDb()).insert(s.webLessonShellEvents).values({
      tenantId,
      sessionId,
      learnerId: LEARNER,
      tutorSlug: "nova",
      eventType: "response_method_changed",
      stepId: null,
      clientEventId: `${key}:adjust`,
      payload: { planted: true },
    });
    const rowsBefore = await eventRows(sessionId);

    for (const attempt of [1, 2]) {
      const replay = await postAnswer(sessionId, { stepId: step.id, response: { choiceIndex: correctIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: key });
      expect(replay.status, `delivery ${attempt}: ${JSON.stringify(replay.body)}`).toBe(409);
      expect(replay.body.error?.code).toBe("attempt_key_collision");
      expect(replay.body.error?.retryable).toBe(false);
      expect(replay.body.data).toBeUndefined();
    }
    expect(attemptState((await storedShell(sessionId)).state)).toEqual(before);
    expect(await eventRows(sessionId)).toEqual(rowsBefore);

    const { lesson, state } = await storedShell(sessionId);
    const nextStep = lesson.steps[state.stepIndex];
    expect(nextStep && nextStep.id !== step.id).toBe(true);
    const next = await postAnswer(sessionId, { stepId: nextStep.id, response: correctAnswerFor(nextStep), hintsUsed: 0, inputMode: "tap", clientEventId: "pl-next" });
    expect(next.status, JSON.stringify(next.body)).toBe(200);
    expect(next.body.data?.replayed).toBe(false);
  });

  it("positive: an attempt that planned a continuation (check step wrong twice → support) replays it verbatim under the same receipt; the :adjust row is the runtime's own", async () => {
    const sessionId = await freshSession();
    const { step, wrongIdx, isCheck } = await walkTo(sessionId, "ct", true);

    const wrong1 = await postAnswer(sessionId, { stepId: step.id, response: { choiceIndex: wrongIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: "ct-K1" });
    expect(wrong1.status, JSON.stringify(wrong1.body)).toBe(200);
    expect(wrong1.body.data?.result).toBe("incorrect");

    const wrong2 = await postAnswer(sessionId, { stepId: step.id, response: { choiceIndex: wrongIdx }, hintsUsed: 1, inputMode: "tap", clientEventId: "ct-K2" });
    expect(wrong2.status, JSON.stringify(wrong2.body)).toBe(200);
    expect(wrong2.body.data?.result).toBe("support");
    expect(wrong2.body.data?.reveal).toBeTruthy();
    const adjustRows = (await eventRows(sessionId)).filter((r) => r.clientEventId === "ct-K2:adjust");
    console.log(`# continuation planned: ${Array.isArray(wrong2.body.data?.replacementSteps) ? `${wrong2.body.data.replacementSteps.length} steps` : "none"} (isCheck=${isCheck}, step=${step.id})`);
    if (wrong2.body.data?.replacementSteps) {
      expect(wrong2.body.data.replacementSteps.length).toBeGreaterThan(0);
      expect(adjustRows.length).toBe(1);
      expect(adjustRows[0].eventType).toBe("difficulty_adjusted");
    } else {
      expect(adjustRows.length, `no continuation → no :adjust row (isCheck=${isCheck})`).toBe(0);
    }
    // An `incorrect` retry keeps the learner on the step; only the resolving
    // verdict records the outcome — the two misses are two attempt rows.
    const outcomesBefore = (await storedShell(sessionId)).state.outcomes.filter((o: any) => o.stepId === step.id);
    const attemptsBefore = (await storedShell(sessionId)).state.attempts;
    expect(
      (await eventRows(sessionId)).filter((r) => r.stepId === step.id && r.eventType === "response_submitted" && !r.clientEventId?.includes(":")).map((r) => r.clientEventId).sort(),
    ).toEqual(["ct-K1", "ct-K2"]);

    const replay2 = await postAnswer(sessionId, { stepId: step.id, response: { choiceIndex: wrongIdx }, hintsUsed: 1, inputMode: "tap", clientEventId: "ct-K2" });
    expect(replay2.status, JSON.stringify(replay2.body)).toBe(200);
    expect(replay2.body.data?.replayed).toBe(true);
    expect(replay2.body.data?.result).toBe("support");
    expect(replay2.body.data?.receipt).toEqual(wrong2.body.data?.receipt);
    expect(replay2.body.data?.replacementSteps).toEqual(wrong2.body.data?.replacementSteps);
    expect(replay2.body.data?.reveal).toEqual(wrong2.body.data?.reveal);
    expect(replay2.body.data?.feedback).toBe(wrong2.body.data?.feedback);

    const replay1 = await postAnswer(sessionId, { stepId: step.id, response: { choiceIndex: wrongIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: "ct-K1" });
    expect(replay1.status, JSON.stringify(replay1.body)).toBe(200);
    expect(replay1.body.data?.replayed).toBe(true);
    expect(replay1.body.data?.result).toBe("incorrect");
    expect(replay1.body.data?.receipt).toEqual(wrong1.body.data?.receipt);
    expect(replay1.body.data?.replacementSteps).toBeNull();

    const after = await storedShell(sessionId);
    expect(after.state.outcomes.filter((o: any) => o.stepId === step.id)).toEqual(outcomesBefore);
    expect(after.state.attempts).toEqual(attemptsBefore);
    const attemptRows = (await eventRows(sessionId)).filter((r) => r.stepId === step.id && r.eventType === "response_submitted" && !r.clientEventId?.includes(":"));
    expect(attemptRows.map((r) => r.clientEventId).sort()).toEqual(["ct-K1", "ct-K2"]);
  });
});
