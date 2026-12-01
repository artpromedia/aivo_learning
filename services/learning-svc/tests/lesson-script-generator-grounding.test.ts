/**
 * Workstream 8 — deterministic grounding gates WIRED into
 * resolveLeveledTemplate (the real generation path's single assembly
 * point, lesson-script-generator.ts). Same injectable-store/generate
 * pattern as tests/lesson-script-generator.test.ts, so these run without a
 * database — the fake store's `saved` array captures EXACTLY the payload
 * dbScriptStore.save() would insert into generated_lesson_scripts, which
 * is the faithful, deterministic proof of "receipt persisted with real
 * pins + verdicts" the task requires.
 */
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  resolveLeveledTemplate,
  LESSON_PROMPT_VERSION,
  MODEL_POLICY_VERSION,
  type LeveledCell,
  type ScriptStore,
  scriptGroundingKey,
} from "../src/services/lesson-script-generator.js";
import type { GroundingReceipt } from "../src/services/grounding-receipt.js";
import { stubLessonFor, withStub } from "./helpers/c9-stub-lesson.js";

const CELL: LeveledCell = {
  tutorSlug: "nova",
  subject: "Mathematics",
  skillCode: "4.NF.2",
  topic: "Comparing fractions",
  gradeTarget: "4",
  deliveryLevel: "2",
  functioningLevel: "STANDARD",
  difficultyBand: "below_grade",
  locale: "en",
  accessPlanClass: "standard",
  brainContext: { learner_id: "L1", tenant_id: "T1" },
  readingDemand: "4",
};

const LOG = { warn: () => {}, info: () => {} };

// C9: a STUB GENERATION (canned content, no model) of CELL's own
// generated-activity plan, with its warm-up question (steps[1], a keyed
// choose-answer step) replaced by a computable arithmetic item so the
// arithmetic gate has something to compute. CELL is a standard-access plan,
// so the keyed step carries the 3-choice floor (plus its `reduced` pair) the
// LS4 participation gate requires of keyed steps. It declares no skillCode:
// validateGeneratedTemplate force-pins it to the cell's target regardless
// of what (if anything) a real model echoes — the common case is a model
// that declares no target id of its own.
const ARITHMETIC_LESSON = withStub(stubLessonFor(CELL), (lesson) => {
  delete lesson.skillCode;
  Object.assign(lesson.steps[1]!, {
    prompt: "What is 7 + 5?",
    simplePrompt: "7 + 5 = ?",
    choices: [{ t: "12", correct: true }, { t: "11" }, { t: "13" }],
    reduced: [0, 1],
    hints: ["Count on from 7."],
  });
});

function makeStore(overrides: Partial<ScriptStore> = {}) {
  const saved: unknown[] = [];
  const store: ScriptStore = {
    loadActive: async () => null,
    save: async (_cell, row) => {
      saved.push(row);
      return { id: "00000000-0000-0000-0000-00000000abcd" };
    },
    ...overrides,
  };
  return { store, saved };
}

function makeGenerate(content: unknown, opts: { passed?: boolean } = {}) {
  const calls: unknown[] = [];
  const generate = (async (params: unknown) => {
    calls.push(params);
    return {
      content: typeof content === "string" ? content : JSON.stringify(content),
      model: "fake-model",
      promptTokens: 10,
      completionTokens: 100,
      qualityScore: 0.9,
      qualityGatePassed: opts.passed ?? true,
      qualityGateLog: { safety: { pass: true } },
    };
  }) as never;
  return { generate, calls };
}

beforeEach(() => {
  process.env.AIVO_LESSON_SCRIPT_MODE = "llm_preferred";
  delete process.env.AIVO_FEATURE_GENERATED_LESSONS;
});

