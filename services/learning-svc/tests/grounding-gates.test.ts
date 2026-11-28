/**
 * Deterministic grounding gates (Workstream 8) — pure unit tests, no DB/
 * network. Mirrors the house style of tests/lesson-script-generator.test.ts
 * and stageplan-validator.test.ts.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Lesson } from "@aivo/lesson-shell";
import {
  extractCitedSourceChunks,
  extractModelDeclaredTarget,
  hasHardFailure,
  runAnswerKeyArithmeticGate,
  runAnswerKeyStructureGate,
  runExactTargetGate,
  runGroundingGates,
  runReadabilityGate,
  runSourceIntegrityGate,
} from "../src/services/grounding-gates.js";

function lessonWith(overrides: Partial<Lesson> = {}): Lesson {
  return {
    title: "Fair Shares",
    objective: "Compare fractions with unlike denominators.",
    why: "Sharing fairly uses fractions.",
    already: ["You can split things in half."],
    byEnd: "By the end you'll compare two fractions.",
    skillCode: "4.NF.2",
    steps: [
      { id: "s1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
      {
        id: "s2",
        stage: "practice",
        kind: "mcq",
        prompt: "What is 7 + 5?",
        choices: [{ t: "12", correct: true }, { t: "11" }],
        hints: [],
      },
      { id: "s3", stage: "reflect", kind: "reflect", prompt: "What did you learn?", hints: [] },
    ],
    nextUp: "Next we add fractions.",
    homeworkTie: null,
    ...overrides,
  } as Lesson;
}

// ---------------------------------------------------------------------------
// exact-target
// ---------------------------------------------------------------------------

test("exact-target: pass when served skillCode equals the pinned target", () => {
  const v = runExactTargetGate({ target: { skillCode: "4.NF.2" }, servedSkillCode: "4.NF.2" });
  assert.equal(v.verdict, "pass");
  assert.equal(v.validatorKey, "exact-target");
});

test("exact-target: fail when served skillCode diverges from the pinned target", () => {
  const v = runExactTargetGate({ target: { skillCode: "4.NF.2" }, servedSkillCode: "5.NF.1" });
  assert.equal(v.verdict, "fail");
  assert.match(v.note, /does not equal the pinned request target/);
});

test("exact-target: fail when the model's OWN declared skillCode disagrees with the pin, even though the served artifact was force-pinned (ai-svc's prompt asks the model to echo skillCode verbatim, so this is a real signal)", () => {
  const v = runExactTargetGate({
    target: { skillCode: "4.NF.2" },
    servedSkillCode: "4.NF.2", // force-pinned by validateGeneratedTemplate
    declaredByModel: { skillCode: "6.RP.3" }, // but the model thought it taught something else
  });
  assert.equal(v.verdict, "fail");
  assert.match(v.note, /model-declared target/);
});

test("exact-target: fail when the model's OWN declared standardCode disagrees with the pin", () => {
  const v = runExactTargetGate({
    target: { skillCode: "4.NF.2" },
    servedSkillCode: "4.NF.2",
    declaredByModel: { standardCode: "6.RP.3" },
  });
  assert.equal(v.verdict, "fail");
});

test("exact-target: no declaration at all is simply nothing to cross-check, never a failure", () => {
  const v = runExactTargetGate({
    target: { skillCode: "4.NF.2" },
    servedSkillCode: "4.NF.2",
  });
  assert.equal(v.verdict, "pass");
});

// ---------------------------------------------------------------------------
// answer-key-structure
// ---------------------------------------------------------------------------

test("answer-key-structure: pass for a well-formed mcq + order lesson", () => {
  const lesson = lessonWith({
    steps: [
      { id: "s1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
      {
        id: "s2", stage: "practice", kind: "mcq", prompt: "Which is bigger?",
        choices: [{ t: "1/2", correct: true }, { t: "1/4" }], hints: [],
      },
      {
        id: "s3", stage: "practice", kind: "order",
        items: [{ t: "first" }, { t: "second" }, { t: "third" }],
        answer: [0, 1, 2],
        prompt: "Put them in order", hints: [],
      },
      { id: "s4", stage: "reflect", kind: "reflect", prompt: "Reflect", hints: [] },
    ],
  });
  const v = runAnswerKeyStructureGate(lesson);
  assert.equal(v.verdict, "pass");
});

test("answer-key-structure: fail when an mcq step has zero correct choices", () => {
  const lesson = lessonWith({
    steps: [
      { id: "s1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
      { id: "s2", stage: "practice", kind: "mcq", prompt: "p", choices: [{ t: "a" }, { t: "b" }], hints: [] },
      { id: "s3", stage: "reflect", kind: "reflect", prompt: "r", hints: [] },
    ],
  });
  const v = runAnswerKeyStructureGate(lesson);
  assert.equal(v.verdict, "fail");
  assert.match(v.note, /0 correct choice/);
});

test("answer-key-structure: fail when an mcq step has TWO correct choices", () => {
  const lesson = lessonWith({
    steps: [
      { id: "s1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
      {
        id: "s2", stage: "practice", kind: "mcq", prompt: "p",
        choices: [{ t: "a", correct: true }, { t: "b", correct: true }], hints: [],
      },
      { id: "s3", stage: "reflect", kind: "reflect", prompt: "r", hints: [] },
    ],
  });
  const v = runAnswerKeyStructureGate(lesson);
  assert.equal(v.verdict, "fail");
  assert.match(v.note, /2 correct choice/);
});

test("answer-key-structure: fail when a distractor's text duplicates the correct choice", () => {
  const lesson = lessonWith({
    steps: [
      { id: "s1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
      {
        id: "s2", stage: "practice", kind: "mcq", prompt: "p",
        choices: [{ t: "12", correct: true }, { t: "12" }], hints: [],
      },
      { id: "s3", stage: "reflect", kind: "reflect", prompt: "r", hints: [] },
    ],
  });
  const v = runAnswerKeyStructureGate(lesson);
  assert.equal(v.verdict, "fail");
  assert.match(v.note, /duplicates the correct choice/);
});

test("answer-key-structure: fail when an order step's answer is not a permutation of its items", () => {
  const lesson = lessonWith({
    steps: [
      { id: "s1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
      {
        id: "s2", stage: "practice", kind: "order", prompt: "p",
        items: [{ t: "a" }, { t: "b" }], answer: [0, 0], hints: [],
      },
      { id: "s3", stage: "reflect", kind: "reflect", prompt: "r", hints: [] },
    ],
  });
  const v = runAnswerKeyStructureGate(lesson);
  assert.equal(v.verdict, "fail");
  assert.match(v.note, /not a valid permutation/);
});

test("answer-key-structure: a scene-backed order step (Pixel code plans) is not checked for items/answer", () => {
  const lesson = lessonWith({
    steps: [
      { id: "s1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
      {
        id: "s2", stage: "practice", kind: "mcq", prompt: "p",
        choices: [{ t: "a", correct: true }, { t: "b" }], hints: [],
      },
      // order step with no items/answer but a scene attached — structurally
      // exempt (evaluated by the scene's own deterministic answer rule).
      { id: "s3", stage: "practice", kind: "order", prompt: "p", scene: {} as never, hints: [] },
      { id: "s4", stage: "reflect", kind: "reflect", prompt: "r", hints: [] },
    ],
  });
  const v = runAnswerKeyStructureGate(lesson);
  assert.equal(v.verdict, "pass");
});

// ---------------------------------------------------------------------------
// answer-key-arithmetic
// ---------------------------------------------------------------------------

test("answer-key-arithmetic: pass when the computed expression matches the correct choice", () => {
  const lesson = lessonWith(); // "What is 7 + 5?" -> 12, correct choice "12"
  const v = runAnswerKeyArithmeticGate(lesson);
  assert.equal(v.verdict, "pass");
  assert.match(v.note, /s2/);
});

test("answer-key-arithmetic: fail when the computed expression does NOT match a wrong declared key", () => {
  const lesson = lessonWith({
    steps: [
      { id: "s1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
      {
        id: "s2", stage: "practice", kind: "mcq", prompt: "What is 7 + 5?",
        choices: [{ t: "13", correct: true }, { t: "11" }], hints: [],
      },
      { id: "s3", stage: "reflect", kind: "reflect", prompt: "r", hints: [] },
    ],
  });
  const v = runAnswerKeyArithmeticGate(lesson);
  assert.equal(v.verdict, "fail");
  assert.match(v.note, /computes to 12, but the correct choice states 13/);
});

test("answer-key-arithmetic: not-run when nothing in the lesson is computable (never a fake pass)", () => {
  const lesson = lessonWith({
    steps: [
      { id: "s1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
      {
        id: "s2", stage: "practice", kind: "mcq", prompt: "Which fraction is bigger?",
        choices: [{ t: "1/2", correct: true }, { t: "1/4" }], hints: [],
      },
      { id: "s3", stage: "reflect", kind: "reflect", prompt: "r", hints: [] },
    ],
  });
  const v = runAnswerKeyArithmeticGate(lesson);
  assert.equal(v.verdict, "not-run");
  assert.match(v.note, /heuristic net/);
});

test("answer-key-arithmetic: handles parentheses and multiplication/division", () => {
  const lesson = lessonWith({
    steps: [
      { id: "s1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
      {
        id: "s2", stage: "practice", kind: "mcq", prompt: "What is (2 + 3) * 4?",
        choices: [{ t: "20", correct: true }, { t: "14" }], hints: [],
      },
      { id: "s3", stage: "reflect", kind: "reflect", prompt: "r", hints: [] },
    ],
  });
  const v = runAnswerKeyArithmeticGate(lesson);
  assert.equal(v.verdict, "pass");
});

test("answer-key-arithmetic: division by zero in the prompt never crashes; reports not-run", () => {
  const lesson = lessonWith({
    steps: [
      { id: "s1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
      {
        id: "s2", stage: "practice", kind: "mcq", prompt: "What is 5 / 0?",
        choices: [{ t: "0", correct: true }, { t: "5" }], hints: [],
      },
      { id: "s3", stage: "reflect", kind: "reflect", prompt: "r", hints: [] },
    ],
  });
  assert.doesNotThrow(() => runAnswerKeyArithmeticGate(lesson));
  const v = runAnswerKeyArithmeticGate(lesson);
  assert.equal(v.verdict, "not-run");
});

// ---------------------------------------------------------------------------
// readability-heuristic (soft)
// ---------------------------------------------------------------------------

test("readability: not-run without a requested demand band", () => {
  const v = runReadabilityGate(lessonWith(), null);
  assert.equal(v.verdict, "not-run");
});

test("readability: note self-describes as a heuristic, not a linguistic review", () => {
  const v = runReadabilityGate(lessonWith(), "4");
  assert.notEqual(v.verdict, "not-run");
  assert.match(v.note, /heuristic/i);
  assert.match(v.note, /not a linguistic review/i);
});

test("WS2.5: readability-heuristic is a HARD gate for generated content", () => {
  const failing = { validatorKey: "readability-heuristic", version: "x", verdict: "fail" as const, note: "n" };
  assert.equal(hasHardFailure([failing]), true);

  // Unsupported locale marks not-run (never auto-certified).
  const unsupported = runReadabilityGate(lessonWith(), "4", "ja");
  assert.equal(unsupported.verdict, "not-run");
  assert.match(unsupported.note, /not_run/i);
});

// ---------------------------------------------------------------------------
// source-integrity
// ---------------------------------------------------------------------------

test("source-integrity: not-run when no sources were pinned to the request", () => {
  const v = runSourceIntegrityGate({ pinnedSources: [], citedSourceChunkIds: [] });
  assert.equal(v.verdict, "not-run");
});

test("source-integrity: not-run when sources were pinned but the artifact cited none", () => {
  const v = runSourceIntegrityGate({
    pinnedSources: [{ sourceId: "chunk-1", contentHash: "sha256:aa" }],
    citedSourceChunkIds: [],
  });
  assert.equal(v.verdict, "not-run");
});

test("source-integrity: pass when every citation matches a pinned chunk + digest", () => {
  const v = runSourceIntegrityGate({
    pinnedSources: [{ sourceId: "chunk-1", contentHash: "sha256:aa" }],
    citedSourceChunkIds: [{ sourceId: "chunk-1", contentHash: "sha256:aa" }],
  });
  assert.equal(v.verdict, "pass");
});

test("source-integrity: fail when a citation references a chunk id outside the pinned list", () => {
  const v = runSourceIntegrityGate({
    pinnedSources: [{ sourceId: "chunk-1", contentHash: "sha256:aa" }],
    citedSourceChunkIds: [{ sourceId: "chunk-2", contentHash: "sha256:aa" }],
  });
  assert.equal(v.verdict, "fail");
  assert.match(v.note, /is not in the pinned request's source list/);
});

test("source-integrity: fail on a digest mismatch for an otherwise-known chunk", () => {
  const v = runSourceIntegrityGate({
    pinnedSources: [{ sourceId: "chunk-1", contentHash: "sha256:aa" }],
    citedSourceChunkIds: [{ sourceId: "chunk-1", contentHash: "sha256:bb" }],
  });
  assert.equal(v.verdict, "fail");
  assert.match(v.note, /digest mismatch/);
});

// ---------------------------------------------------------------------------
// orchestration + extraction helpers
// ---------------------------------------------------------------------------

test("runGroundingGates: hardFailure is false when every hard gate passes/not-runs, even if readability fails", () => {
  const lesson = lessonWith({
    steps: [
      { id: "s1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
      {
        // BX03 item 6: the scored step carries the scaffold rungs — the
        // scaffold-rungs gate is HARD, so this fixture must satisfy it for
        // the soft-readability assertion below to isolate readability.
        id: "s2", stage: "practice", kind: "mcq", prompt: "Which fraction is bigger?",
        simplePrompt: "Which is bigger?",
        choices: [{ t: "1/2", correct: true }, { t: "1/4" }], hints: ["Compare the parts."],
      },
      // C9: a reflection with nothing to press is now a HARD failure, so
      // this fixture's reflection carries explicit unscored choices.
      { id: "s3", stage: "reflect", kind: "reflect", prompt: "r", choices: [{ t: "It was fine" }, { t: "I want more practice" }], hints: [] },
    ],
  });
  const { verdicts, hardFailure } = runGroundingGates({
    lesson,
    target: { skillCode: "4.NF.2" },
    servedSkillCode: "4.NF.2",
    requestedReadingDemand: "4",
    pinnedSources: [],
    citedSourceChunkIds: [],
  });
  assert.equal(hardFailure, false);
  const readability = verdicts.find((v) => v.validatorKey === "readability-heuristic")!;
  assert.equal(readability.verdict, "pass");

  // WS2.5: Off-level prose at a strict Kindergarten delivery band is now a HARD block.
  const complexLesson = lessonWith({
    steps: [
      { id: "s1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
      {
        id: "s2",
        stage: "practice",
        kind: "mcq",
        prompt:
          "Evaluate the proportional relationship systematically across multifaceted denominators to determine which fractional representation exhibits a strictly greater magnitude.",
        simplePrompt: "Which is bigger?",
        choices: [{ t: "1/2", correct: true }, { t: "1/4" }],
        hints: ["Compare the parts."],
      },
      { id: "s3", stage: "reflect", kind: "reflect", prompt: "r", choices: [{ t: "Fine" }, { t: "More" }], hints: [] },
    ],
  });
  const blocked = runGroundingGates({
    lesson: complexLesson,
    target: { skillCode: "4.NF.2" },
    servedSkillCode: "4.NF.2",
    requestedReadingDemand: "K",
    pinnedSources: [],
    citedSourceChunkIds: [],
  });
  assert.equal(blocked.hardFailure, true);
  assert.equal(
    blocked.verdicts.find((v) => v.validatorKey === "readability-heuristic")?.verdict,
    "fail",
  );
});

test("runGroundingGates: hardFailure true when the answer key is objectively wrong", () => {
  const lesson = lessonWith({
    steps: [
      { id: "s1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
      {
        id: "s2", stage: "practice", kind: "mcq", prompt: "What is 7 + 5?",
        choices: [{ t: "13", correct: true }, { t: "11" }], hints: [],
      },
      { id: "s3", stage: "reflect", kind: "reflect", prompt: "r", hints: [] },
    ],
  });
  const { hardFailure } = runGroundingGates({
    lesson,
    target: { skillCode: "4.NF.2" },
    servedSkillCode: "4.NF.2",
    pinnedSources: [],
    citedSourceChunkIds: [],
  });
  assert.equal(hardFailure, true);
});

test("extractModelDeclaredTarget: reads lesson.skillCode or top-level skillCode; null when absent", () => {
  assert.deepEqual(extractModelDeclaredTarget({ lesson: { skillCode: "6.RP.3" } }), {
    skillCode: "6.RP.3",
    standardCode: undefined,
  });
  assert.deepEqual(extractModelDeclaredTarget({ skillCode: "6.RP.3" }), {
    skillCode: "6.RP.3",
    standardCode: undefined,
  });
  assert.equal(extractModelDeclaredTarget({ lesson: { title: "x" } }), null);
  assert.equal(extractModelDeclaredTarget(null), null);
});

test("extractCitedSourceChunks: reads string ids and object citations; [] when absent", () => {
  assert.deepEqual(extractCitedSourceChunks({ sourceChunkIds: ["a", "b"] }), [
    { sourceId: "a" },
    { sourceId: "b" },
  ]);
  assert.deepEqual(extractCitedSourceChunks({ citations: [{ sourceId: "a", contentHash: "sha256:aa" }] }), [
    { sourceId: "a", contentHash: "sha256:aa" },
  ]);
  assert.deepEqual(extractCitedSourceChunks({ lesson: { title: "x" } }), []);
  assert.deepEqual(extractCitedSourceChunks(null), []);
});
