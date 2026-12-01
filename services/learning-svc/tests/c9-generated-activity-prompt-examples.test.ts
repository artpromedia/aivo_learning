/**
 * C9 — every example the LESSON_SHELL prompt can show is run through the
 * REAL validator: the realizer, `lessonSchema`, every serving gate, the
 * store, and the cache-read path.
 *
 * The examples come from the shared fixture
 * `packages/lesson-shell/fixtures/generated-activity-contract.json`. ai-svc's
 * suite (`services/ai-svc/tests/test_lesson_shell_activity_prompt.py`) pins
 * each fixture example to the text its prompt builder actually renders for
 * that plan, and `packages/lesson-shell/tests/generated-activity.test.ts`
 * pins the plans to the planner and proves the cases cover every slot
 * example a reachable plan can ask for. So a prompt example the validator
 * rejects fails HERE.
 *
 * The one substitution made is the one the prompt tells the model to make:
 * the `skillCode` placeholder ("USE THE SKILL CODE GIVEN ABOVE, VERBATIM")
 * becomes the cell's skill code.
 *
 * No model is involved: the "generation" is the prompt's own example,
 * returned by a stub generate function.
 */
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { STUDIO_ACTION_BY_TEMPLATE, lessonSchema, projectLessonForClient, studioTaskV1Schema, type LessonActivityPlan, type LessonActivityPlanInput } from "@aivo/lesson-shell";
import type { AccessPlan } from "@aivo/pedagogy";
import { activityPlanForCell } from "../src/services/generated-activity.js";
import { buildGenerationLearnerContext } from "../src/services/generation-learner-context.js";
import { runGroundingGates } from "../src/services/grounding-gates.js";
import {
  parseGeneratedTemplate,
  resolveLeveledTemplate,
  scriptGroundingKey,
  type LeveledCell,
  type ScriptStore,
} from "../src/services/lesson-script-generator.js";

const HERE = dirname(fileURLToPath(import.meta.url));
const FIXTURE = JSON.parse(readFileSync(resolve(HERE, "../../../packages/lesson-shell/fixtures/generated-activity-contract.json"), "utf8")) as {
  cases: Array<{ name: string; input: LessonActivityPlanInput; plan: LessonActivityPlan; example?: { skillCode: string; steps: Array<Record<string, unknown>> } & Record<string, unknown> }>;
};

const LOG = { warn: () => {}, info: () => {} };
const SKILL_PLACEHOLDER = "USE THE SKILL CODE GIVEN ABOVE, VERBATIM";

const IMMEDIATE_HINTS: AccessPlan = {
  languageComplexity: "4", readingDemand: "12", visualSupport: "light", audioSupport: false, responseMode: "touch", choiceCount: 3,
  stepSize: "standard", examplesRequired: 1, hintPolicy: "immediate", promptHierarchy: [], breakPolicy: "standard",
  estimatedSessionLengthMinutes: 20, scaffoldLevel: "moderate",
};

/** What an example depends on: the slots, the limits and the ladder. */
function shape(plan: LessonActivityPlan): string {
  return JSON.stringify({ band: plan.band, accessClass: plan.accessClass, limits: plan.limits, ladder: plan.profile.supportLadder, slots: plan.slots });
}

/**
 * A real cell whose own plan has the fixture plan's shape. The seed of a
 * cell is a hash of its coordinates, so the skill code is searched until
 * the planner picks the same slots; the fuller ladder comes from a learner
 * context with an immediate hint policy, as it does in serving.
 */
function cellFor(input: LessonActivityPlanInput, plan: LessonActivityPlan): LeveledCell {
  const topic = input.objectiveTexts.filter(Boolean).join(" ") || "General practice";
  const full = plan.profile.supportLadder === "full";
  const choiceCount = plan.limits.maxChoices;
  for (let n = 0; n < 4000; n += 1) {
    const skillCode = `C9.EXAMPLE.${n}`;
    const base: LeveledCell = {
      tutorSlug: input.tutorSlug, subject: "General", skillCode, topic, gradeTarget: input.gradeTarget, deliveryLevel: input.deliveryLevel,
      functioningLevel: "STANDARD", difficultyBand: "on_grade", locale: "en", accessPlanClass: input.accessClass, brainContext: {},
    };
    const cell: LeveledCell = full
      ? {
          ...base,
          learnerContext: buildGenerationLearnerContext({
            lookup: { status: "none_on_file" }, accessPlan: { ...IMMEDIATE_HINTS, choiceCount }, functioningLevel: "STANDARD", activeAccommodations: [],
            interestTheme: null, iep: { state: "not_read" }, lesson: { subject: "General", skillCode, standardCodes: [] },
          }),
        }
      : base;
    if (shape(activityPlanForCell(cell)) === shape(plan)) return cell;
  }
  throw new Error(`no cell reproduces the fixture plan ${JSON.stringify(input)}`);
}

