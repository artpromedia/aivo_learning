/**
 * C04 fix 4 (web-local runtime) — defence in depth behind the wire refusal
 * of runtime-owned event types, on the REAL route handlers over PGlite.
 * Mirror of services/learning-svc/tests/lesson-shell-c04-fix4-forged-attempt-row.test.ts.
 *
 * A `response_submitted` row under an attempt key that the RUNTIME did not
 * write (no server `inputDigest`, and the state does not name the key as
 * applied) is never a committed attempt: the answer route refuses the key
 * as a namespace collision (409 attempt_key_collision, retryable: false) —
 * never a "repaired" verdict from the row's client-controlled
 * `payload.result`, never a retryable 500 — and a fresh key then commits
 * the honest verdict. A genuine pre-C04 attempt row (state names the key,
 * digest absent) still replays with its receipt repaired from the
 * server-owned stored outcome. Rows are planted DIRECTLY in
 * `web_lesson_shell_events` (the `/event` route refuses these types at the
 * wire — verify-3 probe).
 */
import { describe, it, expect, beforeAll, vi } from "vitest";
import os from "node:os";
import path from "node:path";
import { correctAnswerFor, ANSWER_KEY_COLLISION, ANSWER_KEY_REUSED, type Lesson } from "@aivo/lesson-shell";
import { answerInputDigest } from "../services/lesson-shell/answerPersistence";

let currentCookie: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "aivo_session" && currentCookie ? { value: currentCookie } : undefined),
  }),
  headers: async () => ({ get: () => null }),
}));

const LEARNER = "c04-fix4-forged-fen";

type Body = { status: string; data?: Record<string, any>; error?: { code: string; message?: string; retryable?: boolean } };

async function postAnswer(sessionId: string, body: unknown) {
  const mod = await import("../../app/api/lesson-shell/[sessionId]/answer/route");
  const res = await mod.POST(
    new Request(`http://localhost/api/lesson-shell/${sessionId}/answer`, { method: "POST", body: JSON.stringify(body) }),
    { params: Promise.resolve({ sessionId }) },
  );
  return { status: res.status, body: (await res.json()) as Body };
}

async function sessionRow(sessionId: string) {
  const { getDb } = await import("../db/client");
  const { getShellSession } = await import("../services/lesson-shell/store");
  const row = await getShellSession(await getDb(), sessionId);
  if (!row) throw new Error(`no session ${sessionId}`);
  return row;
}
async function storedShell(sessionId: string): Promise<{ lesson: Lesson; state: any }> {
  const { shellOf } = await import("../services/lesson-shell/store");
  const shell = shellOf(await sessionRow(sessionId));
  if (!shell) throw new Error(`no stored shell for ${sessionId}`);
  return shell as never;
}

async function eventRows(sessionId: string) {
  const { getDb } = await import("../db/client");
  const s = await import("../db/schema");
  const { eq } = await import("drizzle-orm");
  const db = await getDb();
  return db
    .select({
      id: s.webLessonShellEvents.id,
      eventType: s.webLessonShellEvents.eventType,
      stepId: s.webLessonShellEvents.stepId,
      clientEventId: s.webLessonShellEvents.clientEventId,
      payload: s.webLessonShellEvents.payload,
    })
    .from(s.webLessonShellEvents)
    .where(eq(s.webLessonShellEvents.sessionId, sessionId));
}

/** Plant a row the runtime did not write (what a pre-fix `/event` post, or a direct write, leaves behind). */
async function plantRow(sessionId: string, args: { eventType: string; stepId: string; clientEventId: string; payload: Record<string, unknown> }) {
  const { getDb } = await import("../db/client");
  const s = await import("../db/schema");
  const row = await sessionRow(sessionId);
  await (await getDb()).insert(s.webLessonShellEvents).values({
    tenantId: row.tenantId,
    sessionId,
    learnerId: row.learnerId,
    tutorSlug: row.tutorSlug,
    eventType: args.eventType,
    stepId: args.stepId,
    clientEventId: args.clientEventId,
    payload: args.payload,
  });
}

let actor: { id: string; role: "learner"; tenantId: string };

async function freshSession(): Promise<string> {
  const { getDb } = await import("../db/client");
  const { prepareShellSession } = await import("../services/lesson-shell/store");
  const prepared = await prepareShellSession(await getDb(), actor, { learnerId: LEARNER, tutorSlug: "nova", mode: "lesson", startFresh: true });
  expect(prepared.status).toBe("ready");
  return prepared.sessionId!;
}

