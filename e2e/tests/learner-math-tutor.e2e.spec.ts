import { test, expect } from "@playwright/test";
import { authHeaders, expectOk, LEARNER_ID } from "../utils/session";

/**
 * Scenario A — the Nova math lesson, end to end (design handoff specs/05 §3).
 *
 * Learner starts a structured lesson, the server scores every answer (hint
 * ladder included), completion persists, and the parent dashboard read
 * returns the one-payload session summary.
 */

type Step = {
  id: string;
  kind: string;
  stage: string;
  choices?: Array<{ t: string; correct?: boolean }>;
  answer?: number[];
  micSeed?: string;
};

function responseFor(step: Step): Record<string, unknown> {
  if (step.kind === "order") return { order: step.answer ?? [] };
  if (step.kind === "speak") return { transcript: step.micSeed ?? "I think the pieces are bigger" };
  if (step.choices?.length) {
    const correct = step.choices.findIndex((c) => c.correct);
    return { choiceIndex: correct >= 0 ? correct : 0 };
  }
  return { acknowledged: true };
}

test("Nova: structured lesson start → scored answers → completion → parent summary", async ({ request }) => {
  // 1–2. Learner opens the math tutor: a real lesson session is prepared.
  const prep = await expectOk<{ status: string; sessionId: string; lesson: { title: string; steps: Step[] } }>(
    await request.post("/api/lesson-shell/prepare", {
      headers: authHeaders("learner"),
      data: { learnerId: LEARNER_ID, tutorSlug: "nova", startFresh: true },
    }),
  );
  expect(prep.status).toBe("ready");
  const { sessionId, lesson } = prep;

  // 3–9. Objective/warm-up/mini-lesson/guided/practice all arrive as steps;
  // the learner answers each one and the SERVER returns the verdict.
  let sawFeedback = false;
  let completed = false;
  for (let i = 0; i < lesson.steps.length; i++) {
    const step = lesson.steps[i];
    const verdict = await expectOk<{
      result: string; feedback: string; advance: boolean; completed: boolean;
      stars: number; masteryEst: number;
    }>(
      await request.post(`/api/lesson-shell/${sessionId}/answer`, {
        headers: authHeaders("learner"),
        data: {
          stepId: step.id,
          response: responseFor(step),
          hintsUsed: 0,
          inputMode: "tap",
          clientEventId: `e2e-nova-${sessionId}-${step.id}`,
        },
      }),
    );
    expect(["correct", "accepted", "support"]).toContain(verdict.result);
    expect(verdict.advance).toBe(true);
    if (verdict.feedback.length > 0) sawFeedback = true;
    if (verdict.completed) {
      completed = true;
      break;
    }
  }
  expect(sawFeedback).toBe(true);
  expect(completed).toBe(true);

  // 10–11. Completion is a checked write that returns the summary payload.
  const done = await expectOk<{ status: string; summary: { lesson: string; completed: boolean; masteryTo: number; masteryFrom: number; stars: number } }>(
    await request.post(`/api/lesson-shell/${sessionId}/complete`, {
      headers: authHeaders("learner"),
      data: {},
    }),
  );
  expect(done.status).toBe("COMPLETED");
  expect(done.summary.completed).toBe(true);
  expect(done.summary.lesson).toBe(lesson.title);
  expect(done.summary.masteryTo).toBeGreaterThanOrEqual(done.summary.masteryFrom);
  expect(done.summary.stars).toBeGreaterThan(0);

  // 12. The parent dashboard read returns the same summary (fresh, not stale).
  const summaries = await expectOk<Array<{ sessionId: string; tutorSlug: string; summary: { lesson: string } }>>(
    await request.get(`/api/lesson-shell/summaries/${LEARNER_ID}`, { headers: authHeaders("parent") }),
  );
  const mine = summaries.find((s) => s.sessionId === sessionId);
  expect(mine, "parent dashboard must receive the completed session summary").toBeTruthy();
  expect(mine!.tutorSlug).toBe("nova");
});

