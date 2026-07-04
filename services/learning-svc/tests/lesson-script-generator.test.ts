/**
 * Generated leveled lesson scripts (Phase 2, G1) — unit tests over the
 * injectable orchestration: flag gating, same-grade skip, cache hits,
 * quality-gate discard, schema discard, and the static-fallback contract
 * (every failure path returns null, never a patched script).
 */
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  resolveLeveledTemplate,
  validateGeneratedTemplate,
  type LeveledCell,
  type ScriptStore,
} from "../src/services/lesson-script-generator.js";

const CELL: LeveledCell = {
  tutorSlug: "nova",
  subject: "Mathematics",
  skillCode: "4.NF.2",
  topic: "Comparing fractions",
  gradeTarget: "4",
  deliveryLevel: "2",
  functioningLevel: "STANDARD",
  difficultyBand: "below_grade",
  brainContext: { learner_id: "L1", tenant_id: "T1" },
};

const LOG = { warn: () => {}, info: () => {} };

const VALID_LESSON = {
  title: "Fair Shares",
  objective: "Compare fractions with unlike denominators (grade 4 objective).",
  why: "Sharing fairly uses fractions.",
  already: ["You can split things in half.", "You know bigger and smaller."],
  byEnd: "By the end you'll compare two fractions.",
  skillCode: "ignored-and-overwritten",
  steps: [
    { id: "s1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
    {
      id: "s2", stage: "practice", kind: "mcq",
      prompt: "Which is more: 1/2 or 1/4?",
      choices: [{ t: "1/2", correct: true }, { t: "1/4" }],
      hints: ["Think of a pizza."],
      masteryDelta: 10,
    },
    { id: "s3", stage: "reflect", kind: "reflect", prompt: "What did you learn?", hints: [] },
  ],
  nextUp: "Next we add fractions.",
  homeworkTie: null,
};

function makeStore(overrides: Partial<ScriptStore> = {}) {
  const saved: unknown[] = [];
  const store: ScriptStore = {
    loadActive: async () => null,
    save: async (_cell, row) => {
      saved.push(row);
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
      qualityGateLog: {},
    };
  }) as never;
  return { generate, calls };
}

beforeEach(() => {
  process.env.AIVO_FEATURE_GENERATED_LESSONS = "true";
});

test("generates, validates, caches, and returns a leveled template", async () => {
  const { store, saved } = makeStore();
  const { generate, calls } = makeGenerate(VALID_LESSON);
  const template = await resolveLeveledTemplate(store, CELL, LOG, generate);
  assert.ok(template, "expected a template");
  assert.equal(template!.skillCode, "4.NF.2"); // forced to the cell's skill, not the model's
  assert.equal(template!.difficultyBand, "below_grade");
  assert.equal(template!.lesson.steps[0]!.kind, "welcome");
  assert.equal(saved.length, 1, "script must be cached");
  assert.equal(calls.length, 1);
});

test("flag off → null, no generation", async () => {
  process.env.AIVO_FEATURE_GENERATED_LESSONS = "false";
  const { store } = makeStore();
  const { generate, calls } = makeGenerate(VALID_LESSON);
  assert.equal(await resolveLeveledTemplate(store, CELL, LOG, generate), null);
  assert.equal(calls.length, 0);
});

test("same-grade cells generate too (cell policy lives in the route — the prerequisite walk needs on-grade cells once the authored skill is mastered)", async () => {
  const { store } = makeStore();
  const { generate, calls } = makeGenerate(VALID_LESSON);
  const cell = { ...CELL, deliveryLevel: "4" };
  const template = await resolveLeveledTemplate(store, cell, LOG, generate);
  assert.ok(template);
  assert.equal(calls.length, 1);
});

test("cache hit skips generation entirely", async () => {
  const { store } = makeStore({
    loadActive: async () => ({ template: { lesson: VALID_LESSON } }),
  });
  const { generate, calls } = makeGenerate(VALID_LESSON);
  const template = await resolveLeveledTemplate(store, CELL, LOG, generate);
  assert.ok(template);
  assert.equal(calls.length, 0, "cached cell must not re-generate");
});

test("quality-gate failure → null, nothing cached", async () => {
  const { store, saved } = makeStore();
  const { generate } = makeGenerate(VALID_LESSON, { passed: false });
  assert.equal(await resolveLeveledTemplate(store, CELL, LOG, generate), null);
  assert.equal(saved.length, 0);
});

test("non-JSON output → null, nothing cached", async () => {
  const { store, saved } = makeStore();
  const { generate } = makeGenerate("Sure! Here is a lesson about fractions...");
  assert.equal(await resolveLeveledTemplate(store, CELL, LOG, generate), null);
  assert.equal(saved.length, 0);
});

test("schema-invalid script (no welcome step) → null, nothing cached", async () => {
  const broken = { ...VALID_LESSON, steps: VALID_LESSON.steps.slice(1) };
  const { store, saved } = makeStore();
  const { generate } = makeGenerate(broken);
  assert.equal(await resolveLeveledTemplate(store, CELL, LOG, generate), null);
  assert.equal(saved.length, 0);
});

test("markdown-fenced JSON is unwrapped", async () => {
  const { store } = makeStore();
  const { generate } = makeGenerate("```json\n" + JSON.stringify(VALID_LESSON) + "\n```");
  const template = await resolveLeveledTemplate(store, CELL, LOG, generate);
  assert.ok(template);
});

test("store errors degrade to null, never throw into the lesson flow", async () => {
  const { store } = makeStore({
    loadActive: async () => {
      throw new Error("db down");
    },
  });
  const { generate } = makeGenerate(VALID_LESSON);
  assert.equal(await resolveLeveledTemplate(store, CELL, LOG, generate), null);
});

test("validateGeneratedTemplate forces the cell's skillCode", () => {
  const template = validateGeneratedTemplate({ lesson: VALID_LESSON }, CELL);
  assert.ok(template);
  assert.equal(template!.skillCode, "4.NF.2");
  assert.equal(template!.lesson.skillCode, "4.NF.2");
});