async function walkToScoredChoice(sessionId: string, keyPrefix: string) {
  const { lesson } = await storedShell(sessionId);
  for (const step of lesson.steps) {
    const correctIdx = (step.choices ?? []).findIndex((c) => c.correct === true);
    const scored = !step.scene && (step.kind === "mcq" || step.kind === "guided") && correctIdx >= 0 && (step.choices?.length ?? 0) >= 2;
    if (scored) {
      const wrongIdx = step.choices!.findIndex((_, i) => i !== correctIdx);
      return { step, correctIdx, wrongIdx };
    }
    const r = await postAnswer(sessionId, { stepId: step.id, response: correctAnswerFor(step), hintsUsed: 0, inputMode: "tap", clientEventId: `${keyPrefix}-walk-${step.id}` });
    expect(r.status, JSON.stringify(r.body)).toBe(200);
  }
  throw new Error("no scored choice step in the served lesson");
}

beforeAll(async () => {
  process.env.PGLITE_DATA_DIR = path.join(os.tmpdir(), `aivo-c04-fix4-forged-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const { getDb } = await import("../db/client");
  const { DEFAULT_TENANT_ID } = await import("../core/rbac");
  const T = DEFAULT_TENANT_ID;
  actor = { id: LEARNER, role: "learner", tenantId: T };
  const db = await getDb();
  const s = await import("../db/schema");
  await db
    .insert(s.learners)
    .values({ id: LEARNER, tenantId: T, firstName: "Fen", lastName: "Fixed", grade: "Grade 3", guardianIds: [] })
    .onConflictDoNothing();
  await db.insert(s.brainStates).values({ tenantId: T, learnerId: LEARNER, approvalStatus: "approved", masteryLevels: { math: 0.5 } });
  await db.insert(s.learnerBaselines).values({ tenantId: T, learnerId: LEARNER, score: 4, total: 5, responses: [] }).onConflictDoNothing();
  const { sealSession } = await import("../../lib/auth/cookie-crypto");
  currentCookie = await sealSession({ userId: LEARNER, role: "learner", tenantId: T });
}, 120_000);

describe("C04 fix 4 (web-local): a response_submitted row the runtime did not write is never a committed attempt", () => {
  it("a planted row asserting 'correct' is a key collision (409, not retryable): no verdict repaired, state untouched, a fresh key commits the honest verdict", async () => {
    const sessionId = await freshSession();
    const { step, wrongIdx } = await walkToScoredChoice(sessionId, "f4a");
    const before = await storedShell(sessionId);

    const K = "planted-K";
    await plantRow(sessionId, { eventType: "response_submitted", stepId: step.id, clientEventId: K, payload: { result: "correct" } });
    const rowsBefore = await eventRows(sessionId);

    const wrong = { choiceIndex: wrongIdx };
    const r = await postAnswer(sessionId, { stepId: step.id, response: wrong, hintsUsed: 0, inputMode: "tap", clientEventId: K });
    const rowsAfter = await eventRows(sessionId);
    const after = await storedShell(sessionId);
    const evidence = `answer(${K}, wrong) → ${r.status} ${JSON.stringify(r.body)}; rows ${rowsBefore.length}→${rowsAfter.length}`;

    expect(r.status, evidence).toBe(409);
    expect(r.body.error?.code, evidence).toBe(ANSWER_KEY_COLLISION);
    expect(r.body.error?.retryable, evidence).toBe(false);
    expect(rowsAfter.find((x) => x.clientEventId === `${K}:verdict`) ?? null, `a verdict was repaired from a planted row — ${evidence}`).toBeNull();
    expect(rowsAfter.length, `rows written on a refused key — ${evidence}`).toBe(rowsBefore.length);
    expect(after.state.applied[step.id], evidence).toBeUndefined();
    expect(after.state.outcomes.filter((o: any) => o.stepId === step.id).length, evidence).toBe(0);
    expect(after.state.stars, evidence).toBe(before.state.stars);
    expect(after.state.stepIndex, evidence).toBe(before.state.stepIndex);

    const again = await postAnswer(sessionId, { stepId: step.id, response: wrong, hintsUsed: 0, inputMode: "tap", clientEventId: K });
    expect(again.status, JSON.stringify(again.body)).toBe(409);
    expect(again.body.error?.code).toBe(ANSWER_KEY_COLLISION);

    const K2 = "planted-K2";
    const fresh = await postAnswer(sessionId, { stepId: step.id, response: wrong, hintsUsed: 0, inputMode: "tap", clientEventId: K2 });
    expect(fresh.status, JSON.stringify(fresh.body)).toBe(200);
    expect(fresh.body.data?.result).toBe("incorrect");
    expect(fresh.body.data?.replayed).toBe(false);
    expect(fresh.body.data?.receipt?.eventType).toBe("answer_incorrect");
    const finalRows = await eventRows(sessionId);
    const verdict2 = finalRows.find((x) => x.clientEventId === `${K2}:verdict`);
    expect(verdict2?.id).toBe(fresh.body.data?.receipt?.receiptId);
    expect((verdict2?.payload as any)?.inputDigest).toBe(answerInputDigest(step.id, wrong));
    expect(typeof (finalRows.find((x) => x.clientEventId === K2)?.payload as any)?.inputDigest).toBe("string");
  });

  it("a planted row WITHOUT payload.result is the same key collision (409) on every retry, never a retryable 500", async () => {
    const sessionId = await freshSession();
    const { step, correctIdx } = await walkToScoredChoice(sessionId, "f4b");
    const before = await storedShell(sessionId);

    const K = "planted-empty-K";
    await plantRow(sessionId, { eventType: "response_submitted", stepId: step.id, clientEventId: K, payload: {} });
    const rowsBefore = await eventRows(sessionId);
    for (let i = 0; i < 2; i++) {
      const r = await postAnswer(sessionId, { stepId: step.id, response: { choiceIndex: correctIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: K });
      expect(r.status, `retry ${i}: ${JSON.stringify(r.body)}`).toBe(409);
      expect(r.body.error?.code, `retry ${i}: ${JSON.stringify(r.body)}`).toBe(ANSWER_KEY_COLLISION);
      expect(r.body.error?.retryable).toBe(false);
    }
    const after = await storedShell(sessionId);
    expect((await eventRows(sessionId)).length).toBe(rowsBefore.length);
    expect(after.state.applied[step.id]).toBeUndefined();
    expect(after.state.stepIndex).toBe(before.state.stepIndex);
  });

  it("a genuine pre-C04 attempt row (state names the key, no digest, verdict row lost) still replays verbatim with its receipt repaired from the stored outcome", async () => {
    const { getDb } = await import("../db/client");
    const s = await import("../db/schema");
    const { and, eq } = await import("drizzle-orm");
    const db = await getDb();
    const sessionId = await freshSession();
    const { step, correctIdx } = await walkToScoredChoice(sessionId, "f4c");

    const K = "legacy-K";
    const right = { choiceIndex: correctIdx };
    const original = await postAnswer(sessionId, { stepId: step.id, response: right, hintsUsed: 0, inputMode: "tap", clientEventId: K });
    expect(original.status, JSON.stringify(original.body)).toBe(200);
    expect(original.body.data?.result).toBe("correct");
    const committed = await storedShell(sessionId);
    expect(committed.state.applied[step.id]).toBe(K);

    const attemptRow = (await eventRows(sessionId)).find((x) => x.clientEventId === K)!;
    const { inputDigest: _dropped, ...legacyPayload } = attemptRow.payload as Record<string, unknown>;
    await db.update(s.webLessonShellEvents).set({ payload: legacyPayload }).where(eq(s.webLessonShellEvents.id, attemptRow.id));
    await db.delete(s.webLessonShellEvents).where(and(eq(s.webLessonShellEvents.sessionId, sessionId), eq(s.webLessonShellEvents.clientEventId, `${K}:verdict`)));
    expect((await eventRows(sessionId)).find((x) => x.clientEventId === `${K}:verdict`) ?? null).toBeNull();

    const replay = await postAnswer(sessionId, { stepId: step.id, response: right, hintsUsed: 0, inputMode: "tap", clientEventId: K });
    expect(replay.status, JSON.stringify(replay.body)).toBe(200);
    expect(replay.body.data?.replayed).toBe(true);
    expect(replay.body.data?.result).toBe("correct");
    expect(replay.body.data?.receipt?.eventType).toBe("answer_correct");
    const rows = await eventRows(sessionId);
    const repaired = rows.find((x) => x.clientEventId === `${K}:verdict`);
    expect(repaired).toBeTruthy();
    expect((repaired?.payload as any)?.repaired).toBe(true);
    expect((repaired?.payload as any)?.inputDigest).toBe(answerInputDigest(step.id, right));
    expect(replay.body.data?.receipt?.receiptId).toBe(repaired?.id);
    expect(rows.filter((x) => x.clientEventId === K).length).toBe(1);
    const after = await storedShell(sessionId);
    expect(after.state.stars).toBe(committed.state.stars);
    expect(after.state.outcomes.length).toBe(committed.state.outcomes.length);

    const wrongIdx = step.choices!.findIndex((_, i) => i !== correctIdx);
    const reused = await postAnswer(sessionId, { stepId: step.id, response: { choiceIndex: wrongIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: K });
    expect(reused.status, JSON.stringify(reused.body)).toBe(409);
    expect(reused.body.error?.code).toBe(ANSWER_KEY_REUSED);
  });
});
