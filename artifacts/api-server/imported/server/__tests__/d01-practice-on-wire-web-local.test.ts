/**
 * D01 §1 (fix round 1, verify-0 F3) — the WEB-LOCAL runtime's answer route
 * carries the server's practice classification on the wire, through the
 * REAL route handlers against PGlite (same harness as
 * c03-probe-worked-example-web-local.test.ts).
 *
 *   1. explainer completed → the narrated step's correct answer response
 *      carries `practice: "guided"` (C03 counts it, never credits it), the
 *      independent steps answered on the way carry none;
 *   2. the lost-response replay of the SAME attempt key carries the same
 *      `practice: "guided"` verbatim (snapshotted on the verdict receipt
 *      row), `replayed: true`, the SAME receipt, and one stored outcome.
 *
 * The session is abandoned (never completed) so the selection's recency
 * window keeps serving the template whose explainer narrates a keyed step.
 */
import { describe, it, expect, beforeAll, afterAll, vi } from "vitest";
import os from "node:os";
import path from "node:path";
import { correctAnswerFor, workedExampleCandidate, type Lesson, type LessonShellState, type Step } from "@aivo/lesson-shell";

let currentCookie: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "aivo_session" && currentCookie ? { value: currentCookie } : undefined),
  }),
  headers: async () => ({ get: () => null }),
}));

const LEARNER = "d01-wire-wren";
const FLAG = "AIVO_FEATURE_LESSON_EXPLAINERS";

let T: string;
let actor: { id: string; role: "learner"; tenantId: string };

async function json(res: Response) {
  return res.json() as Promise<{ status: string; data?: Record<string, any>; error?: { code: string } }>;
}

async function postAnswer(sessionId: string, body: unknown) {
  const { POST } = await import("../../app/api/lesson-shell/[sessionId]/answer/route");
  return POST(
    new Request(`http://localhost/api/lesson-shell/${sessionId}/answer`, { method: "POST", body: JSON.stringify(body) }),
    { params: Promise.resolve({ sessionId }) },
  );
}

async function postExplainerEvent(sessionId: string, body: unknown) {
  const { POST } = await import("../../app/api/lesson-shell/[sessionId]/explainer/events/route");
  return POST(
    new Request(`http://localhost/api/lesson-shell/${sessionId}/explainer/events`, { method: "POST", body: JSON.stringify(body) }),
    { params: Promise.resolve({ sessionId }) },
  );
}

async function storedShell(sessionId: string): Promise<{ lesson: Lesson; state: LessonShellState }> {
  const { getDb } = await import("../db/client");
  const { getShellSession, shellOf } = await import("../services/lesson-shell/store");
  const row = await getShellSession(await getDb(), sessionId);
  const shell = row ? shellOf(row) : null;
  if (!shell) throw new Error(`no stored shell for ${sessionId}`);
  return { lesson: shell.lesson, state: shell.state };
}

async function abandon(sessionId: string) {
  const { getDb } = await import("../db/client");
  const s = await import("../db/schema");
  const { eq } = await import("drizzle-orm");
  await (await getDb()).update(s.webLessonShellSessions).set({ status: "abandoned" }).where(eq(s.webLessonShellSessions.id, sessionId));
}

async function answerStep(sessionId: string, step: Step, key: string) {
  const res = await postAnswer(sessionId, {
    stepId: step.id,
    response: correctAnswerFor(step),
    hintsUsed: 0,
    inputMode: "tap",
    clientEventId: key,
  });
  expect(res.status, `${key}: ${step.id}`).toBe(200);
  return (await json(res)).data!;
}

async function prepareWithExplainer() {
  const { getDb } = await import("../db/client");
  const { prepareShellSession } = await import("../services/lesson-shell/store");
  const db = await getDb();
  const prepared = await prepareShellSession(db, actor, { learnerId: LEARNER, tutorSlug: "nova", mode: "lesson", startFresh: true });
  expect(prepared.status).toBe("ready");
  const sessionId = prepared.sessionId!;
  expect(prepared.explainer?.script, "explainer attached (flag on)").toBeTruthy();
  const { lesson } = await storedShell(sessionId);
  const narrated = workedExampleCandidate(lesson);
  expect(narrated, "the served lesson has a keyed guided/mcq step").not.toBeNull();
  return { sessionId, explainerId: prepared.explainer!.explainerId, narrated: narrated!, lesson };
}

