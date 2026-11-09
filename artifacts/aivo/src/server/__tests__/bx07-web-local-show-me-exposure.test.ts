/**
 * BX07 — the WEB-LOCAL runtime credits a tap after show-me as supported, like
 * learning-svc. Real prepare / event / answer route handlers against PGlite:
 *
 *   1. a `hint_requested` that serves `show_me` writes the step id into the
 *      durable adaptive ledger (`state.adaptive.exposedItemIds`); the earlier
 *      hint rungs do not;
 *   2. the next correct answer on that step earns the ¼ "shown" tier — not ½,
 *      not full — whatever `hintsUsed` the client claims;
 *   3. control: a hint-only correct answer keeps ½ credit and records no
 *      exposure.
 */
import { describe, it, expect, beforeAll, vi } from "vitest";
import os from "node:os";
import path from "node:path";
import { correctAnswerFor, effectiveScaffolds, type Lesson, type LessonShellState, type Step } from "@aivo/lesson-shell";

let currentCookie: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "aivo_session" && currentCookie ? { value: currentCookie } : undefined),
  }),
  headers: async () => ({ get: () => null }),
}));

const LEARNER = "bx07-web-sam";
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

async function postEvent(sessionId: string, body: unknown) {
  const { POST } = await import("../../app/api/lesson-shell/[sessionId]/event/route");
  return POST(
    new Request(`http://localhost/api/lesson-shell/${sessionId}/event`, { method: "POST", body: JSON.stringify(body) }),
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

function exposedIds(state: LessonShellState): string[] {
  return ((state as { adaptive?: { exposedItemIds?: string[] } }).adaptive?.exposedItemIds ?? []).slice();
}

async function abandon(sessionId: string) {
  const { getDb } = await import("../db/client");
  const s = await import("../db/schema");
  const { eq } = await import("drizzle-orm");
  await (await getDb()).update(s.webLessonShellSessions).set({ status: "abandoned" }).where(eq(s.webLessonShellSessions.id, sessionId));
}

/** A keyed multiple-choice step (show-me names its correct option) that authors at least one hint. */
function isShowMeStep(step: Step): boolean {
  return Boolean(step.choices?.some((c) => c.correct)) && effectiveScaffolds(step).hints.length > 0 && !step.scene;
}

async function prepareAtShowMeStep(tag: string) {
  const { getDb } = await import("../db/client");
  const { prepareShellSession } = await import("../services/lesson-shell/store");
  const prepared = await prepareShellSession(await getDb(), actor, { learnerId: LEARNER, tutorSlug: "nova", mode: "lesson", startFresh: true });
  expect(prepared.status).toBe("ready");
  const sessionId = prepared.sessionId!;
  const { lesson } = await storedShell(sessionId);
  const target = lesson.steps.find(isShowMeStep);
  expect(target, "the served lesson has a keyed choice step with hints").toBeTruthy();
  for (const step of lesson.steps) {
    if (step.id === target!.id) break;
    const res = await postAnswer(sessionId, { stepId: step.id, response: correctAnswerFor(step), hintsUsed: 0, inputMode: "tap", clientEventId: `${tag}-${step.id}` });
    expect(res.status, `${tag}: ${step.id}`).toBe(200);
  }
  return { sessionId, step: target! };
}

beforeAll(async () => {
  process.env.PGLITE_DATA_DIR = path.join(os.tmpdir(), `aivo-bx07-web-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const { getDb } = await import("../db/client");
  const { DEFAULT_TENANT_ID } = await import("../core/rbac");
  T = DEFAULT_TENANT_ID;
  actor = { id: LEARNER, role: "learner", tenantId: T };
  const db = await getDb();
  const s = await import("../db/schema");
  await db
    .insert(s.learners)
    .values({ id: LEARNER, tenantId: T, firstName: "Sam", lastName: "Shown", grade: "Grade 3", guardianIds: [] })
    .onConflictDoNothing();
  await db.insert(s.brainStates).values({ tenantId: T, learnerId: LEARNER, approvalStatus: "approved", masteryLevels: { math: 0.5 } });
  await db.insert(s.learnerBaselines).values({ tenantId: T, learnerId: LEARNER, score: 4, total: 5, responses: [] }).onConflictDoNothing();
  const { sealSession } = await import("../../lib/auth/cookie-crypto");
  currentCookie = await sealSession({ userId: LEARNER, role: "learner", tenantId: T });
}, 120_000);

describe("BX07 (web-local): a correct tap after show-me is supported credit, never independent", () => {
  it("show-me records the exposure in the durable ledger and the next correct tap earns the ¼ 'shown' tier", async () => {
    const { sessionId, step } = await prepareAtShowMeStep("bx07w-show");
    const full = step.masteryDelta ?? 8;

    let kind = "";
    for (let i = 0; i < 6 && kind !== "show_me"; i += 1) {
      const hint = await json(await postEvent(sessionId, { eventType: "hint_requested", stepId: step.id, clientEventId: `bx07w-show-hint-${i}` }));
      expect(hint.status).toBe("success");
      kind = String(hint.data!.support?.kind ?? "");
      if (kind !== "show_me") expect(exposedIds((await storedShell(sessionId)).state), `rung ${kind} exposes nothing`).toEqual([]);
    }
    expect(kind, "the stuck ladder reaches show-me").toBe("show_me");
    expect(exposedIds((await storedShell(sessionId)).state)).toEqual([step.id]);

    const right = (await json(await postAnswer(sessionId, { stepId: step.id, response: correctAnswerFor(step), hintsUsed: 0, inputMode: "tap", clientEventId: "bx07w-show-right" }))).data!;
    expect(right.result).toBe("correct");
    expect(right.masteryDelta, `¼ of ${full}, not ½ and not full`).toBe(Math.round(full * 0.25));
    // The verdict says so on the wire (what FX09's "We worked this one
    // together" reads), matching learning-svc.
    expect(right.practice, "the verdict classifies the shown item as guided").toBe("guided");
    await abandon(sessionId);
  });

  it("control: a hint-only correct answer keeps ½ credit and records no exposure", async () => {
    const { sessionId, step } = await prepareAtShowMeStep("bx07w-hint");
    const full = step.masteryDelta ?? 8;
    const hint = await json(await postEvent(sessionId, { eventType: "hint_requested", stepId: step.id, clientEventId: "bx07w-hint-1" }));
    expect(hint.data!.support?.kind).toBe("hint");
    const right = (await json(await postAnswer(sessionId, { stepId: step.id, response: correctAnswerFor(step), hintsUsed: 0, inputMode: "tap", clientEventId: "bx07w-hint-right" }))).data!;
    expect(right.result).toBe("correct");
    expect(right.masteryDelta).toBe(Math.round(full * 0.5));
    expect(right.practice ?? null, "a hint alone never makes the pass guided").toBeNull();
    expect(exposedIds((await storedShell(sessionId)).state)).toEqual([]);
    await abandon(sessionId);
  });
});
