/**
 * Generated leveled lesson scripts (Phase 2, G1 → ADR 0014 Decision 6) —
 * unit tests over the injectable orchestration: mode/kill-switch gating,
 * cache hits, quality-gate discard, schema discard, and the HONESTY
 * contract: every failure path returns a TYPED outcome with a machine
 * reason (never a bare null, never a patched script).
 */
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  classifyAccessPlan,
  lessonContentHash,
  resolveLeveledTemplate,
  validateGeneratedTemplate,
  LESSON_PROMPT_VERSION,
  MODEL_POLICY_VERSION,
  type LeveledCell,
  type ScriptStore,
  scriptGroundingKey,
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
  locale: "en",
  accessPlanClass: "standard",
  brainContext: { learner_id: "L1", tenant_id: "T1" },
};

const LOG = { warn: () => {}, info: () => {} };

const VALID_LESSON = {
  title: "Fair Shares",
  objective: "Compare fractions with unlike denominators (grade 4 objective).",
  why: "Sharing fairly uses fractions.",
  already: ["You can split things in half.", "You know bigger and smaller."],
  byEnd: "By the end you'll compare two fractions.",
  // Workstream 8: matches CELL.skillCode — a real ai-svc generation is
  // PROMPTED to echo the given skill code verbatim
  // (services/ai-svc/src/ai_svc/services/prompt_builder.py:773), and the
  // exact-target grounding gate now cross-checks that echo against the
  // pinned target. A mismatched sentinel here would (correctly) read as a
  // model that drifted from its target; see
  // "validateGeneratedTemplate forces the cell's skillCode" below for the
  // override-mechanism proof, which uses its OWN deliberately-mismatched
  // fixture instead of this one.
  skillCode: "4.NF.2",
  steps: [
    { id: "s1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
    {
      id: "s2", stage: "practice", kind: "mcq",
      prompt: "Which is more: 1/2 or 1/4?",
      simplePrompt: "Which is more?",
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

test("generates, validates, caches, and returns a typed generated outcome", async () => {
  const { store, saved } = makeStore();
  const { generate, calls } = makeGenerate(VALID_LESSON);
  const result = await resolveLeveledTemplate(store, CELL, LOG, generate);
  assert.equal(result.outcome, "generated");
  if (result.outcome !== "generated") return;
  assert.equal(result.template.skillCode, "4.NF.2"); // forced to the cell's skill
  assert.equal(result.template.difficultyBand, "below_grade");
  assert.equal(result.template.lesson.steps[0]!.kind, "welcome");
  assert.equal(result.scriptId, "00000000-0000-0000-0000-00000000abcd");
  assert.equal(result.model, "fake-model");
  assert.equal(result.promptVersion, LESSON_PROMPT_VERSION);
  assert.equal(result.modelPolicyVersion, MODEL_POLICY_VERSION);
  assert.equal(result.cacheHit, false);
  assert.match(result.contentHash, /^sha256:[0-9a-f]{64}$/);
  assert.deepEqual(result.safetyGateResult, { pass: true });
  assert.equal(saved.length, 1, "script must be cached");
  assert.equal(calls.length, 1);
  const savedRow = saved[0] as { contentHash: string };
  assert.equal(savedRow.contentHash, result.contentHash, "cache row carries the served hash");
});

test("authored_only mode → typed flag_off failure, no generation", async () => {
  process.env.AIVO_LESSON_SCRIPT_MODE = "authored_only";
  const { store } = makeStore();
  const { generate, calls } = makeGenerate(VALID_LESSON);
  const result = await resolveLeveledTemplate(store, CELL, LOG, generate);
  assert.deepEqual({ outcome: result.outcome, reason: (result as any).reason }, { outcome: "failed", reason: "flag_off" });
  assert.equal(calls.length, 0);
});

test("AIVO_FEATURE_GENERATED_LESSONS=false kill switch overrides an llm mode", async () => {
  process.env.AIVO_LESSON_SCRIPT_MODE = "llm_required";
  process.env.AIVO_FEATURE_GENERATED_LESSONS = "false";
  const { store } = makeStore();
  const { generate, calls } = makeGenerate(VALID_LESSON);
  const result = await resolveLeveledTemplate(store, CELL, LOG, generate);
  assert.equal(result.outcome, "failed");
  assert.equal((result as any).reason, "flag_off");
  assert.equal(calls.length, 0);
});

test("same-grade cells generate too (Decision 6: every normal lesson plan)", async () => {
  const { store } = makeStore();
  const { generate, calls } = makeGenerate(VALID_LESSON);
  const cell = { ...CELL, deliveryLevel: "4" };
  const result = await resolveLeveledTemplate(store, cell, LOG, generate);
  assert.equal(result.outcome, "generated");
  assert.equal(calls.length, 1);
});

test("cache hit skips generation entirely and reports cacheHit", async () => {
  const { store } = makeStore({
    loadActive: async () => ({
      id: "cached-row-id",
      template: { lesson: VALID_LESSON },
      model: "cached-model",
      qualityLog: { score: 0.9 },
      safetyGateResult: { pass: true },
      contentHash: "sha256:deadbeef",
      createdAt: new Date("2026-07-01T00:00:00Z"),
      // R04: a cached row re-serves only with its original inputs under the
      // CURRENT grounding key.
      generationInputs: { groundingKey: scriptGroundingKey(CELL) } as never,
    }),
  });
  const { generate, calls } = makeGenerate(VALID_LESSON);
  const result = await resolveLeveledTemplate(store, CELL, LOG, generate);
  assert.equal(result.outcome, "generated");
  if (result.outcome !== "generated") return;
  assert.equal(result.cacheHit, true);
  assert.equal(result.scriptId, "cached-row-id");
  assert.equal(result.model, "cached-model");
  assert.equal(result.contentHash, "sha256:deadbeef");
  assert.equal(calls.length, 0, "cached cell must not re-generate");
});

test("quality-gate failure → typed reason, nothing cached", async () => {
  const { store, saved } = makeStore();
  const { generate } = makeGenerate(VALID_LESSON, { passed: false });
  const result = await resolveLeveledTemplate(store, CELL, LOG, generate);
  assert.equal(result.outcome, "failed");
  assert.equal((result as any).reason, "quality_gate_failed");
  assert.equal(saved.length, 0);
});

test("non-JSON output → invalid_json, nothing cached", async () => {
  const { store, saved } = makeStore();
  const { generate } = makeGenerate("Sure! Here is a lesson about fractions...");
  const result = await resolveLeveledTemplate(store, CELL, LOG, generate);
  assert.equal(result.outcome, "failed");
  assert.equal((result as any).reason, "invalid_json");
  assert.equal(saved.length, 0);
});

test("schema-invalid script (no welcome step) → schema_invalid, nothing cached", async () => {
  const broken = { ...VALID_LESSON, steps: VALID_LESSON.steps.slice(1) };
  const { store, saved } = makeStore();
  const { generate } = makeGenerate(broken);
  const result = await resolveLeveledTemplate(store, CELL, LOG, generate);
  assert.equal(result.outcome, "failed");
  assert.equal((result as any).reason, "schema_invalid");
  assert.equal(saved.length, 0);
});

test("cached row that fails schema validation → cached_invalid (no regeneration)", async () => {
  const { store } = makeStore({
    loadActive: async () => ({
      id: "poisoned",
      template: { lesson: { title: "broken" } },
      model: null,
      qualityLog: null,
      safetyGateResult: null,
      contentHash: null,
      createdAt: null,
    }),
  });
  const { generate, calls } = makeGenerate(VALID_LESSON);
  const result = await resolveLeveledTemplate(store, CELL, LOG, generate);
  assert.equal(result.outcome, "failed");
  assert.equal((result as any).reason, "cached_invalid");
  assert.equal(calls.length, 0);
});

test("markdown-fenced JSON is unwrapped", async () => {
  const { store } = makeStore();
  const { generate } = makeGenerate("```json\n" + JSON.stringify(VALID_LESSON) + "\n```");
  const result = await resolveLeveledTemplate(store, CELL, LOG, generate);
  assert.equal(result.outcome, "generated");
});

test("generate throwing (ai-svc down) → ai_unreachable with detail", async () => {
  const { store } = makeStore();
  const generate = (async () => {
    throw new Error("connect ECONNREFUSED");
  }) as never;
  const result = await resolveLeveledTemplate(store, CELL, LOG, generate);
  assert.equal(result.outcome, "failed");
  assert.equal((result as any).reason, "ai_unreachable");
  assert.match(String((result as any).detail), /ECONNREFUSED/);
});

test("store errors degrade to a typed failure, never throw into the lesson flow", async () => {
  const { store } = makeStore({
    loadActive: async () => {
      throw new Error("db down");
    },
  });
  const { generate } = makeGenerate(VALID_LESSON);
  const result = await resolveLeveledTemplate(store, CELL, LOG, generate);
  assert.equal(result.outcome, "failed");
  assert.equal((result as any).reason, "ai_unreachable");
});

test("validateGeneratedTemplate forces the cell's skillCode", () => {
  // Deliberately mismatched from CELL.skillCode ("4.NF.2") — a fresh local
  // fixture, not VALID_LESSON, so this proof of the override mechanism is
  // independent of what a REALISTIC ai-svc payload would ever contain.
  const mismatched = { ...VALID_LESSON, skillCode: "totally-different-code" };
  const template = validateGeneratedTemplate({ lesson: mismatched }, CELL);
  assert.ok(template);
  assert.equal(template!.skillCode, "4.NF.2");
  assert.equal(template!.lesson.skillCode, "4.NF.2");
});

test("lessonContentHash is stable across key order", () => {
  const a = lessonContentHash({ x: 1, y: { b: 2, a: 3 } });
  const b = lessonContentHash({ y: { a: 3, b: 2 }, x: 1 });
  assert.equal(a, b);
  assert.match(a, /^sha256:[0-9a-f]{64}$/);
});

test("classifyAccessPlan derives a PII-free class from the plan shape", () => {
  assert.equal(
    classifyAccessPlan({ responseMode: "touch", choiceCount: 4, stepSize: "standard" }),
    "standard",
  );
  assert.equal(
    classifyAccessPlan({ responseMode: "touch", choiceCount: 2, stepSize: "standard" }),
    "reduced_choices",
  );
  assert.equal(
    classifyAccessPlan({ responseMode: "typing", choiceCount: 4, stepSize: "micro" }),
    "reduced_choices",
  );
  assert.equal(
    classifyAccessPlan({ responseMode: "aac", choiceCount: 4, stepSize: "standard" }),
    "aac_first",
  );
  assert.equal(
    classifyAccessPlan({ responseMode: "eye_gaze", choiceCount: 2, stepSize: "micro" }),
    "aac_first",
  );
});

// Four-area Discovery P04: reading demand is part of the cross-learner cache
// key, so a cell written at a higher reading demand is never re-served to a
// learner with a lower reading access at the same delivery band.
test("a different reading demand misses the cache and regenerates", async () => {
  // A fake store keyed by the same composite the dbScriptStore uses, including
  // readingDemand — a null demand only matches a null demand.
  const rows = new Map<string, any>();
  const key = (c: LeveledCell) =>
    [c.tutorSlug, c.skillCode, c.gradeTarget, c.deliveryLevel, c.readingDemand ?? "∅", c.accessPlanClass, c.locale].join("|");
  const store: ScriptStore = {
    loadActive: async (cell) => rows.get(key(cell)) ?? null,
    save: async (cell, row) => {
      const id = `id-${rows.size}`;
      rows.set(key(cell), {
        id,
        template: row.template,
        model: row.model,
        qualityLog: row.qualityLog,
        safetyGateResult: row.safetyGateResult,
        contentHash: row.contentHash,
        createdAt: new Date(),
        generationInputs: row.generationInputs,
      });
      return { id };
    },
  };

  const demand7: LeveledCell = { ...CELL, readingDemand: "7" };
  const demand3: LeveledCell = { ...CELL, readingDemand: "3" };

  const first = makeGenerate(VALID_LESSON);
  const r1 = await resolveLeveledTemplate(store, demand7, LOG, first.generate);
  assert.equal(r1.outcome, "generated");
  if (r1.outcome !== "generated") return;
  assert.equal(r1.cacheHit ?? false, false);
  assert.equal(first.calls.length, 1);

  // Same cell + same demand → cache HIT, no regeneration.
  const second = makeGenerate(VALID_LESSON);
  const r2 = await resolveLeveledTemplate(store, demand7, LOG, second.generate);
  assert.equal(r2.outcome, "generated");
  if (r2.outcome !== "generated") return;
  assert.equal(r2.cacheHit, true);
  assert.equal(second.calls.length, 0, "same reading demand must hit the cache");

  // Different reading demand → cache MISS, regenerates (never serves the
  // higher-demand cell to the lower-reading learner).
  const third = makeGenerate(VALID_LESSON);
  const r3 = await resolveLeveledTemplate(store, demand3, LOG, third.generate);
  assert.equal(r3.outcome, "generated");
  if (r3.outcome !== "generated") return;
  assert.equal(r3.cacheHit ?? false, false, "a lower reading demand must NOT reuse the demand-7 cell");
  assert.equal(third.calls.length, 1);
});
