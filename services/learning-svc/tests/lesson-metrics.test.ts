/**
 * Phase 12 observability — lesson-source metrics (ADR 0014 Decision 6).
 *
 * Pins that the serve-decision instrumentation actually counts:
 *   • lesson_generation_total{source_mode,model,tutor} via recordLessonServe
 *     (unknown source modes are bucketed as "unknown", never fragmented);
 *   • lesson_generation_failure_total{gate} increments on every typed
 *     failure path of resolveLeveledTemplate (flag_off, ai_unreachable,
 *     quality_gate_failed, invalid_json, schema_invalid, cached_invalid);
 *   • lesson_authored_fallback_total{reason} via recordAuthoredFallback;
 *   • lesson_generation_latency_seconds records exactly one observation per
 *     ai-svc generation attempt — cache hits record nothing.
 *
 * The @aivo/observability registry is process-global and cumulative, so all
 * assertions are DELTAS around the action, never absolute values.
 */
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { exportMetrics } from "@aivo/observability";
import {
  recordAuthoredFallback,
  recordLessonServe,
} from "../src/lib/metrics.js";
import {
  resolveLeveledTemplate,
  scriptGroundingKey,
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
  // Matches CELL.skillCode: a real ai-svc generation is prompted to echo
  // the given skill code verbatim, and the exact-target grounding gate
  // (lesson-script-generator.ts -> grounding-gates.ts) now cross-checks
  // that echo against the pinned target — a mismatched sentinel here would
  // (correctly) read as a model that drifted from its target.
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

function makeStore(overrides: Partial<ScriptStore> = {}): ScriptStore {
  return {
    loadActive: async () => null,
    save: async () => ({ id: "00000000-0000-0000-0000-00000000abcd" }),
    ...overrides,
  };
}

function makeGenerate(opts: { passed?: boolean; throws?: boolean; content?: string } = {}) {
  return (async () => {
    if (opts.throws) throw new Error("ECONNREFUSED");
    return {
      content: opts.content ?? JSON.stringify(VALID_LESSON),
      model: "fake-model",
      promptTokens: 10,
      completionTokens: 100,
      qualityScore: 0.9,
      qualityGatePassed: opts.passed ?? true,
      qualityGateLog: { safety: { pass: true } },
    };
  }) as never;
}

/** Value of one exposition line by metric name + exact label set (0 when absent). */
function metricValue(text: string, name: string, labels: Record<string, string> = {}): number {
  const labelStr = Object.entries(labels)
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([k, v]) => `${k}="${v}"`)
    .join(",");
  const line = labelStr ? `${name}{${labelStr}} ` : `${name} `;
  for (const l of text.split("\n")) {
    if (l.startsWith(line)) return Number(l.slice(line.length));
  }
  return 0;
}

function snapshot() {
  return exportMetrics();
}

beforeEach(() => {
  process.env.AIVO_LESSON_SCRIPT_MODE = "llm_preferred";
  delete process.env.AIVO_FEATURE_GENERATED_LESSONS;
});

test("recordLessonServe counts source_mode × model × tutor; unknown modes bucket as 'unknown'", () => {
  const before = snapshot();
  recordLessonServe({ contentSource: "generated", contentModel: "claude-x", tutorSlug: "nova" });
  recordLessonServe({ contentSource: "authored", contentModel: null, tutorSlug: "nova" });
  recordLessonServe({ contentSource: "authored_fallback", contentModel: null, tutorSlug: "atlas" });
  recordLessonServe({ contentSource: "weird_mode", contentModel: null, tutorSlug: "nova" });
  const after = snapshot();

  const delta = (labels: Record<string, string>) =>
    metricValue(after, "lesson_generation_total", labels) -
    metricValue(before, "lesson_generation_total", labels);

  assert.equal(delta({ source_mode: "generated", model: "claude-x", tutor: "nova" }), 1);
  assert.equal(delta({ source_mode: "authored", model: "none", tutor: "nova" }), 1);
  assert.equal(delta({ source_mode: "authored_fallback", model: "none", tutor: "atlas" }), 1);
  assert.equal(delta({ source_mode: "unknown", model: "none", tutor: "nova" }), 1);
});