beforeAll(async () => {
  process.env[FLAG] = "true";
  process.env.PGLITE_DATA_DIR = path.join(
    os.tmpdir(),
    `aivo-d01-wire-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  );
  const { getDb } = await import("../db/client");
  const { DEFAULT_TENANT_ID } = await import("../core/rbac");
  T = DEFAULT_TENANT_ID;
  actor = { id: LEARNER, role: "learner", tenantId: T };
  const db = await getDb();
  const s = await import("../db/schema");
  await db
    .insert(s.learners)
    .values({ id: LEARNER, tenantId: T, firstName: "Wren", lastName: "Wire", grade: "Grade 3", guardianIds: [] })
    .onConflictDoNothing();
  await db.insert(s.brainStates).values({ tenantId: T, learnerId: LEARNER, approvalStatus: "approved", masteryLevels: { math: 0.5 } });
  await db.insert(s.learnerBaselines).values({ tenantId: T, learnerId: LEARNER, score: 4, total: 5, responses: [] }).onConflictDoNothing();
  const { sealSession } = await import("../../lib/auth/cookie-crypto");
  currentCookie = await sealSession({ userId: LEARNER, role: "learner", tenantId: T });
}, 120_000);

afterAll(() => {
  delete process.env[FLAG];
});

describe("D01 §1: the practice classification on the web-local answer wire", () => {
  it("the narrated step's verdict carries practice='guided' on the original and on the same-key replay; independent steps carry none", async () => {
    const { sessionId, explainerId, narrated, lesson } = await prepareWithExplainer();
    const done = await json(
      await postExplainerEvent(sessionId, {
        eventType: "explainer_completed",
        explainerId,
        payload: { watchedPct: 100, speedUsed: 1, captionsOn: true, surface: "web" },
        clientEventId: "d01w-done",
      }),
    );
    expect(done.status).toBe("success");

    let narratedVerdict: Record<string, any> | null = null;
    let independent = 0;
    for (const step of lesson.steps) {
      const verdict = await answerStep(sessionId, step, `d01w-${step.id}`);
      expect(verdict.replayed).toBe(false);
      expect(verdict.receipt?.receiptId).toBeTruthy();
      if (step.id === narrated.id) {
        narratedVerdict = verdict;
        break;
      }
      expect(verdict.practice, `${step.id} is independent on the wire`).toBeFalsy();
      independent += 1;
    }
    expect(narratedVerdict).toBeTruthy();
    expect(independent).toBeGreaterThan(0);

    // 1. The original: the score is untouched, the classification travels.
    expect(narratedVerdict!.result).toBe("correct");
    expect(narratedVerdict!.masteryDelta).toBeGreaterThan(0);
    expect(narratedVerdict!.receipt.eventType).toBe("answer_correct");
    expect(narratedVerdict!.practice, "F3: the wire must say guided").toBe("guided");
    const { state } = await storedShell(sessionId);
    expect(state.outcomes.find((o) => o.stepId === narrated.id)!.practice).toBe("guided");

    // 2. The lost-response replay: verbatim, same receipt, still guided, one outcome.
    const replay = await answerStep(sessionId, narrated, `d01w-${narrated.id}`);
    expect(replay.replayed).toBe(true);
    expect(replay.receipt.receiptId).toBe(narratedVerdict!.receipt.receiptId);
    expect(replay.result).toBe("correct");
    expect(replay.masteryDelta).toBe(narratedVerdict!.masteryDelta);
    expect(replay.practice, "F3: the replay carries the classification verbatim").toBe("guided");
    const after = await storedShell(sessionId);
    expect(after.state.outcomes.filter((o) => o.stepId === narrated.id)).toHaveLength(1);

    await abandon(sessionId);
  });
});
