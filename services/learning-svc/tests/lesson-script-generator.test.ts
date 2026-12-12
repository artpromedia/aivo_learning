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
  classifyAiSvcFailure,
  lessonContentHash,
  resolveLeveledTemplate,
  validateGeneratedTemplate,
  LESSON_PROMPT_VERSION,
  MODEL_POLICY_VERSION,
  type LeveledCell,
  type ScriptStore,
  scriptGroundingKey,
} from "../src/services/lesson-script-generator.js";
import { stubLessonFor } from "./helpers/c9-stub-lesson.js";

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

// C9: a STUB GENERATION (canned content, no model) of CELL's own
// generated-activity plan — the shape a model is prompted for. Its skillCode
// matches CELL.skillCode: a real ai-svc generation is PROMPTED to echo the
// given skill code verbatim, and the exact-target grounding gate
// cross-checks that echo against the pinned target. See
// "validateGeneratedTemplate forces the cell's skillCode" below for the
// override-mechanism proof, which uses its OWN deliberately-mismatched
// fixture instead of this one.
const VALID_LESSON = stubLessonFor(CELL);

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

test("ai-svc 503 safety_denied → safety_denied with the violation codes only (staging run 48853854550)", async () => {
  const { store } = makeStore();
  const body = JSON.stringify({
    error: {
      code: "safety_denied",
      retryable: false,
      message: "This lesson could not be checked. Please try again later.",
      violations: [
        { code: "age_inappropriate_content", severity: "critical" },
        { code: "age_inappropriate_content", severity: "critical" },
        { code: "Two shirts cost 16 dollars", severity: "high" },
        { code: "rai.rule:7", severity: "<script>" },
      ],
    },
  });
  const events: Array<Record<string, unknown>> = [];
  const log = { warn: (obj: unknown) => events.push(obj as Record<string, unknown>), info: () => {} };
  const generate = (async () => {
    throw new Error(`ai-svc returned 503: ${body}`);
  }) as never;
  const result = await resolveLeveledTemplate(store, CELL, log, generate);
  assert.equal(result.outcome, "failed");
  assert.equal((result as any).reason, "safety_denied");
  assert.deepEqual((result as any).diagnostic, { safety: ["age_inappropriate_content", "rai.rule:7"] });
  assert.doesNotMatch(String((result as any).detail), /could not be checked/);
  const event = events.find((e) => e.event === "lesson_gen.safety_denied");
  assert.ok(event, "the new reason is logged in the lesson_gen.* style");
  assert.deepEqual(event!.safety, ["age_inappropriate_content", "rai.rule:7"]);
  assert.deepEqual(event!.violations, [
    { code: "age_inappropriate_content", severity: "critical" },
    { code: "rai.rule:7", severity: null },
  ]);
  assert.equal("err" in event!, false, "the error body is never logged on the safety path");
});

test("ai-svc 503 safety_unavailable (FastAPI detail envelope, no violations) → safety_unavailable, no diagnostic", async () => {
  const { store } = makeStore();
  const body = JSON.stringify({ detail: { error: { code: "safety_unavailable", retryable: true } } });
  const generate = (async () => {
    throw new Error(`ai-svc returned 503: ${body}`);
  }) as never;
  const result = await resolveLeveledTemplate(store, CELL, LOG, generate);
  assert.equal((result as any).reason, "safety_unavailable");
  assert.equal((result as any).diagnostic, undefined);
});

