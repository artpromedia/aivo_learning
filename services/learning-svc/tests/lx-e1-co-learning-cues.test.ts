/**
 * E1 cue derivation (pure). Cues come from the step the learner is actually
 * on; answer-bearing text is flagged; options reflect what the step can
 * honestly offer and the co-learning status. A science step and a
 * mathematics step go through the same functions.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildCoachView, contentReviewOf, deriveCue, deriveLookFor, deriveOptions, revealsAnswer } from "../src/services/co-learning/cues.js";
import { buildDebrief } from "../src/services/co-learning/debrief.js";
import { offscreenTemplateFor } from "../src/services/co-learning/offscreen-templates.js";

const teach: any = { id: "t1", stage: "learn", kind: "teach", prompt: "Cells have parts.", chunks: ["A cell wall is a stiff outer layer in plant cells."], hints: [] };
const scienceMcq: any = {
  id: "q1",
  stage: "practice",
  kind: "mcq",
  prompt: "Which part does an animal cell NOT have?",
  hints: ["Think about what keeps a plant standing up.", "It is the cell wall."],
  choices: [{ t: "cell wall", correct: true }, { t: "membrane" }, { t: "nucleus" }],
};
const mathOrder: any = {
  id: "m2",
  stage: "practice",
  kind: "order",
  prompt: "Put the numbers from smallest to largest.",
  hints: [],
  items: [{ t: "12" }, { t: "3" }, { t: "7" }],
  answer: [1, 2, 0],
};
const lesson: any = {
  title: "x",
  objective: "Compare plant and animal cells",
  why: "So you can explain how living things are built.",
  already: [],
  byEnd: "y",
  skillCode: "MS-LS1-2",
  steps: [{ id: "w", stage: "ready", kind: "welcome", prompt: "", hints: [] }, teach, scienceMcq, mathOrder, { id: "r", stage: "reflect", kind: "reflect", prompt: "", hints: [] }],
  nextUp: "z",
  homeworkTie: null,
};

test("first authored hint is the cue; a hint naming the answer is answer-bearing", () => {
  assert.deepEqual(deriveCue(lesson, scienceMcq), { text: "Think about what keeps a plant standing up.", source: "authored_hint", answerBearing: false });
  assert.equal(revealsAnswer(scienceMcq, scienceMcq.hints[1]), true);
});

test("without hints the cue falls back to the teach chunk, then a generic line", () => {
  const cue = deriveCue(lesson, mathOrder);
  assert.equal(cue.source, "teach_chunk");
  const bare = { ...lesson, steps: [lesson.steps[0], mathOrder, lesson.steps[4]] };
  assert.equal(deriveCue(bare, mathOrder).source, "generic_policy");
  assert.equal(deriveCue(bare, mathOrder).answerBearing, false);
});

test("look-for names the answer for choice and order items and says so", () => {
  assert.deepEqual(deriveLookFor(scienceMcq), { text: 'The answer is "cell wall". Listen for the reason they give, not just the pick.', answerBearing: true });
  assert.deepEqual(deriveLookFor(mathOrder), { text: "The right order is: 3 → 7 → 12.", answerBearing: true });
  assert.equal(deriveLookFor(teach)!.answerBearing, false);
});

test("options follow the step and the status", () => {
  const active = deriveOptions({ step: mathOrder, lesson, status: "active", supportConfigured: false });
  const byAction = Object.fromEntries(active.map((o) => [o.action, o]));
  assert.equal(byAction.offer_hint!.available, false);
  assert.equal(byAction.offer_hint!.unavailableReason, "no_hint_authored");
  assert.equal(byAction.request_human_support!.unavailableReason, "support_unavailable");
  assert.equal(byAction.hand_back!.available, true);
  const paused = Object.fromEntries(deriveOptions({ step: scienceMcq, lesson, status: "paused", supportConfigured: true }).map((o) => [o.action, o]));
  assert.equal(paused.take_break!.unavailableReason, "already_on_break");
  assert.equal(paused.resume_coaching!.available, true);
  assert.equal(paused.offer_hint!.unavailableReason, "not_coaching");
});

test("content review is never overstated", () => {
  assert.equal(contentReviewOf({ contentSource: "authored", isConceptBundle: true }), "draft_pending_review");
  assert.equal(contentReviewOf({ contentSource: "authored", isConceptBundle: false }), "reviewed");
  assert.equal(contentReviewOf({ contentSource: null, isConceptBundle: false }), "unknown");
});

test("coach view marks a fresh check after exposure", () => {
  const state: any = { stepIndex: 2, outcomes: [], adaptive: { planVersion: 1, exposedItemIds: [] } };
  const view = buildCoachView({
    sessionId: "s",
    status: "active",
    version: 3,
    lessonSessionId: "l",
    lessonShell: { lesson, state },
    contentSource: "authored",
    languages: { instruction: "en", ui: "en" },
    adultRole: "guardian",
    itemEffect: "exposed",
    supportConfigured: true,
  });
  assert.equal(view.currentStep!.stepId, "q1");
  assert.equal(view.freshCheckRequired, true);
  assert.equal(view.goal.objective, "Compare plant and animal cells");
});

test("debrief: helped items are supported, a fresh item ahead is the next check, subjects pick their own follow-up", () => {
  const joinedAt = new Date("2026-10-20T10:00:00Z");
  const state: any = {
    stepIndex: 3,
    outcomes: [{ stepId: "q1", kind: "mcq", result: "correct", hintsUsed: 0, practice: "guided", practiceReason: "adult_co_learning", answeredAt: "2026-10-20T10:05:00Z" }],
    adaptive: { exposedItemIds: [] },
  };
  const d = buildDebrief({
    sessionId: "s",
    lesson,
    state,
    windowStart: joinedAt,
    events: [{ kind: "action", stepId: "q1", itemRootId: "q1", itemEffect: "assisted", helpGiven: ["gave_hint"], observation: null, createdAt: joinedAt }],
    followUp: null,
    nextReviewAt: null,
  });
  assert.deepEqual(d.demonstrated, [{ stepId: "q1", independent: false }]);
  assert.deepEqual(d.neededSupport, [{ stepId: "q1", effect: "assisted", help: ["gave_hint"] }]);
  assert.equal(d.nextCheck.kind, "fresh_item_in_lesson");
  assert.equal(offscreenTemplateFor("Science").subjectFamily, "science");
  assert.equal(offscreenTemplateFor("Math").subjectFamily, "math");
  assert.equal(offscreenTemplateFor("Music").subjectFamily, "general");
});