test("recordAuthoredFallback counts by typed reason", () => {
  const before = snapshot();
  recordAuthoredFallback("ai_unreachable");
  recordAuthoredFallback("ai_unreachable");
  recordAuthoredFallback("schema_invalid");
  const after = snapshot();

  const delta = (reason: string) =>
    metricValue(after, "lesson_authored_fallback_total", { reason }) -
    metricValue(before, "lesson_authored_fallback_total", { reason });
  assert.equal(delta("ai_unreachable"), 2);
  assert.equal(delta("schema_invalid"), 1);
});

test("resolver failures increment lesson_generation_failure_total{gate} per typed reason", async () => {
  const before = snapshot();

  // ai_unreachable
  await resolveLeveledTemplate(makeStore(), CELL, LOG, makeGenerate({ throws: true }));
  // quality_gate_failed
  await resolveLeveledTemplate(makeStore(), CELL, LOG, makeGenerate({ passed: false }));
  // invalid_json
  await resolveLeveledTemplate(makeStore(), CELL, LOG, makeGenerate({ content: "not json {" }));
  // schema_invalid
  await resolveLeveledTemplate(
    makeStore(), CELL, LOG, makeGenerate({ content: JSON.stringify({ nope: true }) }),
  );
  // flag_off
  process.env.AIVO_LESSON_SCRIPT_MODE = "authored_only";
  await resolveLeveledTemplate(makeStore(), CELL, LOG, makeGenerate());
  process.env.AIVO_LESSON_SCRIPT_MODE = "llm_preferred";
  // cached_invalid
  await resolveLeveledTemplate(
    makeStore({
      loadActive: async () => ({
        id: "cached", template: { nope: true }, model: "m",
        qualityLog: null, safetyGateResult: null, contentHash: null, createdAt: new Date(),
      }),
    }),
    CELL, LOG, makeGenerate(),
  );

  const after = snapshot();
  for (const gate of [
    "ai_unreachable", "quality_gate_failed", "invalid_json",
    "schema_invalid", "flag_off", "cached_invalid",
  ]) {
    const delta =
      metricValue(after, "lesson_generation_failure_total", { gate }) -
      metricValue(before, "lesson_generation_failure_total", { gate });
    assert.equal(delta, 1, `gate ${gate} must increment exactly once`);
  }
});

test("latency histogram records one observation per generation attempt; cache hits record none", async () => {
  const before = snapshot();
  // One real attempt (success) + one attempt that throws → 2 observations.
  const ok = await resolveLeveledTemplate(makeStore(), CELL, LOG, makeGenerate());
  assert.equal(ok.outcome, "generated");
  await resolveLeveledTemplate(makeStore(), CELL, LOG, makeGenerate({ throws: true }));
  const mid = snapshot();
  assert.equal(
    metricValue(mid, "lesson_generation_latency_seconds_count") -
      metricValue(before, "lesson_generation_latency_seconds_count"),
    2,
  );

  // A cache hit never calls ai-svc → no new observation.
  const cachedTemplate = { ...VALID_LESSON, skillCode: CELL.skillCode };
  const hit = await resolveLeveledTemplate(
    makeStore({
      loadActive: async () => ({
        id: "cached-ok", template: { lesson: cachedTemplate }, model: "m",
        qualityLog: null, safetyGateResult: null, contentHash: null, createdAt: new Date(),
        // R04: a cached row re-serves only with its original inputs under
        // the CURRENT grounding key.
        generationInputs: { groundingKey: scriptGroundingKey(CELL) } as never,
      }),
    }),
    CELL, LOG, makeGenerate(),
  );
  assert.equal(hit.outcome, "generated");
  const after = snapshot();
  assert.equal(
    metricValue(after, "lesson_generation_latency_seconds_count") -
      metricValue(mid, "lesson_generation_latency_seconds_count"),
    0,
    "cache hit must not record a generation latency observation",
  );
});