function keyedStore() {
  const rows = new Map<string, any>();
  const store: ScriptStore = {
    loadActive: async (cell) => rows.get(scriptGroundingKey(cell)) ?? null,
    save: async (cell, row) => {
      const id = `row-${rows.size + 1}`;
      rows.set(row.groundingKey ?? scriptGroundingKey(cell), {
        id, template: JSON.parse(JSON.stringify(row.template)), model: row.model, qualityLog: row.qualityLog, safetyGateResult: row.safetyGateResult,
        contentHash: row.contentHash, createdAt: new Date("2026-11-01T00:00:00Z"), generationInputs: row.generationInputs,
      });
      return { id };
    },
  };
  return { store, rows };
}

const HARD_GATES = ["exact-target", "answer-key-structure", "scaffold-rungs", "render-capability", "reflection-interaction", "activity-contract"];

beforeEach(() => {
  process.env.AIVO_LESSON_SCRIPT_MODE = "llm_required";
  delete process.env.AIVO_FEATURE_GENERATED_LESSONS;
});

test("the fixture carries an example for every case (regenerate from ai-svc if this fails)", () => {
  assert.ok(FIXTURE.cases.length >= 10);
  for (const c of FIXTURE.cases) assert.ok(c.example, `${c.name}: no example; run the ai-svc suite with UPDATE_GENERATED_ACTIVITY_FIXTURE=1`);
});

for (const c of FIXTURE.cases) {
  test(`prompt example passes the parser, every serving gate and the cache read: ${c.name}`, async () => {
    const cell = cellFor(c.input, c.plan);
    assert.equal(c.example!.skillCode, SKILL_PLACEHOLDER);
    const example = { ...c.example!, skillCode: cell.skillCode };

    // 1. The parser: realize the templates, then lessonSchema.
    const parsed = parseGeneratedTemplate(example, cell);
    assert.equal(parsed.rejection, null, JSON.stringify(parsed.rejection));
    assert.ok(lessonSchema.safeParse(parsed.template!.lesson).success);

    // 2. Every serving gate, on the realized lesson.
    const { verdicts, hardFailure } = runGroundingGates({
      lesson: parsed.template!.lesson, target: { skillCode: cell.skillCode }, servedSkillCode: parsed.template!.skillCode,
      declaredByModel: { skillCode: example.skillCode }, pinnedSources: [], citedSourceChunkIds: [],
      activity: { plan: activityPlanForCell(cell), tutorSlug: cell.tutorSlug, skillCode: cell.skillCode, subject: cell.subject },
    });
    const byKey = Object.fromEntries(verdicts.map((v) => [v.validatorKey, v]));
    for (const key of HARD_GATES) assert.equal(byKey[key]!.verdict, "pass", `${key}: ${byKey[key]!.note}`);
    assert.equal(hardFailure, false);

    // 2b. Lesson-mode prompt examples must also satisfy the LS4 participation gate
    // (including the 3-option floor on keyed choices for standard accessClass).
    if (c.input.tutorSlug !== "homework") {
      const { participationGateCheck } = await import("../src/services/participation-gate.js");
      const participation = participationGateCheck(parsed.template!.lesson, {
        authoredLegacy: false,
        reducedChoices: c.plan.accessClass === "reduced_choices",
        aacFirst: c.plan.accessClass === "aac_first",
      });
      assert.equal(participation.status, "passed", `participation failed for ${c.name}: ${participation.note}`);
    }

    // 3. The generation path end to end, then the cache-read path.
    const { store, rows } = keyedStore();
    let calls = 0;
    const generate = (async () => {
      calls += 1;
      return { content: JSON.stringify(example), model: "prompt-example", promptTokens: 1, completionTokens: 1, qualityScore: 1, qualityGatePassed: true, qualityGateLog: {} };
    }) as never;
    const fresh = await resolveLeveledTemplate(store, cell, LOG, generate);
    assert.equal(fresh.outcome, "generated", JSON.stringify(fresh));
    if (fresh.outcome !== "generated") return;
    assert.equal(fresh.serveState, "fresh");
    assert.equal(rows.size, 1);

    const cached = await resolveLeveledTemplate(store, cell, LOG, generate);
    assert.equal(cached.outcome, "generated", JSON.stringify(cached));
    if (cached.outcome !== "generated") return;
    assert.equal(cached.serveState, "cached");
    assert.equal(cached.cacheHit, true);
    assert.equal(calls, 1, "the cache read ran no generation");
    assert.equal(cached.contentHash, fresh.contentHash);
    assert.deepEqual(cached.template.lesson, fresh.template.lesson);
    assert.equal(cached.groundingReceipt.hardFailure, false);

    // The wire lesson carries the work contract without its server-held parts.
    const wire = projectLessonForClient(cached.template.lesson);
    for (const step of wire.steps) {
      if (!step.activity) continue;
      assert.equal("rubric" in step.activity, false);
      assert.equal("content" in step.activity, false);
      // The studio projection is there for every kind that maps onto a studio action, and parses.
      const action = STUDIO_ACTION_BY_TEMPLATE[step.activity.template.id];
      assert.equal(step.studioTask?.action ?? null, action, `${step.id} ${step.activity.template.id}`);
      if (step.studioTask) assert.deepEqual(studioTaskV1Schema.parse(step.studioTask), step.studioTask);
    }
    assert.doesNotMatch(JSON.stringify(wire), /"correct":true/);
  });
}