test("grounding pass: a correct generated script serves + carries a receipt with real pins and every verdict", async () => {
  const { store, saved } = makeStore();
  const { generate } = makeGenerate(ARITHMETIC_LESSON);
  const result = await resolveLeveledTemplate(store, CELL, LOG, generate);
  assert.equal(result.outcome, "generated");
  if (result.outcome !== "generated") return;

  const receipt = result.groundingReceipt as GroundingReceipt;
  assert.equal(receipt.hardFailure, false);
  assert.equal(receipt.skillRefs[0], "4.NF.2", "real pinned target, not a placeholder");
  assert.equal(receipt.gradeTarget, "4");
  assert.equal(receipt.readingDemand, "4");
  assert.equal(receipt.promptVersion, LESSON_PROMPT_VERSION);
  assert.equal(receipt.policyVersion, MODEL_POLICY_VERSION);
  assert.equal(receipt.modelVersion, "fake-model");
  assert.equal(receipt.servedArtifactHash, result.contentHash);
  assert.equal(receipt.origin, "generated");

  const verdictByKey = Object.fromEntries(receipt.validatorVerdicts.map((v) => [v.validatorKey, v.verdict]));
  assert.equal(verdictByKey["exact-target"], "pass");
  assert.equal(verdictByKey["answer-key-structure"], "pass");
  assert.equal(verdictByKey["answer-key-arithmetic"], "pass");
  assert.equal(verdictByKey["source-integrity"], "not-run", "no chunk-level source retrieval was pinned to this cell");
  assert.ok("readability-heuristic" in verdictByKey);

  // The receipt persisted is EXACTLY what a real dbScriptStore.save() call
  // would insert — the fake store's `saved` array captures the true
  // production payload.
  assert.equal(saved.length, 1);
  const persisted = saved[0] as { qualityLog: { groundingReceipt: GroundingReceipt } };
  assert.deepEqual(persisted.qualityLog.groundingReceipt, receipt);
});

test("answer-key gate: a wrong answer key BLOCKS the serve (grounding_gate_failed), nothing cached", async () => {
  const wrongKey = JSON.parse(JSON.stringify(ARITHMETIC_LESSON));
  wrongKey.steps[1].choices = [{ t: "13", correct: true }, { t: "11" }, { t: "12" }]; // 7+5=12, not 13
  const { store, saved } = makeStore();
  const { generate } = makeGenerate(wrongKey);
  const result = await resolveLeveledTemplate(store, CELL, LOG, generate);
  assert.equal(result.outcome, "failed");
  if (result.outcome !== "failed") return;
  assert.equal(result.reason, "grounding_gate_failed");
  assert.match(result.detail ?? "", /answer-key-arithmetic/);
  assert.equal(saved.length, 0, "a wrong answer key must never reach the cache");
});

test("answer-key gate: TWO correct choices BLOCKS the serve (the shared @aivo/lesson-shell schema only enforces 'at least one'; this gate enforces 'exactly one')", async () => {
  const twoCorrect = JSON.parse(JSON.stringify(ARITHMETIC_LESSON));
  twoCorrect.steps[1].choices = [{ t: "12", correct: true }, { t: "11", correct: true }, { t: "13" }];
  const { store, saved } = makeStore();
  const { generate } = makeGenerate(twoCorrect);
  const result = await resolveLeveledTemplate(store, CELL, LOG, generate);
  assert.equal(result.outcome, "failed");
  if (result.outcome !== "failed") return;
  assert.equal(result.reason, "grounding_gate_failed");
  assert.match(result.detail ?? "", /answer-key-structure/);
  assert.equal(saved.length, 0);
});

test("answer-key gate: ZERO correct choices is caught upstream by @aivo/lesson-shell's own schema (schema_invalid) — this gate chain's blocking is not the only line of defense", async () => {
  const noCorrect = JSON.parse(JSON.stringify(ARITHMETIC_LESSON));
  noCorrect.steps[1].choices = [{ t: "12" }, { t: "11" }, { t: "13" }];
  const { store, saved } = makeStore();
  const { generate } = makeGenerate(noCorrect);
  const result = await resolveLeveledTemplate(store, CELL, LOG, generate);
  assert.equal(result.outcome, "failed");
  if (result.outcome !== "failed") return;
  assert.equal(result.reason, "schema_invalid");
  assert.equal(saved.length, 0);
});

test("answer-key gate: a non-computable scored step serves fine, with the arithmetic verdict honestly not-run", async () => {
  const fractionLesson = JSON.parse(JSON.stringify(ARITHMETIC_LESSON));
  fractionLesson.steps[1].prompt = "Which is bigger: 1/2 or 1/4?";
  fractionLesson.steps[1].choices = [{ t: "1/2", correct: true }, { t: "1/4" }, { t: "1/8" }];
  const { store } = makeStore();
  const { generate } = makeGenerate(fractionLesson);
  const result = await resolveLeveledTemplate(store, CELL, LOG, generate);
  assert.equal(result.outcome, "generated");
  if (result.outcome !== "generated") return;
  const verdict = result.groundingReceipt.validatorVerdicts.find((v) => v.validatorKey === "answer-key-arithmetic")!;
  assert.equal(verdict.verdict, "not-run");
  assert.match(verdict.note, /heuristic net/);
  assert.equal(result.groundingReceipt.hardFailure, false, "not-run never blocks a serve");
});

