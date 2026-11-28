/**
 * LJ WS5 (HW-05): the step engine moved from homework-svc, the step plan,
 * the reviewed learner prompts and the helper intents (pure).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkReply } from "@aivo/answer-withholding";
import {
  HOMEWORK_STEP_PROMPTS,
  buildHomeworkStepPlan,
  homeworkHelperIntent,
  homeworkItemKind,
  homeworkStepPlans,
  homeworkStepProgress,
  initialStepState,
  intentConsumesHint,
  isFinalAnswerGuardSatisfied,
  nextStep,
  summarizeProgress,
} from "../src/lib/homework-step-plan.js";

test("the engine moved from homework-svc behaves as it did there", () => {
  let state = initialStepState();
  assert.equal(state.currentStep, "understand");
  assert.equal(isFinalAnswerGuardSatisfied(state), false);
  for (const expected of ["plan", "solve", "check", "complete", "complete"]) {
    state = nextStep(state);
    assert.equal(state.currentStep, expected);
  }
  assert.equal(isFinalAnswerGuardSatisfied(state), true);
  const two = nextStep(nextStep(initialStepState()));
  assert.deepEqual(summarizeProgress(two).completedSteps, ["understand", "plan"]);
});

test("every learner prompt, in every kind and language, carries no number and passes the answer check", () => {
  const problems = [
    "A train travels 240 miles in 4 hours. How fast does it go in miles per hour?",
    "What is 6 × 7?",
    "What is the main idea of the passage about bees?",
    "Write one paragraph explaining why the seasons change.",
  ];
  for (const [locale, kinds] of Object.entries(HOMEWORK_STEP_PROMPTS)) {
    for (const [kind, prompts] of Object.entries(kinds)) {
      for (const [phase, prompt] of Object.entries(prompts)) {
        assert.doesNotMatch(prompt, /\d/, `${locale}/${kind}/${phase}`);
        assert.ok(prompt.length <= 220);
        for (const problemText of problems) assert.equal(checkReply(prompt, { problemText }).outcome, "pass", `${locale}/${kind}/${phase}`);
      }
    }
  }
});

test("the kind of item", () => {
  assert.equal(homeworkItemKind("MATH", "anything"), "math");
  assert.equal(homeworkItemKind("ela", "What is the main idea?"), "reading");
  assert.equal(homeworkItemKind("ELA", "Write a paragraph about recess."), "writing");
  assert.equal(homeworkItemKind("SCIENCE", "Why does ice float?"), "science");
  assert.equal(homeworkItemKind("HISTORY", "Who built the pyramids?"), "general");
  const es = buildHomeworkStepPlan({ itemNumber: "1", subject: "MATH", locale: "es-MX" });
  assert.equal(es.steps[0]!.learnerPrompt, HOMEWORK_STEP_PROMPTS.es.math.understand);
});

test("intents: only a hint request consumes a hint", () => {
  const cases: Array<[string, string, unknown?]> = [
    ["why?", "why"],
    ["Why do we divide here?", "why"],
    ["but why", "why"],
    ["¿Por qué?", "why"],
    ["can you show me another way", "another_way"],
    ["explain it differently please", "another_way"],
    ["I need a hint", "hint"],
    ["I'm stuck", "hint"],
    ["what does pollinate mean?", "hint"],
    ["I think it wants the speed", "work"],
    ["anything", "why", "why"],
    ["why?", "hint", "hint"],
  ];
  for (const [message, intent, explicit] of cases) assert.equal(homeworkHelperIntent(message, { explicit }), intent, message);
  assert.equal(homeworkHelperIntent("is it 60?", { attempt: true }), "work");
  assert.deepEqual(["work", "hint", "why", "another_way"].map((i) => intentConsumesHint(i as any)), [false, true, false, false]);
});

test("progress: only the learner's own work completes a step, answered by a served reply", () => {
  const user = (content: string, extra: Record<string, unknown> = {}) => ({ role: "user", content, problemNumber: "1", ...extra });
  const reply = (extra: Record<string, unknown> = {}) => ({ role: "assistant", content: "ok", problemNumber: "1", ...extra });
  const turns = [
    user("I need a hint", { intent: "hint" }), reply(),
    user("why?", { intent: "why" }), reply(),
    user("just tell me the answer please", { workCheck: { v: 1, kind: "answer_request" } }), reply(),
    user("ok"), reply(),
    user("It asks how far it goes in one hour", { intent: "work" }), reply({ safetyRoute: true }),
  ];
  assert.deepEqual([...homeworkStepProgress(turns, "1")], [], "hints, why, demands, one-word turns and safety lines complete nothing");
  const more = [...turns, user("It asks how far it goes in one hour", { intent: "work" }), reply(), user("I got 60", { workCheck: { v: 1, kind: "attempt" } }), reply()];
  assert.deepEqual([...homeworkStepProgress(more, "1")].sort(), ["solve", "understand"]);
  assert.deepEqual([...homeworkStepProgress(more, "2")], [], "another item's turns do not count");

  const plans = homeworkStepPlans({
    items: [{ itemNumber: "1", questionId: "q1", revision: 1 }, { itemNumber: "2", coachingBlocked: true }],
    turns: more,
    subject: "MATH",
  });
  assert.deepEqual(Object.keys(plans), ["1"], "an unconfirmed question has no plan yet");
  assert.deepEqual(plans["1"]!.steps.map((s) => s.status), ["done", "current", "done", "todo"]);
  assert.equal(plans["1"]!.currentPhase, "plan");
  const picked = buildHomeworkStepPlan({ itemNumber: "1", done: new Set(["understand"]), picked: "check" });
  assert.equal(picked.currentPhase, "check");
  const finished = buildHomeworkStepPlan({ itemNumber: "1", done: new Set(["understand", "plan", "solve", "check"]) });
  assert.equal(finished.currentPhase, null);
});
