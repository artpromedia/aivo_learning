/**
 * C04 verify-2 probe (web-local runtime) — the attempt-key namespace must be
 * enforced by EVERY mounted writer of a client key into the shared
 * `(session, client_event_id)` space of `web_lesson_shell_events`.
 *
 * Fix 1 (this round) closed the response-method route and made the replay's
 * `<K>:adjust` lookup type-checked, claiming "the only way such a row can
 * exist now is a direct write to the table (every mounted writer of client
 * keys refuses `:`)". The explainer/events route is a FOURTH mounted writer:
 * it stores the client's `clientEventId` (schema: any 1..120-char string) in
 * the same table through `logShellEvent`. If it accepts `K:adjust`, a lost-
 * response retry of attempt K becomes a 409 attempt_key_collision instead of
 * a verbatim replay — and the shipped hook then rebinds and records a SECOND
 * independent attempt for the same lived attempt (on a non-advancing
 * `incorrect` verdict), or leaves the learner stuck on 409 until reload (on
 * an advancing verdict).
 *
 * Contract asserted: a reserved key is refused (400) BEFORE anything is
 * written, and the replay of K stays verbatim with ONE attempt row.
 */
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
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

const LEARNER = "c04-v2-explainer-ns-ada";
const FLAG = "AIVO_FEATURE_LESSON_EXPLAINERS";

type Body = { status: string; data?: Record<string, any>; error?: { code: string; message?: string; retryable?: boolean } };

async function post(route: "answer" | "explainer/events", sessionId: string, body: unknown) {
  const mod =
    route === "answer"
      ? await import("../../app/api/lesson-shell/[sessionId]/answer/route")
      : await import("../../app/api/lesson-shell/[sessionId]/explainer/events/route");
  const res = await mod.POST(
    new Request(`http://localhost/api/lesson-shell/${sessionId}/${route}`, { method: "POST", body: JSON.stringify(body) }),
    { params: Promise.resolve({ sessionId }) },
  );
  return { status: res.status, body: (await res.json()) as Body };
}
const postAnswer = (sessionId: string, body: unknown) => post("answer", sessionId, body);
const postExplainerEvent = (sessionId: string, body: unknown) => post("explainer/events", sessionId, body);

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

async function freshSessionWithExplainer(): Promise<{ sessionId: string; explainerId: string }> {
  const { getDb } = await import("../db/client");
  const { prepareShellSession } = await import("../services/lesson-shell/store");
  const prepared = await prepareShellSession(await getDb(), actor, { learnerId: LEARNER, tutorSlug: "nova", mode: "lesson", startFresh: true });
  expect(prepared.status).toBe("ready");
  expect(prepared.explainer?.explainerId, "explainer attached (flag on)").toBeTruthy();
  return { sessionId: prepared.sessionId!, explainerId: prepared.explainer!.explainerId };
}

const isChoiceStep = (step: Step) => !step.scene && Array.isArray(step.choices) && step.choices.length >= 2 && step.choices.some((c) => c.correct === true);

async function walkTo(sessionId: string, keyPrefix: string) {
  const { lesson } = await storedShell(sessionId);
  for (const step of lesson.steps) {
    if (isChoiceStep(step)) {
      const correctIdx = step.choices!.findIndex((c) => c.correct === true);
      const wrongIdx = step.choices!.findIndex((_, i) => i !== correctIdx);
      return { step, correctIdx, wrongIdx };
    }
    const r = await postAnswer(sessionId, { stepId: step.id, response: correctAnswerFor(step), hintsUsed: 0, inputMode: "tap", clientEventId: `${keyPrefix}-walk-${step.id}` });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
  }
  throw new Error("no scored choice step in the served lesson");
}

const attemptRowsFor = (rows: Awaited<ReturnType<typeof eventRows>>, stepId: string) =>
  rows.filter((r) => r.stepId === stepId && r.eventType === "response_submitted" && !r.clientEventId?.includes(":")).map((r) => r.clientEventId).sort();

