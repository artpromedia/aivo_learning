import { test, expect } from "@playwright/test";
import { authHeaders, expectOk, LEARNER_ID } from "../utils/session";
import { stepAnswerer, submitStep, wireStepKeyLeaks, type AnswerVerdict, type LessonStep as Step } from "../utils/steps";

/**
 * Scenario A — the Nova math lesson, end to end (design handoff specs/05 §3).
 *
 * Learner starts a structured lesson, the server scores every answer (hint
 * ladder included), completion persists, and the parent dashboard read
 * returns the one-payload session summary.
 *
 * Answers come from `stepAnswerer` (utils/steps.ts): the server-held key
 * through the gated fixture when the run is keyed, else the wire-derived
 * fallback that scores honestly and follows the ladder. The wire lesson
 * itself carries no key (A06), asserted below.
 */

const learner = () => authHeaders("learner");
type ReadyLesson = { status: string; sessionId: string; stepIndex: number; lesson: { title: string; steps: Step[] } };

test("Nova: structured lesson start → scored answers → completion → parent summary", async ({ request }) => {
  test.setTimeout(180_000); // Cold local runs compile prepare, answer, pause, complete and summary.
  // 1–2. Learner opens the math tutor: a real lesson session is prepared.
  const prep = await expectOk<ReadyLesson>(
    await request.post("/api/lesson-shell/prepare", {
      headers: learner(),
      data: { learnerId: LEARNER_ID, tutorSlug: "nova", startFresh: true },
    }),
  );
  expect(prep.status).toBe("ready");
  const { sessionId } = prep;

  // 3–9. Objective/warm-up/mini-lesson/guided/practice all arrive as steps;
  // the learner answers each one and the SERVER returns the verdict.
  const answerer = await stepAnswerer(request, sessionId);
  let { lesson, stepIndex } = prep;
  let resumed = false;
  let sawFeedback = false;
  let completed = false;
  for (const step of prep.lesson.steps) {
    expect(wireStepKeyLeaks(step), `wire step ${step.id} must not carry an answer key`).toEqual([]);
  }
  for (let submitted = 0; submitted < lesson.steps.length; submitted++) {
    const step = lesson.steps[stepIndex];
    expect(step, `the lesson contains the server-selected step at index ${stepIndex}`).toBeDefined();
    const verdict = await submitStep(request, sessionId, step, answerer, {
      headers: learner(),
      clientEventId: `e2e-nova-${sessionId}-${step.id}`,
    });
    expect(["correct", "accepted", "support"]).toContain(verdict.result);
    expect(verdict.advance).toBe(true);
    if (verdict.feedback.length > 0) sawFeedback = true;
    if (verdict.completed) {
      completed = true;
      break;
    }
    // The support ladder can replace the remaining plan during an unkeyed
    // walk. Use the continuation returned with this verdict before advancing.
    if (verdict.replacementSteps) {
      for (const replacement of verdict.replacementSteps) {
        expect(wireStepKeyLeaks(replacement), `replacement step ${replacement.id} must not carry an answer key`).toEqual([]);
      }
      lesson = { ...lesson, steps: [...lesson.steps.slice(0, stepIndex + 1), ...verdict.replacementSteps] };
    }
    const next = verdict.nextStepIndex;
    if (typeof next !== "number" || next <= stepIndex || next >= lesson.steps.length) {
      throw new Error(`Nova did not return a playable next step after ${step.id}: ${next}`);
    }
    stepIndex = next;
    if (!resumed) {
      await expectOk(await request.post(`/api/lesson-shell/${sessionId}/pause`, { headers: learner(), data: {} }));
      const ready = await expectOk<ReadyLesson>(
        await request.post("/api/lesson-shell/prepare", {
          headers: learner(),
          data: { learnerId: LEARNER_ID, tutorSlug: "nova", resumeSessionId: sessionId },
        }),
      );
      expect(ready).toMatchObject({ status: "ready", sessionId, stepIndex });
      // Resume can rematerialize the lesson. Continue with the returned steps.
      ({ lesson, stepIndex } = ready);
      for (const step of lesson.steps) {
        expect(wireStepKeyLeaks(step), `resumed wire step ${step.id} must not carry an answer key`).toEqual([]);
      }
      resumed = true;
    }
  }
  expect(resumed).toBe(true);
  expect(sawFeedback).toBe(true);
  expect(completed).toBe(true);

  // 10–11. Completion is a checked write that returns the summary payload.
  const done = await expectOk<{ status: string; summary: { lesson: string; completed: boolean; masteryTo: number; masteryFrom: number; stars: number } }>(
    await request.post(`/api/lesson-shell/${sessionId}/complete`, {
      headers: learner(),
      data: {},
    }),
  );
  expect(done.status).toBe("COMPLETED");
  expect(done.summary.completed).toBe(true);
  expect(done.summary.lesson).toBe(lesson.title);
  expect(done.summary.masteryTo).toBeGreaterThanOrEqual(done.summary.masteryFrom);
  // Stars are earned by correct answers only, and a correct answer needs the
  // server-held key (never on the wire since A06). Keyed runs prove it; an
  // unkeyed run walked the solve-together ladder instead and earns none.
  if (answerer.keyed) expect(done.summary.stars).toBeGreaterThan(0);

  // 12. The parent dashboard read returns the same summary (fresh, not stale).
  const summaries = await expectOk<Array<{ sessionId: string; tutorSlug: string; summary: { lesson: string } }>>(
    await request.get(`/api/lesson-shell/summaries/${LEARNER_ID}`, { headers: authHeaders("parent") }),
  );
  const mine = summaries.find((s) => s.sessionId === sessionId);
  expect(mine, "parent dashboard must receive the completed session summary").toBeTruthy();
  expect(mine!.tutorSlug).toBe("nova");
});