test("wrong answer #1 reveals a hint and blocks advance; retry then succeeds", async ({ request }) => {
  const prep = await expectOk<{ sessionId: string; lesson: { steps: Step[] } }>(
    await request.post("/api/lesson-shell/prepare", {
      headers: authHeaders("learner"),
      data: { learnerId: LEARNER_ID, tutorSlug: "nova", startFresh: true },
    }),
  );
  const { sessionId, lesson } = prep;

  // Walk to the first scored mcq with a wrong option.
  for (const step of lesson.steps) {
    const correctIdx = step.choices?.findIndex((c) => c.correct) ?? -1;
    const wrongIdx = step.choices?.findIndex((c) => !c.correct) ?? -1;
    const isScoredChoice = correctIdx >= 0 && wrongIdx >= 0 && (step.kind === "mcq" || step.kind === "guided");
    if (!isScoredChoice) {
      await expectOk(
        await request.post(`/api/lesson-shell/${sessionId}/answer`, {
          headers: authHeaders("learner"),
          data: { stepId: step.id, response: responseFor(step), hintsUsed: 0, inputMode: "tap", clientEventId: `e2e-ladder-${sessionId}-${step.id}` },
        }),
      );
      continue;
    }

    const wrong = await expectOk<{ result: string; advance: boolean; revealHint: string | null; feedback: string }>(
      await request.post(`/api/lesson-shell/${sessionId}/answer`, {
        headers: authHeaders("learner"),
        data: { stepId: step.id, response: { choiceIndex: wrongIdx }, hintsUsed: 0, inputMode: "tap", clientEventId: `e2e-wrong-${sessionId}-${step.id}` },
      }),
    );
    expect(wrong.result).toBe("incorrect");
    expect(wrong.advance).toBe(false);
    expect(wrong.revealHint, "wrong #1 auto-reveals hint 1").toBeTruthy();
    // Struggle is soft: no harsh failure language.
    expect(wrong.feedback).not.toMatch(/wrong|fail|incorrect/i);

    const retry = await expectOk<{ result: string; advance: boolean; masteryDelta: number }>(
      await request.post(`/api/lesson-shell/${sessionId}/answer`, {
        headers: authHeaders("learner"),
        data: { stepId: step.id, response: { choiceIndex: correctIdx }, hintsUsed: 1, inputMode: "tap", clientEventId: `e2e-retry-${sessionId}-${step.id}` },
      }),
    );
    expect(retry.result).toBe("correct");
    expect(retry.advance).toBe(true);
    return; // ladder proven
  }
  throw new Error("no scored choice step found in the lesson");
});

test("exit saves a resumable session; prepare offers resume; keep-going restores the step", async ({ request }) => {
  const prep = await expectOk<{ sessionId: string; lesson: { steps: Step[] } }>(
    await request.post("/api/lesson-shell/prepare", {
      headers: authHeaders("learner"),
      data: { learnerId: LEARNER_ID, tutorSlug: "sage", startFresh: true },
    }),
  );
  const { sessionId, lesson } = prep;

  for (let i = 0; i < 2; i++) {
    await expectOk(
      await request.post(`/api/lesson-shell/${sessionId}/answer`, {
        headers: authHeaders("learner"),
        data: { stepId: lesson.steps[i].id, response: responseFor(lesson.steps[i]), hintsUsed: 0, inputMode: "tap", clientEventId: `e2e-res-${sessionId}-${i}` },
      }),
    );
  }
  await expectOk(
    await request.post(`/api/lesson-shell/${sessionId}/pause`, { headers: authHeaders("learner"), data: {} }),
  );

  const offer = await expectOk<{ status: string; resume: { sessionId: string; stepIndex: number } }>(
    await request.post("/api/lesson-shell/prepare", {
      headers: authHeaders("learner"),
      data: { learnerId: LEARNER_ID, tutorSlug: "sage" },
    }),
  );
  expect(offer.status).toBe("resume");
  expect(offer.resume.sessionId).toBe(sessionId);
  expect(offer.resume.stepIndex).toBe(2);

  const resumed = await expectOk<{ status: string; sessionId: string; stepIndex: number }>(
    await request.post("/api/lesson-shell/prepare", {
      headers: authHeaders("learner"),
      data: { learnerId: LEARNER_ID, tutorSlug: "sage", resumeSessionId: sessionId },
    }),
  );
  expect(resumed.status).toBe("ready");
  expect(resumed.sessionId).toBe(sessionId);
  expect(resumed.stepIndex).toBe(2);

  // Leave no dangling in-progress session for other specs.
  await expectOk(
    await request.post(`/api/lesson-shell/${sessionId}/abandon`, { headers: authHeaders("learner"), data: {} }),
  );
});
