import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import type { LessonActivityPlan } from "@aivo/lesson-shell";
import { activityPlanForCell } from "../src/services/generated-activity.js";
import {
  resolveLeveledTemplate, scriptGroundingKey,
  type GeneratedScriptRow, type LeveledCell, type ScriptStore,
} from "../src/services/lesson-script-generator.js";

const { cases } = JSON.parse(readFileSync(new URL("../../../packages/lesson-shell/fixtures/generated-activity-contract.json", import.meta.url), "utf8")) as {
  cases: { plan: LessonActivityPlan; example: Record<string, unknown> }[];
};
const log = { warn() {}, info() {} };

function cells() {
  for (let n = 0; n < 100; n++) {
    const original: LeveledCell = {
      tutorSlug: "nova", subject: "General", skillCode: `ACTIONS.${n}`, topic: "General practice",
      gradeTarget: "K", deliveryLevel: "K", functioningLevel: "STANDARD", difficultyBand: "on_grade",
      locale: "en", accessPlanClass: "aac_first", brainContext: {},
    };
    const upgraded = { ...original, accessibleActions: true as const };
    const plan = activityPlanForCell(upgraded);
    if (plan.slots[4]?.template?.id === "sort-into-groups" && plan.slots[5]?.kind === "ink") return { original, upgraded };
  }
  throw new Error("no sorting and drawing cell");
}

function memoryStore() {
  const rows = new Map<string, GeneratedScriptRow>();
  const store: ScriptStore = {
    async loadActive(cell) { return rows.get(scriptGroundingKey(cell)) ?? null; },
    async save(cell, row) {
      const id = String(rows.size);
      rows.set(scriptGroundingKey(cell), structuredClone({ ...row, id, createdAt: null }));
      return { id };
    },
  };
  return { rows, store };
}

test("a negotiated plan preserves valid v1 lessons and checks their original inputs", async (t) => {
  const oldMode = process.env.AIVO_LESSON_SCRIPT_MODE;
  const oldFlag = process.env.AIVO_FEATURE_GENERATED_LESSONS;
  t.after(() => {
    if (oldMode === undefined) delete process.env.AIVO_LESSON_SCRIPT_MODE;
    else process.env.AIVO_LESSON_SCRIPT_MODE = oldMode;
    if (oldFlag === undefined) delete process.env.AIVO_FEATURE_GENERATED_LESSONS;
    else process.env.AIVO_FEATURE_GENERATED_LESSONS = oldFlag;
  });
  process.env.AIVO_LESSON_SCRIPT_MODE = "llm_required";
  delete process.env.AIVO_FEATURE_GENERATED_LESSONS;
  const { original, upgraded } = cells();
  const originalKey = scriptGroundingKey(original);
  const newKey = scriptGroundingKey(upgraded);
  assert.notEqual(originalKey, newKey);
  const { rows, store } = memoryStore();
  let calls = 0;
  const generate = (async ({ activityPlan }: { activityPlan: LessonActivityPlan }) => {
    calls++;
    // Reuse the exact prompt example for this slot layout and choice count.
    const source = cases.find(({ plan }) =>
      plan.limits.maxChoices === activityPlan.limits.maxChoices &&
      plan.profile.supportLadder === activityPlan.profile.supportLadder &&
      JSON.stringify(plan.slots) === JSON.stringify(activityPlan.slots));
    assert.ok(source);
    return {
      content: JSON.stringify({ ...source.example, skillCode: original.skillCode }),
      model: "fixture", promptTokens: 1, completionTokens: 1, qualityScore: 1, qualityGatePassed: true, qualityGateLog: {},
    };
  }) as never;
  const resolve = (cell: LeveledCell) => resolveLeveledTemplate(store, cell, log, generate);
  const legacy = await resolve(original);
  assert.equal(legacy.outcome, "generated");
  const cached = await resolve(upgraded);
  assert.equal(cached.outcome, "generated");
  assert.equal(cached.cacheHit, true);
  assert.equal(cached.scriptId, legacy.scriptId);
  assert.equal(calls, 1);
  assert.equal(rows.size, 1);
  rows.get(originalKey)!.generationInputs!.groundingKey = newKey;
  const corrupt = await resolve(upgraded);
  assert.equal(corrupt.outcome, "failed");
  assert.equal(corrupt.reason, "cached_inputs_mismatch");
  assert.equal(calls, 1);

  rows.clear();
  const fresh = await resolve(upgraded);
  assert.equal(fresh.outcome, "generated");
  assert.equal(fresh.cacheHit, false);
  assert.equal(fresh.template.lesson.steps[4]?.kind, "manipulate");
  assert.equal(fresh.template.lesson.steps[5]?.kind, "ink");
  assert.equal(rows.has(originalKey), false);
  assert.equal(rows.has(newKey), true);
  const repeat = await resolve(upgraded);
  assert.equal(repeat.outcome, "generated");
  assert.equal(repeat.cacheHit, true);
  assert.equal(calls, 2);
  const olderReader = await resolve(original);
  assert.equal(olderReader.outcome, "generated");
  assert.equal(olderReader.cacheHit, false);
  assert.equal(olderReader.template.lesson.steps[4]?.kind, "mcq");
  assert.equal(calls, 3);
  assert.equal(rows.size, 2);
});