/**
 * Walk a fresh Nova session to its first scored choice step, answering the
 * steps before it honestly. Resolves with the indexes the ladder tests need,
 * which exist ONLY through the keyed fixture: the wire choices carry no key.
 */
async function walkToScoredChoice(request: Parameters<typeof stepAnswerer>[0], sessionId: string, steps: Step[]) {
  const answerer = await stepAnswerer(request, sessionId);
  test.skip(
    !answerer.keyed,
    "needs the keyed fixture (WEB_TEST_MODE=1 + FIXTURE_AUTH_TOKEN): a known-wrong and a known-right choice are server-held since A06",
  );
  for (const step of steps) {
    const key = await answerer.responseFor(step);
    const correctIdx = typeof key.choiceIndex === "number" ? key.choiceIndex : -1;
    const wrongIdx = (step.choices ?? []).findIndex((_, i) => i !== correctIdx);
    const isScoredChoice = !step.scene && correctIdx >= 0 && wrongIdx >= 0 && (step.kind === "mcq" || step.kind === "guided");
    if (isScoredChoice) return { step, correctIdx, wrongIdx };
    await submitStep(request, sessionId, step, answerer, {
      headers: learner(),
      clientEventId: `e2e-ladder-${sessionId}-${step.id}`,
    });
  }
  throw new Error("no scored choice step found in the lesson");
}

async function abandon(request: Parameters<typeof stepAnswerer>[0], sessionId: string) {
  // Leave no dangling in-progress session for other specs.
  await expectOk(await request.post(`/api/lesson-shell/${sessionId}/abandon`, { headers: learner(), data: {} }));
}