test("classifyAiSvcFailure keeps every other error ai_unreachable and bounds the codes", () => {
  assert.equal(classifyAiSvcFailure(new Error("connect ECONNREFUSED")).reason, "ai_unreachable");
  assert.equal(classifyAiSvcFailure(new Error("ai-svc returned 500: {\"error\":{\"code\":\"safety_denied\"}}")).reason, "ai_unreachable");
  assert.equal(classifyAiSvcFailure(new Error("ai-svc returned 503: not json")).reason, "ai_unreachable");
  assert.equal(classifyAiSvcFailure(new Error("ai-svc returned 503: {\"error\":{\"code\":\"model_unavailable\"}}")).reason, "ai_unreachable");
  assert.equal(classifyAiSvcFailure(null).reason, "ai_unreachable");
  const denied = classifyAiSvcFailure(new Error("ai-svc returned 503: {\"error\":{\"code\":\"safety_denied\"}}"));
  assert.deepEqual(denied, { reason: "safety_denied", status: 503, safety: [], violations: [] });
  const many = Array.from({ length: 20 }, (_, i) => ({ code: `rule_${i}`, severity: "high" }));
  const bounded = classifyAiSvcFailure(
    new Error(`ai-svc returned 503: ${JSON.stringify({ error: { code: "safety_denied", violations: many } })}`),
  );
  assert.equal(bounded.safety.length, 8);
  assert.ok(bounded.safety.every((code) => /^[A-Za-z0-9_.:-]{1,64}$/.test(code)));
  const tooLong = classifyAiSvcFailure(
    new Error(`ai-svc returned 503: ${JSON.stringify({ error: { code: "safety_denied", violations: [{ code: "x".repeat(65) }] } })}`),
  );
  assert.deepEqual(tooLong.safety, []);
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

// ── Serving receipt: a cached artifact is never a fresh inference ───────────
//
// The generator used to keep a model NAME and drop everything ai-svc could
// say about what served the generation, and its `cacheHit` flag never
// reached the lesson's provenance. These tests pin that a fresh owned
// inference, a hosted answer and a cache re-serve are recorded as three
// different events. `generate` is a fake: this is contract evidence about
// what the lesson records, not evidence about any model.

const OWNED_SERVING = {
  mode: "aivo_self_hosted" as const,
  deploymentId: "dep-synthetic-1",
  artifactDigest: `sha256:${"a".repeat(64)}`,
  servingStage: "shadow",
  cacheHit: false,
  freshOwnedInference: true,
  receiptId: "11111111-2222-4333-8444-555555555555",
  promptVersion: "content_generation_v4",
  rejectedAttempts: 0,
  governance: "lesson_instruction_contract",
  teaching: null,
};

function makeServingGenerate(serving: unknown) {
  const { generate, calls } = makeGenerate(VALID_LESSON);
  const withServing = (async (params: unknown) => ({ ...(await (generate as any)(params)), serving })) as never;
  return { generate: withServing, calls };
}

test("a fresh owned generation records a fresh owned inference and stores its receipt with the artifact", async () => {
  const { store, saved } = makeStore();
  const { generate } = makeServingGenerate(OWNED_SERVING);
  const result = await resolveLeveledTemplate(store, CELL, LOG, generate);
  assert.equal(result.outcome, "generated");
  if (result.outcome !== "generated") return;
  assert.deepEqual(result.servingReceipt, { origin: "fresh_generation", freshOwnedInference: true, generation: OWNED_SERVING });
  const row = saved[0] as { qualityLog: { serving?: unknown } };
  assert.deepEqual(row.qualityLog.serving, OWNED_SERVING, "the artifact keeps the receipt of the call that produced it");
});

test("a hosted generation is fresh but is not an owned inference", async () => {
  const { store } = makeStore();
  const hosted = { ...OWNED_SERVING, mode: "hosted_fallback" as const, deploymentId: null, artifactDigest: null, servingStage: null, freshOwnedInference: false };
  const { generate } = makeServingGenerate(hosted);
  const result = await resolveLeveledTemplate(store, CELL, LOG, generate);
  assert.equal(result.outcome, "generated");
  if (result.outcome !== "generated") return;
  assert.equal(result.servingReceipt.origin, "fresh_generation");
  assert.equal(result.servingReceipt.freshOwnedInference, false);
  assert.equal(result.servingReceipt.generation?.mode, "hosted_fallback");
});

test("an ai-svc build with no serving block records no receipt rather than a guessed one", async () => {
  const { store, saved } = makeStore();
  const { generate } = makeGenerate(VALID_LESSON);
  const result = await resolveLeveledTemplate(store, CELL, LOG, generate);
  assert.equal(result.outcome, "generated");
  if (result.outcome !== "generated") return;
  assert.deepEqual(result.servingReceipt, { origin: "fresh_generation", freshOwnedInference: false, generation: null });
  assert.equal("serving" in (saved[0] as { qualityLog: object }).qualityLog, false);
});

test("re-serving an owned artifact from the cache is a cache serve, never a fresh owned inference", async () => {
  const { store } = makeStore({
    loadActive: async () => ({
      id: "cached-row-id",
      template: { lesson: VALID_LESSON },
      model: "aivo-tutor",
      // The receipt of the earlier call that produced this artifact.
      qualityLog: { score: 0.9, serving: OWNED_SERVING },
      safetyGateResult: { pass: true },
      contentHash: "sha256:deadbeef",
      createdAt: new Date("2026-07-01T00:00:00Z"),
      generationInputs: { groundingKey: scriptGroundingKey(CELL) } as never,
    }),
  });
  const { generate, calls } = makeServingGenerate(OWNED_SERVING);
  const result = await resolveLeveledTemplate(store, CELL, LOG, generate);
  assert.equal(result.outcome, "generated");
  if (result.outcome !== "generated") return;
  assert.equal(calls.length, 0, "no inference ran for this serve");
  assert.equal(result.servingReceipt.origin, "cached_artifact");
  assert.equal(result.servingReceipt.freshOwnedInference, false);
  // What generated the artifact is still known — and is not re-counted.
  assert.equal(result.servingReceipt.generation?.artifactDigest, OWNED_SERVING.artifactDigest);
  assert.equal(result.servingReceipt.generation?.freshOwnedInference, true);
});

test("a cached artifact that predates serving receipts has no generation receipt", async () => {
  const { store } = makeStore({
    loadActive: async () => ({
      id: "cached-row-id",
      template: { lesson: VALID_LESSON },
      model: "cached-model",
      qualityLog: { score: 0.9 },
      safetyGateResult: { pass: true },
      contentHash: "sha256:deadbeef",
      createdAt: new Date("2026-07-01T00:00:00Z"),
      generationInputs: { groundingKey: scriptGroundingKey(CELL) } as never,
    }),
  });
  const { generate } = makeGenerate(VALID_LESSON);
  const result = await resolveLeveledTemplate(store, CELL, LOG, generate);
  assert.equal(result.outcome, "generated");
  if (result.outcome !== "generated") return;
  assert.deepEqual(result.servingReceipt, { origin: "cached_artifact", freshOwnedInference: false, generation: null });
});

test("the generator sends no learner-bound governed object for a shared, cacheable cell", async () => {
  const { store } = makeStore();
  const { generate, calls } = makeGenerate(VALID_LESSON);
  await resolveLeveledTemplate(store, CELL, LOG, generate);
  const sent = calls[0] as Record<string, unknown>;
  assert.equal("instructionalContext" in sent, false);
  assert.equal("teachingContract" in sent, false);
});
