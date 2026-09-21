/**
 * Audit A06 — the answer-key boundary of the web-local lesson-shell runtime.
 *
 * The STORED session keeps every step's key (the answer route grades from
 * it); the learner client never receives one. These tests drive the REAL
 * store (prepare / resume through `prepareShellSession`) and the REAL route
 * handlers (GET session, POST answer) against PGlite and pin:
 *
 *   1. prepare, resume and GET all serve a lesson with no `choices[].correct`,
 *      `subjects[].correct`, non-scene `answer` or `masteryDelta` on any step,
 *      while the stored row still carries them;
 *   2. a verdict reveals the answer ONLY on solve-together: null on correct,
 *      null on wrong #1, present (and equal to `revealFor(storedStep)`) on
 *      wrong #2; a replay of that support answer still reveals, a replay of a
 *      correct one never does;
 *   3. adaptive `replacementSteps` are projected the same way.
 */
import { describe, it, expect, beforeAll, vi } from "vitest";
import os from "node:os";
import path from "node:path";
import { correctAnswerFor, revealFor, type Lesson, type Step } from "@aivo/lesson-shell";

let currentCookie: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "aivo_session" && currentCookie ? { value: currentCookie } : undefined),
  }),
  headers: async () => ({ get: () => null }),
}));

const LEARNER = "akb-pip";

/** Every server-held key a wire step must NOT carry (scene blocks excepted, see answer-key.ts). */
function keyLeaks(step: Step): string[] {
  const leaks: string[] = [];
  if ((step.choices ?? []).some((c) => "correct" in c)) leaks.push("choices[].correct");
  if ((step.subjects ?? []).some((c) => "correct" in c)) leaks.push("subjects[].correct");
  if (!step.scene && "answer" in step) leaks.push("answer");
  if ("masteryDelta" in step) leaks.push("masteryDelta");
  return leaks;
}

function expectProjected(lesson: Lesson) {
  for (const step of lesson.steps) {
    expect(keyLeaks(step), `wire step ${step.id} (${step.kind})`).toEqual([]);
  }
}

async function json(res: Response) {
  return res.json() as Promise<{ status: string; data?: Record<string, unknown>; error?: { code: string } }>;
}

async function postAnswer(sessionId: string, body: unknown) {
  const { POST } = await import("../../app/api/lesson-shell/[sessionId]/answer/route");
  return POST(
    new Request(`http://localhost/api/lesson-shell/${sessionId}/answer`, { method: "POST", body: JSON.stringify(body) }),
    { params: Promise.resolve({ sessionId }) },
  );
}

async function getSession(sessionId: string) {
  const { GET } = await import("../../app/api/lesson-shell/[sessionId]/route");
  return GET(new Request(`http://localhost/api/lesson-shell/${sessionId}`), { params: Promise.resolve({ sessionId }) });
}

async function storedLesson(sessionId: string): Promise<Lesson> {
  const { getDb } = await import("../db/client");
  const { getShellSession, shellOf } = await import("../services/lesson-shell/store");
  const row = await getShellSession(await getDb(), sessionId);
  const shell = row ? shellOf(row) : null;
  if (!shell) throw new Error(`no stored shell for ${sessionId}`);
  return shell.lesson;
}

let T: string;
let actor: { id: string; role: "learner"; tenantId: string };

