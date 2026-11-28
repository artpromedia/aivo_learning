/**
 * S5 — sketch, ink and spoken studio work is never left at "waiting for an
 * adult" with nothing to do: a sketch with a subject checker is scored on its
 * description, and unscored work gets a typed revision prompt.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { scoreStudioStep, studioVerdict } from "../src/services/lesson-studio-work.js";
import { STUDIO_HOST_KEY_CONTRACT, type StudioHostKey } from "../src/services/lesson-studio-plan.js";
import { studioCheckStatusFor } from "@aivo/lesson-studio";

type Input = Parameters<typeof studioVerdict>[0];

const studioOf = (tool: string) =>
  ({ id: "s1", tool, goal: "Explain unit fractions", feedback: "Look again at your work.", options: [{ id: "o1", label: "Your answer" }] }) as unknown as Parameters<typeof scoreStudioStep>[0];

const emptyWork = { selected: [], ordered: [], quantities: {}, recordedCounts: false, fields: {}, strokes: [], cells: {}, description: "", observation: "", support: "none" };
const workOf = (patch: Record<string, unknown>) => ({ ...emptyWork, ...patch }) as unknown as Input["work"];

function verdict(tool: string, work: Input["work"], inputMode?: string, key: StudioHostKey | null = null) {
  const studio = studioOf(tool);
  return studioVerdict({
    step: {
      delivery: { occurrenceId: "occ-1", generationId: "gen-1", studio, presentation: { inputModes: ["type", "ink", "dictate"] } } as unknown as Input["step"]["delivery"],
      stepIndex: 0,
      evidence: "checkpoint" as Input["step"]["evidence"],
      lessonSessionId: "sess-1",
      planVersion: 1,
    },
    work,
    ledger: { revision: 1, savedAt: null, sessionDigest: null, workDigest: "w1", hintUsed: false, checked: null, first: null, attempts: 0 } as unknown as Input["ledger"],
    attemptKey: "a1",
    hintUsed: false,
    ...(inputMode ? { inputMode: inputMode as Input["inputMode"] } : {}),
    callerIsLearner: true,
    key,
    definition: null,
    rubricId: "rubric-1",
    now: "2026-11-27T12:00:00.000Z",
  });
}

test("a sketch with a subject checker is scored on its description", () => {
  const key: StudioHostKey = { contract: STUDIO_HOST_KEY_CONTRACT, subject: { kind: "math_equivalence", accept: ["1/4"] } };
  const met = scoreStudioStep(studioOf("sketch"), workOf({ description: "1/4", strokes: [[{ x: 0, y: 0 }]] }), key, null);
  assert.deepEqual([met.scorer, met.scorer && met.outcome], ["subject-checker/1", "met"]);
  assert.equal(scoreStudioStep(studioOf("sketch"), workOf({ strokes: [[{ x: 0, y: 0 }]] }), key, null).scorer, null);
});

test("a sketch with no description asks the learner to explain it", () => {
  const v = verdict("sketch", workOf({ strokes: [[{ x: 0.1, y: 0.1 }, { x: 0.5, y: 0.5 }]] }));
  assert.equal(v.check.status, "revise");
  assert.equal(v.check.subject?.misconception, "sketch_unexplained");
  assert.match(v.check.message, /what your sketch shows/);
});

test("ink with no readable words and a too-short spoken answer ask for a revision", () => {
  const ink = verdict("compose", workOf({ fields: { o1: "" }, strokes: [[{ x: 0.1, y: 0.1 }]] }), "ink");
  if (ink.attempt) {
    assert.equal(ink.check.status, "revise");
    assert.equal(ink.check.subject?.misconception, "ink_unreadable");
  }
  const speak = verdict("compose", workOf({ fields: { o1: "four" } }), "dictate");
  assert.equal(speak.check.status, "revise");
  assert.equal(speak.check.subject?.misconception, "spoken_answer_too_short");
});

test("complete unscored work waits for review with a prompt to strengthen it", () => {
  const speak = verdict("compose", workOf({ fields: { o1: "one fourth because four equal parts" } }), "dictate");
  assert.equal(speak.check.status, "review");
  assert.equal(speak.receipt.reasonCode, "adult_review_pending");
  assert.match(speak.check.subject?.revisionPrompt ?? "", /You can still change it/);
});

test("typed compose work with no subject key asks for more when it is too short", () => {
  const typed = verdict("compose", workOf({ fields: { o1: "four" } }));
  assert.equal(typed.check.status, "review");
  assert.equal(typed.check.subject?.misconception, "answer_too_short");
  assert.match(typed.check.message, /give your answer and one reason/);
});

test("no constructed-work step dead-ends on adult_review_pending without a prompt", () => {
  const cases: Array<[string, Input["work"], string | undefined]> = [
    ["compose", workOf({ fields: { o1: "one fourth because there are four equal parts" } }), undefined],
    ["compose", workOf({ fields: { o1: "one fourth because there are four equal parts" } }), "type"],
    ["compose", workOf({ fields: { o1: "one fourth of the bar" }, strokes: [[{ x: 0.1, y: 0.1 }]] }), "ink"],
    ["compose", workOf({ fields: { o1: "one fourth because four equal parts" } }), "dictate"],
    ["sketch", workOf({ description: "the bar has four equal parts and one is shaded", strokes: [[{ x: 0.1, y: 0.1 }]] }), undefined],
  ];
  for (const [tool, work, mode] of cases) {
    const v = verdict(tool, work, mode);
    if (!v.attempt) continue;
    if (v.receipt.reasonCode !== "adult_review_pending") continue;
    assert.ok((v.check.subject?.revisionPrompt ?? "").length > 0, `${tool}/${mode ?? "default"} has no revision prompt`);
    assert.ok(v.check.message.length > 0, `${tool}/${mode ?? "default"} has no message`);
  }
});

test("every constructed-work check status agrees with its receipt, so the /check document parses", () => {
  const cases: Array<[string, Input["work"], string | undefined]> = [
    ["sketch", workOf({ strokes: [[{ x: 0.1, y: 0.1 }]] }), undefined],
    ["sketch", workOf({ description: "parts", strokes: [[{ x: 0.1, y: 0.1 }]] }), undefined],
    ["compose", workOf({ fields: { o1: "" }, strokes: [[{ x: 0.1, y: 0.1 }]] }), "ink"],
    ["compose", workOf({ fields: { o1: "four" } }), "dictate"],
    ["compose", workOf({ fields: { o1: "four" } }), undefined],
    ["compose", workOf({ fields: { o1: "one fourth because four equal parts" } }), "type"],
  ];
  for (const [tool, work, mode] of cases) {
    const v = verdict(tool, work, mode);
    if (!v.attempt) continue;
    assert.equal(v.check.status, studioCheckStatusFor(v.receipt), `${tool}/${mode ?? "default"}`);
    if (v.check.status === "revise") assert.equal(v.receipt.reasonCode, "revision_requested");
  }
});
