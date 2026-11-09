/**
 * C03 verifier probe — the WEB-LOCAL runtime's practice-evidence seam through
 * the REAL route handlers against PGlite. The implementer proved the
 * worked-example classification only on learning-svc; the web-local answer
 * route carries the same seam (`classifyPracticeEvidence` over
 * `sessionData.explainer.{script,ledger}`) with no test. This pins it:
 *
 *   1. explainer skipped at the offer → the narrated step's hint-free correct
 *      answer is STILL guided (fix-2: the narrating script travelled in the
 *      prepare payload, so the key was on the device whatever the client
 *      posted): `practice: "guided"`, reason `worked_example_served`;
 *   2. explainer completed → the SAME step's correct answer is stamped
 *      `practice: "guided"` (reason `worked_example_narrated`) and the
 *      completion summary counts it under `independent.supported` with
 *      `worked_example` among the scaffolds, while every other graded step
 *      stays solo; the web-local mastery fold excludes it from the ratio and
 *      reports the independence counts on MASTERY_UPDATED.
 *
 * Order matters: the skipped session is abandoned (never completed) so the
 * selection's 3-recent-COMPLETED window still serves the same Nova template
 * (the one whose explainer narrates a keyed guided step) to the second test.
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

const LEARNER = "c03-probe-wren";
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

async function postComplete(sessionId: string) {
  const { POST } = await import("../../app/api/lesson-shell/[sessionId]/complete/route");
  return POST(new Request(`http://localhost/api/lesson-shell/${sessionId}/complete`, { method: "POST", body: "{}" }), {
    params: Promise.resolve({ sessionId }),
  });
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

/** Answer every step with the stored key up to and including `target` (hint-free). */
async function playThrough(sessionId: string, target: Step, tag: string) {
  const { lesson } = await storedShell(sessionId);
  for (const step of lesson.steps) {
    const res = await postAnswer(sessionId, {
      stepId: step.id,
      response: correctAnswerFor(step),
      hintsUsed: 0,
      inputMode: "tap",
      clientEventId: `${tag}-${step.id}`,
    });
    expect(res.status, `${tag}: ${step.id}`).toBe(200);
    const verdict = (await json(res)).data!;
    expect(verdict.advance, `${tag}: ${step.id} advances`).toBe(true);
    if (step.id === target.id) return verdict;
  }
  throw new Error("target step not reached");
}

async function prepareWithExplainer() {
  const { getDb } = await import("../db/client");
  const { prepareShellSession } = await import("../services/lesson-shell/store");
  const db = await getDb();
  const prepared = await prepareShellSession(db, actor, { learnerId: LEARNER, tutorSlug: "nova", mode: "lesson", startFresh: true });
  expect(prepared.status).toBe("ready");
  const sessionId = prepared.sessionId!;
  expect(prepared.explainer?.script, "explainer attached (flag on)").toBeTruthy();
  const worked = prepared.explainer!.script!.scenes.find((sc) => sc.kind === "worked_example");
  const { lesson } = await storedShell(sessionId);
  const narrated = workedExampleCandidate(lesson);
  expect(narrated, "the served lesson has a keyed guided/mcq step").not.toBeNull();
  expect(worked?.narratedStepId, "the storyboard names the narrated step").toBe(narrated!.id);
  // A06 still holds for the narrated step: no key on the wire.
  const wire = prepared.lesson!.steps.find((st) => st.id === narrated!.id)!;
  expect((wire.choices ?? []).some((c) => "correct" in c)).toBe(false);
  return { sessionId, explainerId: prepared.explainer!.explainerId, narrated: narrated! };
}