test("the 1.1.0 prompt example (four multiple-choice steps, a reflection with nothing to press) is rejected by the same gates", () => {
  // The example lesson-shell/1.1.0 showed the model, with its placeholders.
  const old = {
    title: "friendly lesson title", objective: "adult-facing objective aligned to the grade target", why: "one learner-facing sentence: why this matters",
    already: ["2-3 things the learner already knows that this builds on"], byEnd: "By the end you'll ... (learner-facing goal)", skillCode: "4.NF.2",
    steps: [
      { id: "s1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
      { id: "s2", stage: "ready", kind: "mcq", prompt: "warm-up recall question", simplePrompt: "simpler wording", choices: [{ t: "...", correct: true }, { t: "..." }, { t: "..." }], hints: ["gentle hint"], brainWhy: "why this warm-up", masteryDelta: 6 },
      { id: "s3", stage: "learn", kind: "teach", prompt: "teach the concept in 2-4 short sentences", hints: [], brainWhy: "why we teach it this way" },
      { id: "s4", stage: "guided", kind: "guided", prompt: "solve one together, step by step", simplePrompt: "simpler wording", choices: [{ t: "...", correct: true }, { t: "..." }], hints: ["hint 1", "hint 2"], anotherWay: "a second representation of the same idea", masteryDelta: 8 },
      { id: "s5", stage: "practice", kind: "mcq", prompt: "core practice question", simplePrompt: "simpler wording", choices: [{ t: "...", correct: true }, { t: "..." }, { t: "..." }], hints: ["hint"], difficultyTier: "core", masteryDelta: 10, feedbackRight: "specific praise" },
      { id: "s6", stage: "practice", kind: "mcq", prompt: "stretch question one notch harder", simplePrompt: "guided version of the same question", choices: [{ t: "...", correct: true }, { t: "..." }, { t: "..." }], hints: ["hint"], difficultyTier: "challenge", brainWhy: "You were ready for a challenge.", masteryDelta: 12 },
      { id: "s7", stage: "show", kind: "mcq", prompt: "show what you know", choices: [{ t: "...", correct: true }, { t: "..." }, { t: "..." }], hints: [], isCheck: true, masteryDelta: 12 },
      { id: "s8", stage: "reflect", kind: "reflect", prompt: "one-sentence reflection prompt", hints: [] },
      { id: "s9", stage: "reflect", kind: "exit", prompt: "warm goodbye + what comes next", hints: [] },
    ],
    nextUp: "learner-facing teaser for the next lesson", homeworkTie: null,
  };
  const lesson = lessonSchema.parse(old);
  const { verdicts, hardFailure } = runGroundingGates({ lesson, target: { skillCode: "4.NF.2" }, servedSkillCode: "4.NF.2", pinnedSources: [], citedSourceChunkIds: [] });
  const byKey = Object.fromEntries(verdicts.map((v) => [v.validatorKey, v]));
  assert.equal(hardFailure, true);
  // Its Show item has no simplePrompt, no hint and no reduced set.
  assert.equal(byKey["scaffold-rungs"]!.verdict, "fail");
  assert.match(byKey["scaffold-rungs"]!.note, /step s7: no simplePrompt/);
  assert.match(byKey["scaffold-rungs"]!.note, /step s7: no hint/);
  // Its distractors repeat the keyed choice's text.
  assert.equal(byKey["answer-key-structure"]!.verdict, "fail");
  // Its reflection and its exit have nothing to press.
  assert.equal(byKey["reflection-interaction"]!.verdict, "fail");
  assert.match(byKey["render-capability"]!.note, /step s8/);
  assert.match(byKey["render-capability"]!.note, /step s9/);
  // And as a generation for a real cell it is not the planned templates at all.
  const cell: LeveledCell = {
    tutorSlug: "nova", subject: "Mathematics", skillCode: "4.NF.2", topic: "Comparing fractions", gradeTarget: "4", deliveryLevel: "2",
    functioningLevel: "STANDARD", difficultyBand: "below_grade", locale: "en", accessPlanClass: "standard", brainContext: {},
  };
  assert.equal(parseGeneratedTemplate(old, cell).rejection?.stage, "activity");
});
