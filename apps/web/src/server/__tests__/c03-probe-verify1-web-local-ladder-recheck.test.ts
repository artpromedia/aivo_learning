/**
 * C03 verifier probe (verify-1, re-run cycle) — the WEB-LOCAL runtime through
 * its REAL route handlers against PGlite, on the two seams fix-1 proved only
 * on learning-svc (route test 10, the recheck probe) or against a fake
 * backend (SupportLadder / StageScene suites):
 *
 *   A. Scene hint credit is SERVER-owned on the web-local runtime too. The
 *      wire scene step carries no `win` / `nudge` / `another` and no
 *      `feedbackRight` / `anotherWay` / `hints` (only `hintCount` /
 *      `hasAnotherWay`); `hint_requested` serves the STORED scene's nudge and
 *      records hint level 1; a correct answer that then CLAIMS `hintsUsed: 0`
 *      lands at half credit with the win copy arriving only now, as the
 *      verdict's `feedback`; wrong #1 reveals the stored nudge on the verdict
 *      and records the level; `another_way_requested` serves the stored
 *      another-way and charges one rung (and serves/charges nothing where none
 *      is authored).
 *
 *   B. The `~recheck` of a narrated CHECK is guided on the web-local runtime.
 *      An Echo template (premium plan) narrates its check ("The answer: …");
 *      current attempts advance without credit. For saved reteach sessions, the hint-free
 *      pass is stamped `practice: "guided"`, the reteach ledger entry carries
 *      `practice: "guided"`, and the summary counts nothing on that item as
 *      solo.
 *
 * Remedy-agnostic: A passes when the copy is off the wire AND the hint level
 * is recorded server-side; B passes when the recheck is classified guided
 * (or the narrated item is never re-asked as an independent check).
 */
import { describe, it, expect, beforeAll, vi } from "vitest";
import os from "node:os";
import path from "node:path";
import { sceneKeyPaths } from "@aivo/content-pack/scene-client";
import {
  correctAnswerFor,
  correctSceneResponse,
  effectiveScaffolds,
  getTemplatesForTutor,
  stepCopyPaths,
  type ClientLesson,
  type ClientStep,
  type Lesson,
  type LessonShellState,
  type Step,
} from "@aivo/lesson-shell";
import type { SceneResponse } from "@aivo/content-pack/scene-answer";
import type { SceneSpec } from "@aivo/content-pack/scene-spec";

let currentCookie: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "aivo_session" && currentCookie ? { value: currentCookie } : undefined),
  }),
  headers: async () => ({ get: () => null }),
}));

const LEARNER = "c03v1-juno";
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