beforeAll(async () => {
  process.env[FLAG] = "true";
  process.env.PGLITE_DATA_DIR = path.join(
    os.tmpdir(),
    `aivo-c03-probe-worked-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  );
  const { getDb } = await import("../db/client");
  const { DEFAULT_TENANT_ID } = await import("../core/rbac");
  T = DEFAULT_TENANT_ID;
  actor = { id: LEARNER, role: "learner", tenantId: T };
  const db = await getDb();
  const s = await import("../db/schema");
  await db
    .insert(s.learners)
    .values({ id: LEARNER, tenantId: T, firstName: "Wren", lastName: "Probe", grade: "Grade 3", guardianIds: [] })
    .onConflictDoNothing();
  await db.insert(s.brainStates).values({ tenantId: T, learnerId: LEARNER, approvalStatus: "approved", masteryLevels: { math: 0.5 } });
  await db.insert(s.learnerBaselines).values({ tenantId: T, learnerId: LEARNER, score: 4, total: 5, responses: [] }).onConflictDoNothing();
  const { sealSession } = await import("../../lib/auth/cookie-crypto");
  currentCookie = await sealSession({ userId: LEARNER, role: "learner", tenantId: T });
}, 120_000);

afterAll(() => {
  delete process.env[FLAG];
});

describe("C03 probe: worked-example practice evidence through the web-local answer + complete routes", () => {
  it("explainer skipped at the offer → the narrated step's correct answer is still guided (served, delivery unconfirmed)", async () => {
    const { sessionId, explainerId, narrated } = await prepareWithExplainer();
    const skipped = await json(
      await postExplainerEvent(sessionId, {
        eventType: "explainer_skipped",
        explainerId,
        payload: { fromState: "offer", positionBucket: 0, surface: "web" },
        clientEventId: "c03p-skip",
      }),
    );
    expect(skipped.status).toBe("success");
    expect(skipped.data!.playback.state).toBe("skipped");

    const verdict = await playThrough(sessionId, narrated, "c03p-i");
    expect(verdict.result).toBe("correct");
    const { state } = await storedShell(sessionId);
    const outcome = state.outcomes.find((o) => o.stepId === narrated.id)!;
    expect(outcome.practice, "served narration → guided whatever the client reported").toBe("guided");
    expect(outcome.practiceReason).toBe("worked_example_served");
    for (const o of state.outcomes) if (o.stepId !== narrated.id) expect(o.practice, `${o.stepId} stays independent`).toBeUndefined();

    // Never completed: the recency window keeps serving this template.
    await abandon(sessionId);
  });

  it("explainer completed → the same step is guided practice: stamped on the outcome, supported (never solo) in the summary", async () => {
    const { sessionId, explainerId, narrated } = await prepareWithExplainer();
    const done = await json(
      await postExplainerEvent(sessionId, {
        eventType: "explainer_completed",
        explainerId,
        payload: { watchedPct: 100, speedUsed: 1, captionsOn: true, surface: "web" },
        clientEventId: "c03p-done",
      }),
    );
    expect(done.status).toBe("success");
    expect(done.data!.playback.state).toBe("completed");

    const verdict = await playThrough(sessionId, narrated, "c03p-g");
    // The score is untouched (full hint-free credit)…
    expect(verdict.result).toBe("correct");
    expect(verdict.masteryDelta).toBeGreaterThan(0);
    // …but the durable outcome is classified guided.
    const { state } = await storedShell(sessionId);
    const outcome = state.outcomes.find((o) => o.stepId === narrated.id)!;
    expect(outcome.practice).toBe("guided");
    expect(outcome.practiceReason).toBe("worked_example_narrated");
    expect(outcome.hintsUsed).toBe(0);
    for (const o of state.outcomes) if (o.stepId !== narrated.id) expect(o.practice, `${o.stepId} stays independent`).toBeUndefined();

    const gradedOthers = state.outcomes.filter((o) => o.result === "correct" && o.stepId !== narrated.id).length;
    const completed = await json(await postComplete(sessionId));
    expect(completed.status).toBe("success");
    const summary = completed.data!.summary as Record<string, any>;
    expect(summary.scored).toBe(true);
    expect(summary.independent).toEqual({ solo: gradedOthers, supported: 1 });
    expect((summary.scaffoldsUsed ?? []).some((sc: { name: string; count: number }) => sc.name === "worked_example" && sc.count === 1)).toBe(true);

    // F3: the web-local mastery fold carries the independence channel — the
    // guided step is excluded from the ratio and counted on the event.
    const { getDb } = await import("../db/client");
    const s = await import("../db/schema");
    const { EVENTS } = await import("../events/types");
    const { and, eq } = await import("drizzle-orm");
    const events = await (await getDb())
      .select({ payload: s.eventLog.payload })
      .from(s.eventLog)
      .where(and(eq(s.eventLog.tenantId, T), eq(s.eventLog.type, EVENTS.MASTERY_UPDATED)));
    const mine = events.map((e) => e.payload as Record<string, unknown>).find((p) => p.sourceEventId === sessionId);
    expect(mine, "MASTERY_UPDATED published for this session").toBeTruthy();
    expect(mine!.guidedSteps).toBe(1);
    expect(mine!.independentGraded).toBe(gradedOthers);
    expect(mine!.independentCorrect).toBe(gradedOthers);
    expect(mine!.supportedSteps).toBe(0);
    // (`explainerOutcome` is a learning-svc summary field; the web-local
    // complete route does not derive it, and C03 makes no claim about it.)
  });
});