test("wrong answer #1 reveals a hint and blocks advance; retry then succeeds", async ({ request }) => {
  const prep = await expectOk<{ sessionId: string; lesson: { steps: Step[] } }>(
    await request.post("/api/lesson-shell/prepare", {
      headers: learner(),
      data: { learnerId: LEARNER_ID, tutorSlug: "nova", startFresh: true },
    }),
  );
  const { sessionId, lesson } = prep;
  const { step, correctIdx, wrongIdx } = await walkToScoredChoice(request, sessionId, lesson.steps);

  const wrong = await expectOk<AnswerVerdict>(
    await request.post(`/api/lesson-shell/${sessionId}/answer`, {
      headers: learner(),
      data: { stepId: step.id, response: { choiceIndex: wrongIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: `e2e-wrong-${sessionId}-${step.id}` },
    }),
  );
  expect(wrong.result).toBe("incorrect");
  expect(wrong.advance).toBe(false);
  expect(wrong.revealHint, "wrong #1 auto-reveals hint 1").toBeTruthy();
  // Struggle is soft: no harsh failure language.
  expect(wrong.feedback).not.toMatch(/wrong|fail|incorrect/i);
  // Wrong #1 never reveals the answer.
  expect(wrong.reveal ?? null).toBeNull();

  const retry = await expectOk<AnswerVerdict>(
    await request.post(`/api/lesson-shell/${sessionId}/answer`, {
      headers: learner(),
      data: { stepId: step.id, response: { choiceIndex: correctIdx }, hintsUsed: 1, inputMode: "tap", clientEventId: `e2e-retry-${sessionId}-${step.id}` },
    }),
  );
  expect(retry.result).toBe("correct");
  expect(retry.advance).toBe(true);
  expect(retry.reveal ?? null).toBeNull();
  await abandon(request, sessionId);
});

test("wrong answer #2 → solve-together carries the server reveal, the wire never did", async ({ request }) => {
  const prep = await expectOk<{ sessionId: string; lesson: { steps: Step[] } }>(
    await request.post("/api/lesson-shell/prepare", {
      headers: learner(),
      data: { learnerId: LEARNER_ID, tutorSlug: "nova", startFresh: true },
    }),
  );
  const { sessionId, lesson } = prep;
  const { step, correctIdx, wrongIdx } = await walkToScoredChoice(request, sessionId, lesson.steps);
  expect((step.choices ?? []).every((c) => c.correct === undefined), "the wire step carries no key").toBe(true);

  const wrong = await expectOk<AnswerVerdict>(
    await request.post(`/api/lesson-shell/${sessionId}/answer`, {
      headers: learner(),
      data: { stepId: step.id, response: { choiceIndex: wrongIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: `e2e-w1-${sessionId}-${step.id}` },
    }),
  );
  expect(wrong.result).toBe("incorrect");
  expect(wrong.reveal ?? null).toBeNull();

  const support = await expectOk<AnswerVerdict>(
    await request.post(`/api/lesson-shell/${sessionId}/answer`, {
      headers: learner(),
      data: { stepId: step.id, response: { choiceIndex: wrongIdx }, hintsUsed: 1, inputMode: "tap", clientEventId: `e2e-w2-${sessionId}-${step.id}` },
    }),
  );
  expect(support.result).toBe("support");
  expect(support.advance).toBe(true);
  // The ONLY channel through which a renderer learns the right answer.
  expect(support.reveal?.choiceIndexes).toContain(correctIdx);
  expect(support.reveal?.choiceIndexes).not.toContain(wrongIdx);
  await abandon(request, sessionId);
});

test("exit saves a resumable session; prepare offers resume; keep-going restores the step", async ({ request }) => {
  const prep = await expectOk<{ sessionId: string; lesson: { steps: Step[] } }>(
    await request.post("/api/lesson-shell/prepare", {
      headers: learner(),
      data: { learnerId: LEARNER_ID, tutorSlug: "sage", startFresh: true },
    }),
  );
  const { sessionId, lesson } = prep;
  const answerer = await stepAnswerer(request, sessionId);

  for (let i = 0; i < 2; i++) {
    await submitStep(request, sessionId, lesson.steps[i], answerer, {
      headers: learner(),
      clientEventId: `e2e-res-${sessionId}-${i}`,
    });
  }
  await expectOk(
    await request.post(`/api/lesson-shell/${sessionId}/pause`, { headers: learner(), data: {} }),
  );

  const offer = await expectOk<{ status: string; resume: { sessionId: string; stepIndex: number } }>(
    await request.post("/api/lesson-shell/prepare", {
      headers: learner(),
      data: { learnerId: LEARNER_ID, tutorSlug: "sage" },
    }),
  );
  expect(offer.status).toBe("resume");
  expect(offer.resume.sessionId).toBe(sessionId);
  expect(offer.resume.stepIndex).toBe(2);

  const resumed = await expectOk<{ status: string; sessionId: string; stepIndex: number; lesson: { steps: Step[] } }>(
    await request.post("/api/lesson-shell/prepare", {
      headers: learner(),
      data: { learnerId: LEARNER_ID, tutorSlug: "sage", resumeSessionId: sessionId },
    }),
  );
  expect(resumed.status).toBe("ready");
  expect(resumed.sessionId).toBe(sessionId);
  expect(resumed.stepIndex).toBe(2);
  // The resumed wire lesson is projected exactly like a fresh one (A06).
  for (const step of resumed.lesson.steps) {
    expect(wireStepKeyLeaks(step), `resumed wire step ${step.id} must not carry an answer key`).toEqual([]);
  }

  await abandon(request, sessionId);
});
