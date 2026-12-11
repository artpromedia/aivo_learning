/**
 * L-1 (staging evidence 2026-12-11): a `schema_invalid` refusal names where
 * the generation failed.
 *
 * Deploy - Staging run 48708540036, fixture lane, Focus strict lock: the first
 * attempt got 503 `lesson_generation_unavailable reason=schema_invalid` and
 * nothing else, so the log could not say whether the payload, the activity
 * realizer or lessonSchema refused it. The failed outcome now carries a
 * diagnostic: the parse stage and the first refused path for
 * `schema_invalid`, the failed gate keys for `grounding_gate_failed`. Codes
 * and paths only, never lesson text.
 *
 * The activity messages are produced by the real realizer here, so a change
 * to their wording fails this file instead of silently dropping the path.
 *
 * LABEL: ci-local-synthetic.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { realizeGeneratedLesson } from "@aivo/lesson-shell";
import { makeFakeGenerator } from "../evals/fake-generator.js";
import { activityPlanForCell } from "../src/services/generated-activity.js";
import {
  rejectionPathOf,
  resolveLeveledTemplate,
  type LeveledCell,
  type ScriptStore,
} from "../src/services/lesson-script-generator.js";

process.env.AIVO_LESSON_SCRIPT_MODE = "llm_preferred";

const SAFE = /^[A-Za-z0-9_.:-]{1,64}$/;

const CELL: LeveledCell = {
  tutorSlug: "nova", subject: "Mathematics", skillCode: "ccss-math.4.NF.B.3", topic: "Add and subtract fractions with like denominators",
  gradeTarget: "4", deliveryLevel: "3", functioningLevel: "STANDARD", difficultyBand: "below_grade", locale: "en",
  accessPlanClass: "standard", readingDemand: null, brainContext: { learner_id: "l1" },
};
const PLAN = activityPlanForCell(CELL);
const CTX = { tutorSlug: CELL.tutorSlug, skillCode: CELL.skillCode, subject: CELL.subject };

function activityPathOf(raw: unknown): string | null {
  const realized = realizeGeneratedLesson(raw, PLAN, CTX);
  assert.equal(realized.lesson, null, "the payload must be refused for this case");
  return rejectionPathOf({ stage: "activity", problems: realized.problems });
}

test("L-1: schema rejections carry the first zod path; an unsafe path is dropped, never sent", () => {
  assert.equal(rejectionPathOf({ stage: "schema", problems: ["steps.3.choices: x"], paths: ["steps.3.choices", "title"] }), "steps.3.choices");
  assert.equal(rejectionPathOf({ stage: "schema", problems: ["lesson: x"], paths: ["lesson"] }), "lesson");
  assert.equal(rejectionPathOf({ stage: "schema", problems: ["?"], paths: ["steps.3.Two shirts cost 16 dollars"] }), null);
  assert.equal(rejectionPathOf({ stage: "shape", problems: ["payload is not an object"] }), null);
});

test("L-1: activity rejections name the slot and the problem, from the real realizer's messages", () => {
  const slots = PLAN.slots;
  assert.ok(slots.length > 1, "the plan has slots to refuse");
  assert.equal(activityPathOf({}), "steps.missing");
  assert.equal(activityPathOf({ steps: [] }), "steps.count");

  const skeleton = () => slots.map((slot) => ({ id: slot.id, kind: slot.kind, stage: slot.stage }) as Record<string, unknown>);
  const wrongKind = skeleton();
  wrongKind[0]!.kind = "not-a-kind";
  assert.equal(activityPathOf({ steps: wrongKind }), `step:${slots[0]!.id}.kind`);

  const wrongStage = skeleton();
  wrongStage[0]!.stage = "not-a-stage";
  assert.equal(activityPathOf({ steps: wrongStage }), `step:${slots[0]!.id}.stage`);

  const wrongId = skeleton();
  wrongId[0]!.id = "renamed";
  assert.equal(activityPathOf({ steps: wrongId }), `step:${slots[0]!.id}.id`);

  const notObject = skeleton() as unknown[];
  notObject[0] = "a string";
  assert.equal(activityPathOf({ steps: notObject }), `step:${slots[0]!.id}.shape`);

  // The first slot that plans an activity, given none; and a plain slot given one.
  const activitySlot = slots.find((slot) => slot.template)!;
  const plainIndex = slots.findIndex((slot) => !slot.template);
  assert.ok(activitySlot && plainIndex >= 0, "the plan has activity and plain slots");
  assert.equal(activityPathOf({ steps: skeleton() }), `step:${activitySlot.id}.activity.missing`);
  const extraActivity = skeleton();
  extraActivity[plainIndex]!.activity = {};
  const problems = realizeGeneratedLesson({ steps: extraActivity }, PLAN, CTX).problems;
  const plainId = slots[plainIndex]!.id;
  assert.equal(
    rejectionPathOf({ stage: "activity", problems: problems.filter((p) => p.startsWith(`step ${plainId}:`)) }),
    `step:${plainId}.activity.unexpected`,
  );

  // A message this file does not know still names the slot.
  assert.equal(rejectionPathOf({ stage: "activity", problems: ["step s9: something new"] }), "step:s9");
  assert.equal(rejectionPathOf({ stage: "activity", problems: ["something new"] }), null);
});

function storeSpy() {
  const saved: unknown[] = [];
  const store: ScriptStore = {
    loadActive: async () => null,
    save: async (_cell, row) => {
      saved.push(row);
      return { id: `row-${saved.length}` };
    },
  };
  return { store, saved };
}
const LOG = { warn: () => {}, info: () => {} };

test("L-1: a schema_invalid outcome carries the stage and a safe path, never lesson text", async () => {
  const { store, saved } = storeSpy();
  const out = await resolveLeveledTemplate(store, CELL, LOG, makeFakeGenerator({ breakSchema: true }) as never);
  assert.equal(out.outcome, "failed", JSON.stringify(out));
  assert.equal((out as { reason: string }).reason, "schema_invalid");
  const diagnostic = (out as { diagnostic?: { stage?: string; path?: string | null } }).diagnostic;
  assert.ok(diagnostic, "the failed outcome carries a diagnostic");
  assert.ok(diagnostic.stage === "activity" || diagnostic.stage === "schema", JSON.stringify(diagnostic));
  assert.ok(typeof diagnostic.path === "string" && SAFE.test(diagnostic.path), JSON.stringify(diagnostic));
  assert.equal(saved.length, 0);
});