async function postEvent(sessionId: string, body: unknown) {
  const { POST } = await import("../../app/api/lesson-shell/[sessionId]/event/route");
  return POST(
    new Request(`http://localhost/api/lesson-shell/${sessionId}/event`, { method: "POST", body: JSON.stringify(body) }),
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

/** Answer every stored step before `stepId` with its key (hint-free). */
async function walkTo(sessionId: string, stepId: string, tag: string) {
  const { lesson } = await storedShell(sessionId);
  for (const step of lesson.steps) {
    if (step.id === stepId) return;
    const res = await postAnswer(sessionId, { stepId: step.id, response: correctAnswerFor(step), hintsUsed: 0, inputMode: "tap", clientEventId: `${tag}-${step.id}` });
    expect(res.status, `${tag}: ${step.id}`).toBe(200);
    const verdict = (await json(res)).data!;
    expect(verdict.advance, `${tag}: ${step.id} advances`).toBe(true);
  }
  throw new Error(`step ${stepId} not found`);
}

/** Copy the wire must not carry before the answer (fields + copy channels). */
function copyLeaks(step: ClientStep | Step): string[] {
  return [...stepCopyPaths(step), ...(step.scene ? sceneKeyPaths({ scene: step.scene }) : [])];
}

async function seedRecent(templateIds: string[], tutorSlug: string, subject: string) {
  const { getDb } = await import("../db/client");
  const { and, eq } = await import("drizzle-orm");
  const s = await import("../db/schema");
  const db = await getDb();
  await db
    .delete(s.webLessonShellSessions)
    .where(and(eq(s.webLessonShellSessions.learnerId, LEARNER), eq(s.webLessonShellSessions.tutorSlug, tutorSlug)));
  for (const [i, templateId] of templateIds.entries()) {
    const completedAt = new Date(Date.now() - (i + 1) * 3600_000);
    await db.insert(s.webLessonShellSessions).values({
      tenantId: T,
      learnerId: LEARNER,
      tutorSlug,
      subject,
      mode: "lesson",
      status: "completed",
      startedAt: new Date(completedAt.getTime() - 600_000),
      completedAt,
      sessionData: { templateId, lesson: { skillCode: `seed-${templateId}`, steps: [] }, state: {} },
    });
  }
}

/** A REAL nova prepare steered (by recency) to the on-grade template whose scene step authors a nudge. */
async function prepareNovaSceneWithNudge() {
  const onGrade = getTemplatesForTutor("nova").filter((t) => t.difficultyBand === "on_grade");
  const index = onGrade.findIndex((t) => t.lesson.steps.some((st) => st.scene && effectiveScaffolds(st).hints.length > 0 && st.scene.answer.kind !== "none"));
  expect(index).toBeGreaterThanOrEqual(0);
  expect(index).toBeLessThanOrEqual(3);
  await seedRecent(onGrade.slice(0, index).map((t) => t.id), "nova", "math");
  const { getDb } = await import("../db/client");
  const { prepareShellSession } = await import("../services/lesson-shell/store");
  const db = await getDb();
  const prepared = await prepareShellSession(db, actor, { learnerId: LEARNER, tutorSlug: "nova", mode: "lesson", startFresh: true });
  expect(prepared.status).toBe("ready");
  const sessionId = prepared.sessionId!;
  const { lesson: stored } = await storedShell(sessionId);
  const storedStep = stored.steps.find((st) => st.scene && effectiveScaffolds(st).hints.length > 0 && st.scene.answer.kind !== "none") as (Step & { scene: SceneSpec }) | undefined;
  expect(storedStep, `template ${onGrade[index].id} served with its scene step`).toBeTruthy();
  const wire = prepared.lesson as ClientLesson;
  const wireStep = wire.steps.find((st) => st.id === storedStep!.id)!;
  return { sessionId, stored, storedStep: storedStep!, wire, wireStep };
}

beforeAll(async () => {
  process.env[FLAG] = "true";
  process.env.PGLITE_DATA_DIR = path.join(os.tmpdir(), `aivo-c03v1-ladder-${Date.now()}-${Math.random().toString(36).slice(2)}`);
  const { getDb } = await import("../db/client");
  const { DEFAULT_TENANT_ID } = await import("../core/rbac");
  T = DEFAULT_TENANT_ID;
  actor = { id: LEARNER, role: "learner", tenantId: T };
  const db = await getDb();
  const s = await import("../db/schema");
  await db
    .insert(s.learners)
    .values({ id: LEARNER, tenantId: T, firstName: "Juno", lastName: "Probe", grade: "Grade 3", guardianIds: [] })
    .onConflictDoNothing();
  await db.insert(s.brainStates).values({ tenantId: T, learnerId: LEARNER, approvalStatus: "approved", masteryLevels: { math: 0.5 } });
  await db.insert(s.learnerBaselines).values({ tenantId: T, learnerId: LEARNER, score: 4, total: 5, responses: [] }).onConflictDoNothing();
  // Premium (active) so Echo — the tutor whose templates narrate their check — is unlocked for block B.
  await db
    .insert(s.learnerPlanAssignments)
    .values({ tenantId: T, learnerId: LEARNER, planId: "premium", status: "active", source: "c03-verify-probe" })
    .onConflictDoNothing();
  const { sealSession } = await import("../../lib/auth/cookie-crypto");
  currentCookie = await sealSession({ userId: LEARNER, role: "learner", tenantId: T });
}, 120_000);

describe("C03 probe (web-local): scene copy never precedes the answer and scene hint credit is server-owned", () => {
  it("hint_requested serves the stored scene nudge and records the level; a hint-free claim lands at half credit; the win arrives as the verdict's feedback", async () => {
    const { sessionId, storedStep, wire, wireStep } = await prepareNovaSceneWithNudge();
    const served = effectiveScaffolds(storedStep);
    const full = storedStep.masteryDelta ?? 8;

    // 1. Nothing on the wire states the copy — on this step or any step.
    for (const step of wire.steps) expect(copyLeaks(step), `wire step ${step.id}`).toEqual([]);
    for (const f of ["win", "nudge", "another"]) expect(f in (wireStep.scene as object), `scene.${f} on the wire`).toBe(false);
    for (const f of ["feedbackRight", "anotherWay", "hints"]) expect(f in wireStep, `${f} on the wire`).toBe(false);
    expect(wireStep.hintCount).toBe(served.hints.length);
    expect(wireStep.hasAnotherWay).toBe(Boolean(served.anotherWay));
    expect(storedStep.scene.nudge, "the stored scene authors a nudge").toBeTruthy();

    // 2. "I'm stuck" on the scene step: served from the STORED scene, recorded server-side.
    await walkTo(sessionId, storedStep.id, "c03v1-h");
    expect((await storedShell(sessionId)).state.hintLevel).toBe(0);
    const hint = await json(await postEvent(sessionId, { eventType: "hint_requested", stepId: storedStep.id, clientEventId: "c03v1-h-hint" }));
    expect(hint.status).toBe("success");
    expect(hint.data!.support).toEqual({ kind: "hint", text: served.hints[0] });
    expect(served.hints[0]).toBe(storedStep.scene.nudge);
    expect((await storedShell(sessionId)).state.hintLevel, "hint level recorded server-side").toBe(1);

    // 3. A correct answer claiming hintsUsed 0 → half credit; the win copy arrives only now.
    const right = (await json(await postAnswer(sessionId, { stepId: storedStep.id, response: correctAnswerFor(storedStep), hintsUsed: 0, inputMode: "tap", clientEventId: "c03v1-h-right" }))).data!;
    expect(right.result).toBe("correct");
    expect(right.masteryDelta, `half credit (server hint level 1), not the full ${full}`).toBe(Math.round(full * 0.5));
    expect(right.feedback).toBe(served.feedbackRight);
    expect(served.feedbackRight, "the scene's win is what the verdict carries").toBe(storedStep.feedbackRight ?? storedStep.scene.win);
    const { state } = await storedShell(sessionId);
    expect(state.outcomes.find((o) => o.stepId === storedStep.id)?.hintsUsed, "the durable outcome records the served rung").toBe(1);
    await abandon(sessionId);
  });

  it("wrong #1 reveals the stored nudge on the verdict and records the level; the retry earns half credit whatever the client claims", async () => {
    const { sessionId, storedStep, wireStep } = await prepareNovaSceneWithNudge();
    const served = effectiveScaffolds(storedStep);
    const full = storedStep.masteryDelta ?? 8;
    await walkTo(sessionId, storedStep.id, "c03v1-w");
    // The best a client can derive from the wire scene (no key → empty / wrong guess).
    const guess = correctSceneResponse(wireStep.scene as unknown as SceneSpec) as SceneResponse;
    const miss = (await json(await postAnswer(sessionId, { stepId: storedStep.id, response: { sceneResponse: guess }, hintsUsed: 0, inputMode: "tap", clientEventId: "c03v1-w-miss" }))).data!;
    expect(miss.result).toBe("incorrect");
    expect(miss.revealHint).toBe(served.hints[0]);
    expect(miss.reveal).toBeNull();
    expect((await storedShell(sessionId)).state.hintLevel).toBe(1);
    const right = (await json(await postAnswer(sessionId, { stepId: storedStep.id, response: correctAnswerFor(storedStep), hintsUsed: 0, inputMode: "tap", clientEventId: "c03v1-w-right" }))).data!;
    expect(right.result).toBe("correct");
    expect(right.masteryDelta).toBe(Math.round(full * 0.5));
    await abandon(sessionId);
  });

  it("another_way_requested serves the stored another-way and charges one rung; where none is authored it serves and charges nothing", async () => {
    const { sessionId, stored } = await prepareNovaSceneWithNudge();
    // A step in the served lesson that authors an another-way (ordinary or scene).
    const withAnother = stored.steps.find((st) => effectiveScaffolds(st).anotherWay && (st.choices?.some((c) => c.correct) || st.scene));
    expect(withAnother, "the served template authors an another-way on a graded step").toBeTruthy();
    const opening = stored.steps[0];
    expect(effectiveScaffolds(opening).anotherWay, `${opening.id} authors no another-way`).toBeUndefined();

    // Opening step: nothing to serve, nothing charged.
    const none = await json(await postEvent(sessionId, { eventType: "another_way_requested", stepId: opening.id, clientEventId: "c03v1-a-none" }));
    expect(none.status).toBe("success");
    expect(none.data!.support).toBeNull();
    expect((await storedShell(sessionId)).state.hintLevel).toBe(0);

    await walkTo(sessionId, withAnother!.id, "c03v1-a");
    const another = await json(await postEvent(sessionId, { eventType: "another_way_requested", stepId: withAnother!.id, clientEventId: "c03v1-a-another" }));
    expect(another.status).toBe("success");
    expect(another.data!.support).toEqual({ kind: "another_way", text: effectiveScaffolds(withAnother!).anotherWay });
    expect((await storedShell(sessionId)).state.hintLevel, "another way is one charged rung").toBe(1);
    const full = withAnother!.masteryDelta ?? (withAnother!.isCheck ? 12 : 8);
    const expected = Math.round(full * (withAnother!.noHintPenalty ? 1 : 0.5));
    const right = (await json(await postAnswer(sessionId, { stepId: withAnother!.id, response: correctAnswerFor(withAnother!), hintsUsed: 0, inputMode: "tap", clientEventId: "c03v1-a-right" }))).data!;
    expect(right.result).toBe("correct");
    expect(right.masteryDelta, "credit rests on the server-recorded rung, not the client's hintsUsed").toBe(expected);
    await abandon(sessionId);
  });
});

describe("C03 probe (web-local): the ~recheck of a narrated CHECK is guided practice", () => {
  it.each(["current", "saved reteach"])("Echo keeps narrated work out of solo mastery: %s", async (scenario) => {
    const { getDb } = await import("../db/client");
    const { prepareShellSession } = await import("../services/lesson-shell/store");
    const db = await getDb();
    // Echo's authored catalogue is all K-2 content; the B23/C2 grade guard
    // honestly refuses a grade-3 Echo serve, so this block's learner moves
    // to grade 2 (the nova block above genuinely needs grade 3).
    {
      const s = await import("../db/schema");
      const { eq } = await import("drizzle-orm");
      await db.update(s.learners).set({ grade: "Grade 2" }).where(eq(s.learners.id, LEARNER));
    }
    const prepared = await prepareShellSession(db, actor, { learnerId: LEARNER, tutorSlug: "echo", mode: "lesson", startFresh: true });
    expect(prepared.status, JSON.stringify(prepared)).toBe("ready");
    const sessionId = prepared.sessionId!;
    expect(prepared.explainer?.script, "explainer attached (flag on)").toBeTruthy();
    const worked = prepared.explainer!.script!.scenes.find((sc) => sc.kind === "worked_example");
    expect(worked?.narratedStepId, "the storyboard names the narrated step").toBeTruthy();
    const { lesson } = await storedShell(sessionId);
    const check = lesson.steps.find((st) => st.id === worked!.narratedStepId)!;
    expect(check, "narrated step is a lesson step").toBeTruthy();
    expect(check.isCheck, `${check.id}: the served Echo template narrates its CHECK`).toBe(true);
    const key = check.choices!.find((c) => c.correct)!;
    expect(worked!.cues.some((c) => c.text === `The answer: ${key.t}.`), "the check's key is narrated").toBe(true);
    // A06 still holds for the narrated step: no key, no copy on the wire.
    const wire = prepared.lesson!.steps.find((st) => st.id === check.id)!;
    expect((wire.choices ?? []).some((c) => "correct" in c)).toBe(false);
    expect(copyLeaks(wire)).toEqual([]);

    const done = await json(
      await postExplainerEvent(sessionId, {
        eventType: "explainer_completed",
        explainerId: prepared.explainer!.explainerId,
        payload: { watchedPct: 100, speedUsed: 1, captionsOn: true, surface: "web" },
        clientEventId: "c03v1-rc-done",
      }),
    );
    expect(done.status).toBe("success");

    await walkTo(sessionId, check.id, "c03v1-rc");
    const wrongIndex = check.choices!.findIndex((c) => !c.correct);
    expect(wrongIndex).toBeGreaterThanOrEqual(0);
    const response = { choiceIndex: wrongIndex };
    if (scenario === "current") {
      const attempt = await json(await postAnswer(sessionId, {
        stepId: check.id, response, hintsUsed: 0, inputMode: "tap", clientEventId: "c03v1-rc-m1",
      }));
      expect(attempt.data).toMatchObject({
        result: "accepted", practice: "guided", advance: true, masteryDelta: 0, starsDelta: 0,
        validity: "unscored", reasonCode: "tried", countsTowardMastery: false,
        reveal: null, revealHint: null, revealAnotherWay: null, replacementSteps: null,
      });
      const { state } = await storedShell(sessionId);
      expect(state.outcomes.find(o => o.stepId === check.id)).toMatchObject({
        result: "accepted", practice: "guided", masteryDelta: 0, starsDelta: 0,
        responseInterpretation: { status: "unscored", reason: "tried" },
      });
      expect(state.reteach?.entries ?? []).toHaveLength(0);
      await abandon(sessionId);
      return;
    }

    // Reproduce an older saved branch. New gentle attempts no longer enter
    // this branch, but resuming one must keep the narrated answer guided.
    const { applyAnswer, planContinuation } = await import("@aivo/lesson-shell/server");
    const { getShellSession, shellOf, saveShell } = await import("../services/lesson-shell/store");
    const saved = shellOf((await getShellSession(db, sessionId))!)!;
    const now = new Date();
    const applied = applyAnswer({
      state: { ...saved.state, attempts: 1, hintLevel: 1, hintsUsed: saved.state.hintsUsed + 1 },
      lesson, step: check, response, skillCode: lesson.skillCode, now,
      clientEventId: "saved-support", hintsUsedThisStep: 1,
      practice: { mode: "guided", reason: "worked_example_narrated" },
      outcome: { result: "support", advance: true, masteryDelta: 0, starsDelta: 0 },
    });
    const plan = planContinuation({ lesson, step: check, result: "support", state: applied.state, now });
    expect(plan?.kind).toBe("reteach");
    const recheckId = `${check.id}~recheck`;
    const steps = [...lesson.steps.slice(0, applied.state.stepIndex), ...plan!.steps];
    await saveShell(db, sessionId, { ...saved, lesson: { ...lesson, steps }, state: plan!.state });
    const { projectAnswerReplacements } = await import("../services/lesson-shell/answerPersistence");
    const replacements = projectAnswerReplacements(plan!.steps, saved.renderProfile, false);
    expect(replacements.some(s => s.id === recheckId)).toBe(true);
    for (const s of replacements) expect(copyLeaks(s), `replacement ${s.id}`).toEqual([]);

    // The reteach sequence: re-model, guided rep, then the recheck — hint-free, correct.
    const { lesson: branched } = await storedShell(sessionId);
    const recheck = branched.steps.find((st) => st.id === recheckId)!;
    expect(recheck.choices, "the recheck is the same keyed item").toEqual(check.choices);
    for (const step of branched.steps.slice(applied.state.stepIndex)) {
      const r = (await json(await postAnswer(sessionId, { stepId: step.id, response: correctAnswerFor(step), hintsUsed: 0, inputMode: "tap", clientEventId: `c03v1-rc-${step.id}` }))).data!;
      expect(r.advance, `${step.id} advances`).toBe(true);
      if (step.id === recheckId) break;
    }

    const { state } = await storedShell(sessionId);
    const checkOutcome = state.outcomes.find((o) => o.stepId === check.id)!;
    expect(checkOutcome.practice, "the narrated check's own (support) outcome is guided").toBe("guided");
    const recheckOutcome = state.outcomes.find((o) => o.stepId === recheckId)!;
    expect(recheckOutcome.result).toBe("correct");
    expect(recheckOutcome.hintsUsed).toBe(0);
    expect(recheckOutcome.practice, "the recheck of the narrated check is guided practice, never fresh independent mastery").toBe("guided");
    const rehearsal = state.outcomes.find((o) => o.stepId === `${check.id}~reteach-guided`);
    if (rehearsal) expect(rehearsal.practice).toBe("guided");
    const ledger = state.reteach?.entries.find((e) => e.recheckStepId === recheckId);
    expect(ledger?.passed).toBe(true);
    expect(ledger?.practice, "the reteach ledger records the pass WITH the worked example's support").toBe("guided");

    // Every graded outcome on this lesson is on the narrated item: nothing is solo.
    const completed = await json(await postComplete(sessionId));
    expect(completed.status, JSON.stringify(completed)).toBe("success");
    const summary = completed.data!.summary as Record<string, any>;
    expect(summary.independent.solo).toBe(0);
    expect(summary.independent.supported).toBeGreaterThanOrEqual(2);
    expect((summary.scaffoldsUsed ?? []).some((sc: { name: string }) => sc.name === "worked_example")).toBe(true);
    // The persisted summary's ledger line never claims an independent pass of the narrated item.
    expect(summary.flagsUsed).toContain("Missed a check, was retaught another way, then passed it with the worked example's support");
    expect(summary.flagsUsed).not.toContain("Missed a check, was retaught another way, then passed it independently");
  }, 120_000);
});
