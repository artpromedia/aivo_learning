import { test, expect } from "@playwright/test";
import { authHeaders, expectOk, LEARNER_ID } from "../utils/session";

/**
 * Scenario D — homework mode (design handoff specs/02 §Homework).
 *
 * Homework is NOT a 15th tutor: intake detects the subject and opens the
 * subject tutor's shell in homework mode, guided by the guardrail policy
 * ("we do the thinking together"), and the completed session reaches the
 * adult dashboards like any other lesson.
 */

test("intake detects the subject deterministically (chip beats keywords beats fallback)", async ({ request }) => {
  const math = await expectOk<{ tutorSlug: string; confidence: string; banner: string }>(
    await request.post("/api/lesson-shell/homework/intake", {
      headers: authHeaders("learner"),
      data: { learnerId: LEARNER_ID, text: "Circle the bigger fraction: 1/3 or 1/4" },
    }),
  );
  expect(math.tutorSlug).toBe("nova");
  expect(math.confidence).toBe("keyword");
  // Raw banner has no "Found it:" prefix — the client i18n template adds it.
  expect(math.banner).toContain("matches");

  const chip = await expectOk<{ tutorSlug: string; confidence: string }>(
    await request.post("/api/lesson-shell/homework/intake", {
      headers: authHeaders("learner"),
      data: { learnerId: LEARNER_ID, subject: "reading" },
    }),
  );
  expect(chip.tutorSlug).toBe("sage");
  expect(chip.confidence).toBe("chip");

  const unknown = await expectOk<{ tutorSlug: string; confidence: string }>(
    await request.post("/api/lesson-shell/homework/intake", {
      headers: authHeaders("learner"),
      data: { learnerId: LEARNER_ID, text: "??" },
    }),
  );
  expect(unknown.tutorSlug).toBe("compass");
  expect(unknown.confidence).toBe("fallback");
});

test("homework mode: intake-first shell with guardrails, guided flow, dashboard summary", async ({ request }) => {
  // Intake routed to Nova; open Nova's shell in homework mode.
  const prep = await expectOk<{
    status: string;
    sessionId: string;
    lesson: { title: string; why: string; homeworkTie: string | null; steps: Array<{ id: string; kind: string; stage: string; choices?: Array<{ correct?: boolean }> }> };
  }>(
    await request.post("/api/lesson-shell/prepare", {
      headers: authHeaders("learner"),
      data: { learnerId: LEARNER_ID, tutorSlug: "nova", mode: "homework", startFresh: true },
    }),
  );
  expect(prep.status).toBe("ready");

  // The homework desk frame: intake replaces welcome; the promise is the
  // guardrail ("I won't do it for you"); the flow asks understanding first.
  expect(prep.lesson.steps[0].kind).toBe("intake");
  expect(prep.lesson.why).toMatch(/won.t do it for you/i);
  const prompts = prep.lesson.steps.map((s: any) => s.prompt ?? "").join(" ");
  expect(prompts).toMatch(/asking/i); // "what is the problem ASKING you to do?"

  // Play it through: the learner does the solving, step by step.
  let completed = false;
  for (const step of prep.lesson.steps) {
    const correct = step.choices?.findIndex((c) => c.correct) ?? -1;
    const verdict = await expectOk<{ completed: boolean; advance: boolean }>(
      await request.post(`/api/lesson-shell/${prep.sessionId}/answer`, {
        headers: authHeaders("learner"),
        data: {
          stepId: step.id,
          response: correct >= 0 ? { choiceIndex: correct } : { acknowledged: true },
          hintsUsed: 0,
          inputMode: "tap",
          clientEventId: `e2e-hw-${prep.sessionId}-${step.id}`,
        },
      }),
    );
    expect(verdict.advance).toBe(true);
    if (verdict.completed) {
      completed = true;
      break;
    }
  }
  expect(completed).toBe(true);

  const done = await expectOk<{ summary: { homeworkTie: string | null; tutorSlug: string } }>(
    await request.post(`/api/lesson-shell/${prep.sessionId}/complete`, {
      headers: authHeaders("learner"),
      data: {},
    }),
  );
  // The summary tells adults what homework was practiced.
  expect(done.summary.homeworkTie).toBeTruthy();

  // Teacher dashboard sees the homework session summary.
  const summaries = await expectOk<Array<{ sessionId: string }>>(
    await request.get(`/api/lesson-shell/summaries/${LEARNER_ID}`, { headers: authHeaders("teacher") }),
  );
  expect(summaries.some((s) => s.sessionId === prep.sessionId)).toBe(true);
});