test("source-integrity gate: a citation outside the pinned source list BLOCKS the serve", async () => {
  const citing = JSON.parse(JSON.stringify(ARITHMETIC_LESSON));
  citing.sourceChunkIds = ["chunk-not-pinned"];
  const cellWithPins: LeveledCell = {
    ...CELL,
    pinnedSources: [{ sourceId: "chunk-real", contentHash: "sha256:" + "a".repeat(64) }],
  };
  const { store, saved } = makeStore();
  const { generate } = makeGenerate(citing);
  const result = await resolveLeveledTemplate(store, cellWithPins, LOG, generate);
  assert.equal(result.outcome, "failed");
  if (result.outcome !== "failed") return;
  assert.equal(result.reason, "grounding_gate_failed");
  assert.match(result.detail ?? "", /source-integrity/);
  assert.equal(saved.length, 0);
});

test("source-integrity gate: a citation matching a pinned chunk + digest passes and the receipt records the real digest", async () => {
  const citing = JSON.parse(JSON.stringify(ARITHMETIC_LESSON));
  const digest = "sha256:" + "b".repeat(64);
  citing.sourceChunkIds = [{ sourceId: "chunk-real", contentHash: digest }];
  const cellWithPins: LeveledCell = {
    ...CELL,
    pinnedSources: [{ sourceId: "chunk-real", contentHash: digest }],
  };
  const { store } = makeStore();
  const { generate } = makeGenerate(citing);
  const result = await resolveLeveledTemplate(store, cellWithPins, LOG, generate);
  assert.equal(result.outcome, "generated");
  if (result.outcome !== "generated") return;
  const verdict = result.groundingReceipt.validatorVerdicts.find((v) => v.validatorKey === "source-integrity")!;
  assert.equal(verdict.verdict, "pass");
  assert.deepEqual(result.groundingReceipt.sourceDigests, { "chunk-real": digest });
  assert.deepEqual(result.groundingReceipt.sourceChunkIds, ["chunk-real"]);
});

test("exact-target gate: the model's own declared skillCode disagreeing with the pin BLOCKS the serve, even though the served template field is force-pinned (ai-svc's real prompt asks the model to echo skillCode verbatim — a mismatch is genuine drift)", async () => {
  const wrongTarget = JSON.parse(JSON.stringify(ARITHMETIC_LESSON));
  wrongTarget.skillCode = "6.RP.3"; // the model believes it taught a different skill
  const { store, saved } = makeStore();
  const { generate } = makeGenerate(wrongTarget);
  const result = await resolveLeveledTemplate(store, CELL, LOG, generate);
  assert.equal(result.outcome, "failed");
  if (result.outcome !== "failed") return;
  assert.equal(result.reason, "grounding_gate_failed");
  assert.match(result.detail ?? "", /exact-target/);
  assert.equal(saved.length, 0);
});

test("cache hit: a previously-cached row is RE-GATED on every serve — a poisoned cache row is refused, not silently re-served", async () => {
  const wrongKey = JSON.parse(JSON.stringify(ARITHMETIC_LESSON));
  wrongKey.steps[1].choices = [{ t: "13", correct: true }, { t: "11" }, { t: "12" }];
  const { store } = makeStore({
    loadActive: async () => ({
      id: "poisoned-cache-row",
      template: { lesson: wrongKey },
      model: "old-model",
      qualityLog: { safety: { pass: true } }, // no groundingReceipt — pre-dates this gate chain
      safetyGateResult: { pass: true },
      contentHash: "sha256:" + "c".repeat(64),
      createdAt: new Date("2026-01-01T00:00:00Z"),
      generationInputs: { groundingKey: scriptGroundingKey(CELL) } as never,
    }),
  });
  const result = await resolveLeveledTemplate(store, CELL, LOG);
  assert.equal(result.outcome, "failed");
  if (result.outcome !== "failed") return;
  assert.equal(result.reason, "grounding_gate_failed");
});

test("cache hit: a correct previously-cached row still serves, with a freshly computed receipt attached", async () => {
  const { store } = makeStore({
    loadActive: async () => ({
      id: "good-cache-row",
      template: { lesson: ARITHMETIC_LESSON },
      model: "old-model",
      qualityLog: { safety: { pass: true } },
      safetyGateResult: { pass: true },
      contentHash: "sha256:" + "d".repeat(64),
      createdAt: new Date("2026-01-01T00:00:00Z"),
      generationInputs: { groundingKey: scriptGroundingKey(CELL) } as never,
    }),
  });
  const result = await resolveLeveledTemplate(store, CELL, LOG);
  assert.equal(result.outcome, "generated");
  if (result.outcome !== "generated") return;
  assert.equal(result.cacheHit, true);
  assert.equal(result.groundingReceipt.hardFailure, false);
  assert.equal(result.groundingReceipt.servedArtifactHash, result.contentHash);
});
