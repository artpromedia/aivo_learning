/**
 * C04 verifier probe (web-local runtime) — the attempt-key namespace.
 *
 * Mirror of services/learning-svc/tests/lesson-shell-c04-probe-attempt-keys
 * .test.ts against the REAL web route handler + PGlite: an attempt key that
 * ends in a reserved sibling suffix (`:verdict`, `:scaffold`, `:stage`,
 * `:adjust`) must be refused (400). Accepted, it occupies the
 * (session, client_event_id) slot a later attempt's verdict row needs, so
 * that attempt's receipt names a `response_submitted` row and its replay
 * reports the wrong verdict. A key colliding with an EXISTING sibling row
 * must be a client-defect refusal, never a `retryable: true` 500.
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

const LEARNER = "c04-probe-keys-pip";

type Body = { status: string; data?: Record<string, any>; error?: { code: string; message?: string; retryable?: boolean } };

async function postAnswer(sessionId: string, body: unknown) {
  const { POST } = await import("../../app/api/lesson-shell/[sessionId]/answer/route");
  const res = await POST(
    new Request(`http://localhost/api/lesson-shell/${sessionId}/answer`, { method: "POST", body: JSON.stringify(body) }),
    { params: Promise.resolve({ sessionId }) },
  );
  return { status: res.status, body: (await res.json()) as Body };
}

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
    .select({ id: s.webLessonShellEvents.id, eventType: s.webLessonShellEvents.eventType, clientEventId: s.webLessonShellEvents.clientEventId })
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
  process.env.PGLITE_DATA_DIR = path.join(os.tmpdir(), `aivo-c04-probe-keys-${Date.now()}-${Math.random().toString(36).slice(2)}`);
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

describe("C04 web-local probe: attempt-key namespace", () => {
  it("refuses an attempt key ending in a reserved sibling suffix (400) — it would pre-empt a later attempt's verdict row", async () => {
    const sessionId = await freshSession();
    const { step, wrongIdx, correctIdx } = await walkToScoredChoice(sessionId, "rs");

    const w1 = await postAnswer(sessionId, { stepId: step.id, response: { choiceIndex: wrongIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: "Z:verdict" });
    if (w1.status === 200) {
      const c = await postAnswer(sessionId, { stepId: step.id, response: { choiceIndex: correctIdx }, hintsUsed: 1, inputMode: "tap", clientEventId: "Z" });
      const replay = await postAnswer(sessionId, { stepId: step.id, response: { choiceIndex: correctIdx }, hintsUsed: 1, inputMode: "tap", clientEventId: "Z" });
      const rows = await eventRows(sessionId);
      const receiptRow = rows.find((r) => r.id === c.body.data?.receipt?.receiptId);
      throw new Error(
        `reserved-suffix key accepted: later attempt "Z" scored ${c.body.data?.result} but its receipt names a ${receiptRow?.eventType} row ` +
          `(receipt.eventType=${c.body.data?.receipt?.eventType}); its replay reports result=${replay.body.data?.result} advance=${replay.body.data?.advance}`,
      );
    }
    expect(w1.status, JSON.stringify(w1.body)).toBe(400);
    expect((await eventRows(sessionId)).some((r) => r.clientEventId === "Z:verdict")).toBe(false);
  });

  it("refuses a key colliding with an existing sibling row (<key>:scaffold) as a client defect, never a retryable 500", async () => {
    const sessionId = await freshSession();
    const { step, wrongIdx } = await walkToScoredChoice(sessionId, "col");
    const w1 = await postAnswer(sessionId, { stepId: step.id, response: { choiceIndex: wrongIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: "X" });
    expect(w1.status).toBe(200);
    expect((await eventRows(sessionId)).some((r) => r.clientEventId === "X:scaffold")).toBe(true);

    const collided = await postAnswer(sessionId, { stepId: step.id, response: { choiceIndex: wrongIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: "X:scaffold" });
    expect([400, 409], `got ${collided.status} ${JSON.stringify(collided.body)}`).toContain(collided.status);
    expect(collided.body.error?.retryable).not.toBe(true);
    expect((await storedShell(sessionId)).state.attempts).toBe(1);
  });
});