beforeAll(async () => {
  process.env[FLAG] = "true";
  process.env.PGLITE_DATA_DIR = path.join(os.tmpdir(), `aivo-c04-v2-explainer-ns-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const { getDb } = await import("../db/client");
  const { DEFAULT_TENANT_ID } = await import("../core/rbac");
  actor = { id: LEARNER, role: "learner", tenantId: DEFAULT_TENANT_ID };
  const db = await getDb();
  const s = await import("../db/schema");
  await db
    .insert(s.learners)
    .values({ id: LEARNER, tenantId: DEFAULT_TENANT_ID, firstName: "Ada", lastName: "Namespace", grade: "Grade 3", guardianIds: [] })
    .onConflictDoNothing();
  await db.insert(s.brainStates).values({ tenantId: DEFAULT_TENANT_ID, learnerId: LEARNER, approvalStatus: "approved", masteryLevels: { math: 0.5 } });
  await db.insert(s.learnerBaselines).values({ tenantId: DEFAULT_TENANT_ID, learnerId: LEARNER, score: 4, total: 5, responses: [] }).onConflictDoNothing();
  const { sealSession } = await import("../../lib/auth/cookie-crypto");
  currentCookie = await sealSession({ userId: LEARNER, role: "learner", tenantId: DEFAULT_TENANT_ID });
}, 120_000);

afterAll(() => {
  delete process.env[FLAG];
});

describe("C04 verify-2 probe (web-local): the explainer/events route is inside the attempt-key namespace rule", () => {
  it("a client key under an attempt's `:adjust` slot is refused (400) before anything is written; the lost-response retry of that attempt replays verbatim with ONE attempt row", async () => {
    const { sessionId, explainerId } = await freshSessionWithExplainer();
    const { step, wrongIdx } = await walkTo(sessionId, "xp");
    const key = "xp-K";

    // Attempt K: a miss (non-advancing verdict — the cursor stays on the step).
    const original = await postAnswer(sessionId, { stepId: step.id, response: { choiceIndex: wrongIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: key });
    expect(original.status, JSON.stringify(original.body)).toBe(200);
    expect(original.body.data?.result).toBe("incorrect");
    expect(original.body.data?.receipt?.receiptId).toBeTruthy();
    const rowsBefore = await eventRows(sessionId);
    expect(attemptRowsFor(rowsBefore, step.id)).toEqual([key]);

    // The explainer/events route takes a client key into the SAME
    // (session, client_event_id) space. A reserved key must be refused at
    // the wire, exactly like the answer / event / response-method routes.
    const planted = await postExplainerEvent(sessionId, {
      eventType: "explainer_skipped",
      explainerId,
      payload: { fromState: "offer", positionBucket: 0, surface: "web" },
      clientEventId: `${key}:adjust`,
    });
    const rowsAfterPlant = await eventRows(sessionId);
    const slot = rowsAfterPlant.filter((r) => r.clientEventId === `${key}:adjust`).map((r) => r.eventType);

    // The lost-response retry of K: the shipped hook resends the SAME key.
    const replay = await postAnswer(sessionId, { stepId: step.id, response: { choiceIndex: wrongIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: key });

    // What the shipped hook does on a 409 attempt_key_collision: it drops
    // the pending key and the renderer's "retry send" mints a fresh one for
    // the SAME work — recorded here only to measure the consequence.
    let consequence = "";
    if (replay.status === 409) {
      const rebound = await postAnswer(sessionId, { stepId: step.id, response: { choiceIndex: wrongIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: `${key}2` });
      const attemptRows = attemptRowsFor(await eventRows(sessionId), step.id);
      consequence = ` → hook rebinds → ${rebound.status} ${JSON.stringify(rebound.body.data?.result ?? rebound.body.error?.code)} → attempt rows for ${step.id}: ${JSON.stringify(attemptRows)} (attempts=${(await storedShell(sessionId)).state.attempts})`;
    }

    const evidence =
      `explainer/events with clientEventId "${key}:adjust" answered ${planted.status} ${JSON.stringify(planted.body.error?.code ?? planted.body.data?.playback?.state)}; ` +
      `slot now holds ${JSON.stringify(slot)}; replay of ${key} answered ${replay.status} ${JSON.stringify(replay.body.data?.result ?? replay.body.error?.code)}${consequence}`;

    expect(planted.status, evidence).toBe(400);
    expect(slot, evidence).toEqual([]);
    expect(rowsAfterPlant.length, evidence).toBe(rowsBefore.length);
    expect(replay.status, evidence).toBe(200);
    expect(replay.body.data?.replayed, evidence).toBe(true);
    expect(replay.body.data?.result, evidence).toBe("incorrect");
    expect(replay.body.data?.receipt, evidence).toEqual(original.body.data?.receipt);
    expect(attemptRowsFor(await eventRows(sessionId), step.id), evidence).toEqual([key]);
  });

  it("a client key under a FUTURE attempt's `:verdict` slot is refused (400): the attempt then lands with a real receipt, never a 409 for a key the client minted honestly", async () => {
    const { sessionId, explainerId } = await freshSessionWithExplainer();
    const { step, correctIdx } = await walkTo(sessionId, "xv");
    const key = "xv-K";

    const planted = await postExplainerEvent(sessionId, {
      eventType: "explainer_skipped",
      explainerId,
      payload: { fromState: "offer", positionBucket: 0, surface: "web" },
      clientEventId: `${key}:verdict`,
    });
    const slot = (await eventRows(sessionId)).filter((r) => r.clientEventId === `${key}:verdict`).map((r) => r.eventType);
    const answer = await postAnswer(sessionId, { stepId: step.id, response: { choiceIndex: correctIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: key });
    const evidence = `explainer/events with clientEventId "${key}:verdict" answered ${planted.status} ${JSON.stringify(planted.body.error?.code ?? "ok")}; slot holds ${JSON.stringify(slot)}; attempt ${key} answered ${answer.status} ${JSON.stringify(answer.body.data?.result ?? answer.body.error?.code)}`;

    expect(planted.status, evidence).toBe(400);
    expect(slot, evidence).toEqual([]);
    expect(answer.status, evidence).toBe(200);
    expect(answer.body.data?.result, evidence).toBe("correct");
    expect(answer.body.data?.receipt?.eventType, evidence).toBe("answer_correct");
  });
});