beforeAll(async () => {
  process.env.PGLITE_DATA_DIR = path.join(
    os.tmpdir(),
    `aivo-answer-key-boundary-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  );
  const { getDb } = await import("../db/client");
  const { DEFAULT_TENANT_ID } = await import("../core/rbac");
  T = DEFAULT_TENANT_ID;
  actor = { id: LEARNER, role: "learner", tenantId: T };
  const db = await getDb();
  const s = await import("../db/schema");
  // The prepare gate chain reads REAL rows: a learner with a grade, an
  // approved brain, a baseline. Free plan → Nova (core) is unlocked.
  await db
    .insert(s.learners)
    .values({ id: LEARNER, tenantId: T, firstName: "Pip", lastName: "Hale", grade: "Grade 3", guardianIds: [] })
    .onConflictDoNothing();
  await db.insert(s.brainStates).values({ tenantId: T, learnerId: LEARNER, approvalStatus: "approved", masteryLevels: { math: 0.5 } });
  await db.insert(s.learnerBaselines).values({ tenantId: T, learnerId: LEARNER, score: 4, total: 5, responses: [] }).onConflictDoNothing();

  const { sealSession } = await import("../../lib/auth/cookie-crypto");
  currentCookie = await sealSession({ userId: LEARNER, role: "learner", tenantId: T });
}, 120_000);

describe("A06: the learner wire never carries an answer key", () => {
  it("prepare serves the projection while the stored row keeps every key; GET and resume agree", async () => {
    const { getDb } = await import("../db/client");
    const { prepareShellSession } = await import("../services/lesson-shell/store");
    const db = await getDb();

    const prepared = await prepareShellSession(db, actor, { learnerId: LEARNER, tutorSlug: "nova", mode: "lesson", startFresh: true });
    expect(prepared.status).toBe("ready");
    const sessionId = prepared.sessionId!;
    expectProjected(prepared.lesson!);

    // The STORED copy is still keyed: that is what the server grades from.
    const stored = await storedLesson(sessionId);
    const keyed = stored.steps.filter((st) => (st.choices ?? []).some((c) => c.correct === true));
    expect(keyed.length).toBeGreaterThan(0);
    // Same ids, same order, same prompts: projection strips keys, nothing else.
    expect(prepared.lesson!.steps.map((st) => [st.id, st.kind, st.prompt])).toEqual(stored.steps.map((st) => [st.id, st.kind, st.prompt]));

    // GET session — the learner-facing read.
    const got = await getSession(sessionId);
    expect(got.status).toBe(200);
    const gotBody = await json(got);
    expectProjected(gotBody.data!.lesson as Lesson);

    // Resume — the other prepare exit.
    const resumed = await prepareShellSession(db, actor, { learnerId: LEARNER, tutorSlug: "nova", mode: "lesson", resumeSessionId: sessionId });
    expect(resumed.status).toBe("ready");
    expect(resumed.sessionId).toBe(sessionId);
    expectProjected(resumed.lesson!);

    // Leave no in-progress session behind for the next prepare.
    const s = await import("../db/schema");
    const { eq } = await import("drizzle-orm");
    await db.update(s.webLessonShellSessions).set({ status: "abandoned" }).where(eq(s.webLessonShellSessions.id, sessionId));
  });

  it("reveals the answer only on solve-together, from the stored step, through the real answer route", async () => {
    const { getDb } = await import("../db/client");
    const { prepareShellSession } = await import("../services/lesson-shell/store");
    const db = await getDb();
    const prepared = await prepareShellSession(db, actor, { learnerId: LEARNER, tutorSlug: "nova", mode: "lesson", startFresh: true });
    expect(prepared.status).toBe("ready");
    const sessionId = prepared.sessionId!;

    // Walk the STORED (keyed) lesson to the first scored choice step,
    // answering every earlier step through the real route with the
    // canonical key, and pin reveal:null on each advancing correct/accepted.
    const stored = await storedLesson(sessionId);
    let scored: { step: Step; index: number } | null = null;
    for (const [index, step] of stored.steps.entries()) {
      const correctIdx = (step.choices ?? []).findIndex((c) => c.correct === true);
      const isScoredChoice = !step.scene && (step.kind === "mcq" || step.kind === "guided") && correctIdx >= 0 && (step.choices?.length ?? 0) >= 2;
      if (isScoredChoice) {
        scored = { step, index };
        break;
      }
      const res = await postAnswer(sessionId, {
        stepId: step.id,
        response: correctAnswerFor(step),
        hintsUsed: 0,
        inputMode: "tap",
        clientEventId: `akb-walk-${step.id}`,
      });
      expect(res.status).toBe(200);
      const verdict = (await json(res)).data!;
      expect(["correct", "accepted"]).toContain(verdict.result);
      expect(verdict.reveal).toBeNull();
    }
    expect(scored, "the Nova lesson has a scored choice step").not.toBeNull();
    const { step } = scored!;
    const correctIdx = step.choices!.findIndex((c) => c.correct === true);
    const wrongIdx = step.choices!.findIndex((_, i) => i !== correctIdx);

    // Wrong #1: hint, no advance, NO reveal.
    const wrong1 = (await json(await postAnswer(sessionId, {
      stepId: step.id, response: { choiceIndex: wrongIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: "akb-w1",
    }))).data!;
    expect(wrong1.result).toBe("incorrect");
    expect(wrong1.advance).toBe(false);
    expect(wrong1.reveal).toBeNull();

    // Wrong #2: solve-together, advance, the ONE reveal, built from the stored step.
    const support = (await json(await postAnswer(sessionId, {
      stepId: step.id, response: { choiceIndex: wrongIdx }, hintsUsed: 1, inputMode: "tap", clientEventId: "akb-w2",
    }))).data!;
    expect(support.result).toBe("support");
    expect(support.advance).toBe(true);
    expect(support.reveal).toEqual(revealFor(step));
    expect(support.reveal).toEqual({ choiceIndexes: [correctIdx] });
    // An adaptive continuation, when the engine emits one, is projected too.
    if (Array.isArray(support.replacementSteps)) {
      for (const rs of support.replacementSteps as Step[]) expect(keyLeaks(rs), `replacement ${rs.id}`).toEqual([]);
    }

    // Replaying the support submission (offline retry after the cursor
    // moved) still renders its reveal; nothing else about the session moves.
    const replay = (await json(await postAnswer(sessionId, {
      stepId: step.id, response: { choiceIndex: wrongIdx }, hintsUsed: 1, inputMode: "tap", clientEventId: "akb-w2",
    }))).data!;
    expect(replay.result).toBe("support");
    expect(replay.reveal).toEqual({ choiceIndexes: [correctIdx] });

    // The next step answered correctly (from the CURRENT stored lesson, the
    // continuation may have changed it): no reveal, and its replay reveals nothing.
    const after = await storedLesson(sessionId);
    const { getShellSession, shellOf } = await import("../services/lesson-shell/store");
    const cursor = shellOf((await getShellSession(db, sessionId))!)!.state.stepIndex;
    const nextStep = after.steps[cursor];
    expect(nextStep).toBeTruthy();
    const correct = (await json(await postAnswer(sessionId, {
      stepId: nextStep.id, response: correctAnswerFor(nextStep), hintsUsed: 0, inputMode: "tap", clientEventId: "akb-next",
    }))).data!;
    expect(["correct", "accepted"]).toContain(correct.result);
    expect(correct.reveal).toBeNull();
    const correctReplay = (await json(await postAnswer(sessionId, {
      stepId: nextStep.id, response: correctAnswerFor(nextStep), hintsUsed: 0, inputMode: "tap", clientEventId: "akb-next",
    }))).data!;
    expect(correctReplay.reveal).toBeNull();

    // The verdict rows the tutor-agent receipt path resolves exist for the
    // wrong #2 submission: `<clientEventId>:verdict` as scaffold_applied.
    const s = await import("../db/schema");
    const { and, eq } = await import("drizzle-orm");
    const rows = await db
      .select({ eventType: s.webLessonShellEvents.eventType, clientEventId: s.webLessonShellEvents.clientEventId })
      .from(s.webLessonShellEvents)
      .where(and(eq(s.webLessonShellEvents.sessionId, sessionId), eq(s.webLessonShellEvents.stepId, step.id)));
    expect(rows).toContainEqual({ eventType: "answer_incorrect", clientEventId: "akb-w1:verdict" });
    expect(rows).toContainEqual({ eventType: "scaffold_applied", clientEventId: "akb-w2:verdict" });

    await db.update(s.webLessonShellSessions).set({ status: "abandoned" }).where(eq(s.webLessonShellSessions.id, sessionId));
  });
});
