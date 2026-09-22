/**
 * C04 verifier probe (round 3, web-local runtime) — a replay is the ORIGINAL
 * verdict, and only rows the answer commit wrote may feed it. Mirror of
 * services/learning-svc/tests/lesson-shell-c04-probe-replay-siblings.test.ts
 * against the REAL route handlers + PGlite.
 *
 * The response-method route logs a CLIENT-SUPPLIED clientEventId without
 * the attempt-key namespace rule (`:` reserved) the answer and event routes
 * enforce. A key `K:adjust` posted there occupies the slot the runtime
 * reserves for attempt K's `difficulty_adjusted` row, and the replay of K
 * looks that slot up by key only — so the replay hands the client a
 * continuation (`replacementSteps`) the original verdict never carried.
 * Contract: a replay's replacementSteps equal the original's; no foreign
 * row may occupy an attempt's slot.
 */
import { describe, it, expect, beforeAll, vi } from "vitest";
import os from "node:os";
import path from "node:path";
import { correctAnswerFor, type Lesson } from "@aivo/lesson-shell";

let currentCookie: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "aivo_session" && currentCookie ? { value: currentCookie } : undefined),
  }),
  headers: async () => ({ get: () => null }),
}));

const LEARNER = "c04-probe-replay-siblings-pip";

type Body = { status: string; data?: Record<string, any>; error?: { code: string; message?: string; retryable?: boolean } };

async function post(route: string, sessionId: string, body: unknown) {
  const mod = await import(`../../app/api/lesson-shell/[sessionId]/${route}/route`);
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
  process.env.PGLITE_DATA_DIR = path.join(os.tmpdir(), `aivo-c04-probe-replay-siblings-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const { getDb } = await import("../db/client");
  const { DEFAULT_TENANT_ID } = await import("../core/rbac");
  actor = { id: LEARNER, role: "learner", tenantId: DEFAULT_TENANT_ID };
  const db = await getDb();
  const s = await import("../db/schema");
  await db
    .insert(s.learners)
    .values({ id: LEARNER, tenantId: DEFAULT_TENANT_ID, firstName: "Pip", lastName: "Probe", grade: "Grade 3", guardianIds: [] })
    .onConflictDoNothing();
  await db.insert(s.brainStates).values({ tenantId: DEFAULT_TENANT_ID, learnerId: LEARNER, approvalStatus: "approved", masteryLevels: { math: 0.5 } });
  await db.insert(s.learnerBaselines).values({ tenantId: DEFAULT_TENANT_ID, learnerId: LEARNER, score: 4, total: 5, responses: [] }).onConflictDoNothing();
  const { sealSession } = await import("../../lib/auth/cookie-crypto");
  currentCookie = await sealSession({ userId: LEARNER, role: "learner", tenantId: DEFAULT_TENANT_ID });
}, 120_000);

describe("C04 web-local probe: replay draws only on the attempt's own rows", () => {
  it("a client key posted to response-method cannot occupy an attempt's :adjust slot; the replay's replacementSteps equal the original's", async () => {
    const sessionId = await freshSession();
    const { step, correctIdx } = await walkToScoredChoice(sessionId, "adj");
    const key = "adj-K";

    const original = await postAnswer(sessionId, { stepId: step.id, response: { choiceIndex: correctIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: key });
    expect(original.status, JSON.stringify(original.body)).toBe(200);
    expect(original.body.data?.result).toBe("correct");
    expect(original.body.data?.replacementSteps).toBeNull();

    const planted = await postMethod(sessionId, { method: "voice", clientEventId: `${key}:adjust` });
    const slotRows = (await eventRows(sessionId)).filter((r) => r.clientEventId === `${key}:adjust`);

    const replay = await postAnswer(sessionId, { stepId: step.id, response: { choiceIndex: correctIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: key });
    expect(replay.status, JSON.stringify(replay.body)).toBe(200);
    expect(replay.body.data?.replayed).toBe(true);
    expect(replay.body.data?.receipt).toEqual(original.body.data?.receipt);
    expect(
      replay.body.data?.replacementSteps,
      `the replay fabricated a continuation the original never carried (replacementSteps=${
        Array.isArray(replay.body.data?.replacementSteps) ? `${replay.body.data.replacementSteps.length} steps` : String(replay.body.data?.replacementSteps)
      }): response-method answered ${planted.status} to "${key}:adjust", slot rows ${JSON.stringify(slotRows.map((r) => r.eventType))}`,
    ).toEqual(original.body.data?.replacementSteps);
    // Root cause, independently: the writer must apply the attempt-key namespace rule.
    expect(
      planted.status === 400 || slotRows.every((r) => r.eventType === "difficulty_adjusted"),
      `the response-method route let a client key occupy attempt ${key}'s :adjust slot: status ${planted.status}, slot rows ${JSON.stringify(slotRows.map((r) => r.eventType))}`,
    ).toBe(true);
  });

  it("a client key posted to response-method under K:verdict before attempt K: K is refused 409 with nothing scored, and a fresh key lands", async () => {
    const sessionId = await freshSession();
    const { step, correctIdx } = await walkToScoredChoice(sessionId, "pv");
    const key = "pv-K";

    const planted = await postMethod(sessionId, { method: "type", clientEventId: `${key}:verdict` });
    const slot = (await eventRows(sessionId)).find((r) => r.clientEventId === `${key}:verdict`);
    const attemptState = (st: any) => ({ applied: st.applied, outcomes: st.outcomes.length, stars: st.stars, attempts: st.attempts, stepIndex: st.stepIndex });
    const before = attemptState((await storedShell(sessionId)).state);
    if (planted.status === 400 || !slot) {
      const r = await postAnswer(sessionId, { stepId: step.id, response: { choiceIndex: correctIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: key });
      expect(r.status, JSON.stringify(r.body)).toBe(200);
      expect(r.body.data?.receipt?.eventType).toBe("answer_correct");
      return;
    }
    const r = await postAnswer(sessionId, { stepId: step.id, response: { choiceIndex: correctIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: key });
    expect(r.status, JSON.stringify(r.body)).toBe(409);
    expect(r.body.error?.code).toBe("attempt_key_collision");
    expect(r.body.error?.retryable).not.toBe(true);
    expect(attemptState((await storedShell(sessionId)).state)).toEqual(before);
    expect((await eventRows(sessionId)).some((x) => x.clientEventId === key)).toBe(false);
    const fresh = await postAnswer(sessionId, { stepId: step.id, response: { choiceIndex: correctIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: `${key}-2` });
    expect(fresh.status, JSON.stringify(fresh.body)).toBe(200);
    expect(fresh.body.data?.receipt?.eventType).toBe("answer_correct");
  });
});
