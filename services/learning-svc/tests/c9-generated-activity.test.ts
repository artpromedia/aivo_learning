/**
 * C9 — generated activities matched to the learning objective, through the
 * real generation path: `resolveLeveledTemplate` (plan → request → realize →
 * lessonSchema → serving gates → store) and its cache-read path.
 *
 * EVERY lesson in this file is a STUB GENERATION (canned content, no model):
 * `stubLessonFor` / `stubGenerateFor` build the JSON a model is asked for
 * under the cell's own activity plan. The file proves what the pipeline
 * accepts, rejects and records. It proves nothing about what a live model
 * writes; that is a separate, unrun evaluation.
 *
 * Covered: several seeds, subjects, grade bands, access profiles and both
 * request locales; missing choices, hints and reduced sets; invalid
 * artifacts; objective mismatch; access-induced loss of the work surface;
 * cache reads (including a tampered row and an unregistered template
 * version); old content versions; fresh / cached / authored / withheld;
 * grade goals under simplified instructions; unassessed work and its skip;
 * and the learner profile and IEP inputs (no IEP, an IEP link with
 * accommodations, another response method) with their privacy rules.
 */
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import {
  TUTOR_SHELLS,
  activityAllowsSkip,
  classifyLearnerWork,
  getActivityTemplate,
  portfolioDemandCoverage,
  projectLessonForClient,
  scoreAnswer,
  type Step,
} from "@aivo/lesson-shell";
import { buildLessonInstructionContract, type AccessPlan } from "@aivo/pedagogy";
import type { GoverningProfileLookup } from "@aivo/db";
import { activityPlanForCell, lessonServeState } from "../src/services/generated-activity.js";
import {
  buildGenerationLearnerContext,
  learnerContextKeyPart,
  loadGovernedIepLinks,
  projectGoalLinks,
  type GenerationLearnerContext,
} from "../src/services/generation-learner-context.js";
import { GROUNDING_GATES_VERSION, runActivityContractGate } from "../src/services/grounding-gates.js";
import {
  LESSON_PROMPT_VERSION,
  generatedScriptLocaleFor,
  parseGeneratedTemplate,
  resolveLeveledTemplate,
  scriptGroundingKey,
  type LeveledCell,
  type ScriptStore,
} from "../src/services/lesson-script-generator.js";
import { FRACTIONS_PACK, stubLessonForPlan } from "../evals/stub-activity-lesson.js";
import { STUB_GENERATION_LABEL, stubGenerateFor, stubLessonFor, stubStep, type RawStubLesson } from "./helpers/c9-stub-lesson.js";

assert.match(STUB_GENERATION_LABEL, /no model/);

const LOG = { warn: () => {}, info: () => {} };

function cell(over: Partial<LeveledCell> = {}): LeveledCell {
  return {
    tutorSlug: "nova", subject: "Mathematics", skillCode: "4.NF.2", topic: "Comparing fractions", gradeTarget: "4", deliveryLevel: "4",
    functioningLevel: "STANDARD", difficultyBand: "on_grade", locale: "en", accessPlanClass: "standard", brainContext: {}, ...over,
  };
}

function keyedStore() {
  const rows = new Map<string, any>();
  const store: ScriptStore = {
    loadActive: async (c) => rows.get(scriptGroundingKey(c)) ?? null,
    save: async (c, row) => {
      const id = `row-${rows.size + 1}`;
      rows.set(row.groundingKey ?? scriptGroundingKey(c), {
        id, template: JSON.parse(JSON.stringify(row.template)), model: row.model, qualityLog: row.qualityLog, safetyGateResult: row.safetyGateResult,
        contentHash: row.contentHash, createdAt: new Date("2026-11-01T00:00:00Z"), generationInputs: row.generationInputs,
      });
      return { id };
    },
  };
  return { store, rows };
}

/** Resolve one cell with a stub generation that has one thing broken. */
async function resolveBroken(c: LeveledCell, edit: (lesson: RawStubLesson) => void) {
  const { store, rows } = keyedStore();
  const { generate } = stubGenerateFor({ edit });
  const out = await resolveLeveledTemplate(store, c, LOG, generate);
  assert.equal(rows.size, 0, "a rejected generation is never cached");
  assert.equal(out.outcome, "failed");
  return out as Extract<typeof out, { outcome: "failed" }>;
}

/** A skill code whose cell plans the wanted first-practice template. */
function cellPlanning(base: Partial<LeveledCell>, wanted: (templates: string[]) => boolean): LeveledCell {
  for (let n = 0; n < 4000; n += 1) {
    const candidate = cell({ ...base, skillCode: `C9.PLAN.${n}` });
    if (wanted(activityPlanForCell(candidate).slots.map((slot) => slot.template?.id ?? slot.kind))) return candidate;
  }
  throw new Error("no cell plans that");
}

beforeEach(() => {
  process.env.AIVO_LESSON_SCRIPT_MODE = "llm_required";
  delete process.env.AIVO_FEATURE_GENERATED_LESSONS;
});

/* -------------------------------------------------------------------------- */
/* The matrix                                                                  */
/* -------------------------------------------------------------------------- */

const TUTORS: Array<[string, string, string]> = [
  ["nova", "Mathematics", "Comparing fractions"],
  ["sage", "Reading & Writing", "Finding the main idea"],
  ["spark", "Science", "What plants need"],
  ["chrono", "Social Studies", "Timelines and sources"],
  ["harmony", "Feelings & SEL", "Naming big feelings"],
  ["muse", "Art", "Color and mood"],
];
const GRADES = ["K", "2", "5", "7", "10"];
const ACCESS = ["standard", "reduced_choices", "aac_first"] as const;
const LOCALES = ["en", "es"];
const SKILL_SEEDS = ["A", "B", "C"];

test("stub generations for every subject, grade band, access profile, locale and seed are served fresh, then from the cache", async () => {
  const plans = [];
  let resolved = 0;
  for (const [tutorSlug, subject, topic] of TUTORS)
    for (const gradeTarget of GRADES)
      for (const accessPlanClass of ACCESS)
        for (const locale of LOCALES)
          for (const seed of SKILL_SEEDS) {
            const c = cell({ tutorSlug, subject, topic, gradeTarget, deliveryLevel: gradeTarget, accessPlanClass, locale, skillCode: `C9.${tutorSlug}.${gradeTarget}.${seed}` });
            const where = `${tutorSlug} g${gradeTarget} ${accessPlanClass} ${locale} ${seed}`;
            const { store } = keyedStore();
            const { generate, calls } = stubGenerateFor();
            const fresh = await resolveLeveledTemplate(store, c, LOG, generate);
            assert.equal(fresh.outcome, "generated", `${where}: ${JSON.stringify(fresh)}`);
            if (fresh.outcome !== "generated") continue;
            const cached = await resolveLeveledTemplate(store, c, LOG, generate);
            assert.equal(cached.outcome, "generated", `${where} (cache read): ${JSON.stringify(cached)}`);
            if (cached.outcome !== "generated") continue;
            resolved += 1;
            assert.deepEqual([fresh.serveState, cached.serveState, calls.length], ["fresh", "cached", 1], where);
            assert.equal(cached.contentHash, fresh.contentHash, where);

            const plan = activityPlanForCell(c);
            plans.push(plan);
            // The request names the language only when the locale is one generation may write.
            const servedLocale = generatedScriptLocaleFor(locale, tutorSlug);
            assert.equal(calls[0]!.responseLanguage, servedLocale === "en" ? undefined : servedLocale, where);
            assert.deepEqual(calls[0]!.activityPlan, plan, where);

            const steps = fresh.template.lesson.steps;
            for (const step of steps) {
              if (step.kind === "welcome" || step.kind === "teach") continue;
              assert.ok(step.activity, `${where} ${step.id}: every response step carries its work contract`);
              const template = getActivityTemplate(step.activity!.template)!;
              // Unsupported independent work stays unassessed: no mastery, and it may be passed.
              if (template.scoring === "unscored") {
                assert.equal(step.masteryDelta ?? 0, 0, `${where} ${step.id}`);
                assert.equal(activityAllowsSkip(step), true, `${where} ${step.id}`);
              } else {
                assert.equal(activityAllowsSkip(step), false, `${where} ${step.id}`);
                assert.ok(step.simplePrompt && step.hints.length > 0, `${where} ${step.id}: support ladder`);
              }
              if (step.kind === "reflect" || step.kind === "checkin") {
                assert.ok((step.choices ?? []).length >= 2 && !(step.choices ?? []).some((choice) => choice.correct), `${where} ${step.id}`);
              }
              if (accessPlanClass === "aac_first") assert.ok(["mcq", "guided", "checkin", "reflect"].includes(step.kind), `${where} ${step.id}: ${step.kind}`);
              if (accessPlanClass !== "standard") assert.ok((step.choices ?? []).length <= 2, `${where} ${step.id}`);
            }
            const check = steps.find((step) => step.isCheck)!;
            assert.equal(check.id, plan.checkSlotId, where);
            assert.equal(check.activity!.responseBinding.scoring, "keyed", where);
            // No lesson asks one learner to draw AND to speak or type.
            assert.ok(steps.filter((step) => step.kind === "ink" || step.kind === "speak").length <= 1, where);
            // Nothing server-held reaches the wire.
            const wire = JSON.stringify(projectLessonForClient(fresh.template.lesson));
            assert.doesNotMatch(wire, /"correct":true|"rubric"|"lookFor"|"masteryDelta"/, where);
          }
  assert.equal(resolved, TUTORS.length * GRADES.length * ACCESS.length * LOCALES.length * SKILL_SEEDS.length);
  // The standard-access portfolio exercises all three: drawing, manipulation, explanation.
  assert.deepEqual(portfolioDemandCoverage(plans.filter((plan) => plan.accessClass === "standard")), { drawing: true, manipulation: true, explanation: true });
});

test("the same cell under other seeds gives other valid lessons (the plan is checked, not one fixed sequence)", () => {
  const c = cell({ gradeTarget: "7", deliveryLevel: "7", tutorSlug: "sage", subject: "Reading & Writing", topic: "Reading closely" });
  const shapes = new Set<string>();
  for (let seed = 0; seed < 15; seed += 1) {
    const plan = activityPlanForCell(c, { seed });
    const parsed = parseGeneratedTemplate(stubLessonFor(c, { seed }), c, plan);
    assert.equal(parsed.rejection, null, `seed ${seed}: ${JSON.stringify(parsed.rejection)}`);
    const verdict = runActivityContractGate(parsed.template!.lesson, { plan, tutorSlug: c.tutorSlug, skillCode: c.skillCode, subject: c.subject });
    assert.equal(verdict.verdict, "pass", `seed ${seed}: ${verdict.note}`);
    shapes.add(plan.slots.map((slot) => slot.template?.id ?? slot.kind).join(","));
  }
  assert.ok(shapes.size >= 3, `only ${shapes.size} distinct lesson shapes across 15 seeds`);
});

/* -------------------------------------------------------------------------- */
/* What the validator rejects                                                  */
/* -------------------------------------------------------------------------- */

test("missing choices: a keyed question without them is schema-invalid; a reflection without them has no interaction", async () => {
  const c = cell();
  const noKeyed = await resolveBroken(c, (lesson) => { delete stubStep(lesson, (s) => s.kind === "mcq").choices; });
  assert.equal(noKeyed.reason, "schema_invalid");
  const noneLeft = await resolveBroken(c, (lesson) => { stubStep(lesson, (s) => s.kind === "mcq").choices = []; });
  assert.equal(noneLeft.reason, "schema_invalid");
  const acknowledgeOnly = await resolveBroken(c, (lesson) => { delete stubStep(lesson, (s) => s.kind === "reflect").choices; });
  assert.equal(acknowledgeOnly.reason, "grounding_gate_failed");
  assert.match(acknowledgeOnly.detail ?? "", /reflection-interaction: step s8/);
  assert.match(acknowledgeOnly.detail ?? "", /render-capability: step s8/);
  const keyedReflection = await resolveBroken(c, (lesson) => { stubStep(lesson, (s) => s.kind === "reflect").choices[0].correct = true; });
  assert.match(keyedReflection.detail ?? "", /a reflection is never scored/);
});

test("missing hints or simplePrompt on any scored step, the check included, fails the scaffold gate", async () => {
  const c = cell();
  const noHint = await resolveBroken(c, (lesson) => { stubStep(lesson, (s) => s.isCheck === true).hints = []; });
  assert.equal(noHint.reason, "grounding_gate_failed");
  assert.match(noHint.detail ?? "", /scaffold-rungs: step s7: no hint/);
  const noSimple = await resolveBroken(c, (lesson) => { delete stubStep(lesson, (s) => s.kind === "manipulate").simplePrompt; });
  assert.match(noSimple.detail ?? "", /scaffold-rungs: step \w+: no simplePrompt/);
});

test("reduced sets: a missing or key-less reduced subset, and a set too large for a reduced-choice plan, are refused", async () => {
  const c = cell();
  const missing = await resolveBroken(c, (lesson) => { delete stubStep(lesson, (s) => s.kind === "mcq" && s.choices.length > 2).reduced; });
  assert.match(missing.detail ?? "", /scaffold-rungs: step s2: no valid reduced choice subset/);
  const keyless = await resolveBroken(c, (lesson) => { stubStep(lesson, (s) => s.kind === "mcq" && s.choices.length > 2).reduced = [1, 2]; });
  assert.match(keyless.detail ?? "", /no valid reduced choice subset/);

  const reduced = cellPlanning({ accessPlanClass: "reduced_choices" }, (t) => t.includes("sort-into-groups"));
  const tooMany = await resolveBroken(reduced, (lesson) => {
    const sort = stubStep(lesson, (s) => s.kind === "manipulate" && !s.isCheck);
    sort.activity.items.push({ label: "a snail", group: "a" }, { label: "a nail", group: "b" });
  });
  assert.match(tooMany.detail ?? "", /activity-contract: step \w+: 6 items to sort; 4 to 4 are allowed/);
  const threeChoices = await resolveBroken(reduced, (lesson) => {
    const mcq = stubStep(lesson, (s) => s.kind === "mcq");
    mcq.choices.push({ t: "one more wrong answer" });
    mcq.reduced = [0, 1];
  });
  assert.match(threeChoices.detail ?? "", /3 choices; the plan allows at most 2/);
});

test("invalid artifacts are refused with a typed reason and never patched", async () => {
  const c = cell();
  {
    const { store, rows } = keyedStore();
    const generate = (async () => ({ content: "Sure! Here is a lesson.", model: "stub-generation", promptTokens: 1, completionTokens: 1, qualityScore: 1, qualityGatePassed: true, qualityGateLog: {} })) as never;
    const out = await resolveLeveledTemplate(store, c, LOG, generate);
    assert.deepEqual([out.outcome, (out as { reason?: string }).reason, rows.size], ["failed", "invalid_json", 0]);
  }
  const cases: Array<[string, (lesson: RawStubLesson) => void, RegExp]> = [
    ["an unknown template", (l) => { stubStep(l, (s) => s.kind === "manipulate").activity.template = "trace-the-letters@1"; }, /activity: step \w+: activity template "trace-the-letters@1" is not the planned/],
    ["a template version this build does not hold", (l) => { stubStep(l, (s) => s.kind === "manipulate").activity.template = "sort-into-groups@2"; }, /"sort-into-groups@2" is not the planned "sort-into-groups@1"/],
    ["no activity block", (l) => { delete stubStep(l, (s) => s.kind === "guided").activity; }, /step s4: no activity block/],
    ["a scene written by the model", (l) => { stubStep(l, (s) => s.kind === "manipulate").scene = { sceneId: "x" }; }, /the scene is compiled from the activity content/],
    ["malformed content", (l) => { stubStep(l, (s) => s.kind === "manipulate").activity.groups[0].id = "x"; }, /activity content is malformed \(groups\.0\.id:[a-z_]+\)/],
    ["an unknown content slot", (l) => { stubStep(l, (s) => s.kind === "manipulate").activity.answerKey = "a"; }, /activity content is malformed/],
    ["a sort item label past the 40-character cap", (l) => { stubStep(l, (s) => s.kind === "manipulate").activity.items[0].label = "Mia ate 2/8 of a pizza and Leo ate 3/8 of it"; }, /activity content is malformed \(items\.0\.label:too_big\)/],
    ["an extra step", (l) => { l.steps.push({ id: "s9", stage: "reflect", kind: "exit", prompt: "Bye", hints: [] }); }, /lesson has 9 steps; the plan has 8/],
    ["a renamed step", (l) => { l.steps[4]!.id = "practice-1"; }, /step s5: id is "practice-1"/],
  ];
  for (const [name, edit, detail] of cases) {
    const out = await resolveBroken(c, edit);
    assert.equal(out.reason, "schema_invalid", name);
    assert.match(out.detail ?? "", detail, name);
  }
  const rules: Array<[string, LeveledCell, (lesson: RawStubLesson) => void, RegExp]> = [
    ["an unscored drawing that claims mastery", cellPlanning({ gradeTarget: "2", deliveryLevel: "2" }, (t) => t.includes("draw-to-show")), (l) => { stubStep(l, (s) => s.kind === "ink").masteryDelta = 10; }, /an unscored step must not carry masteryDelta/],
    ["a drawing with no accessible equivalent", cellPlanning({ gradeTarget: "2", deliveryLevel: "2" }, (t) => t.includes("draw-to-show")), (l) => { delete stubStep(l, (s) => s.kind === "ink").activity.describeInstead; }, /no describeInstead \(the drawing has no accessible equivalent\)/],
    ["an explanation with no editable starter", cellPlanning({ gradeTarget: "10", deliveryLevel: "10" }, (t) => t.includes("explain-your-thinking")), (l) => { delete stubStep(l, (s) => s.kind === "speak").activity.frames; }, /no frames \(the explanation has no editable starter\)/],
    ["items listed in the answer order", cellPlanning({ gradeTarget: "2", deliveryLevel: "2" }, (t) => t[4] === "put-in-order"), (l) => { stubStep(l, (s) => s.kind === "order" && !s.isCheck).answer = [0, 1, 2]; }, /the items are listed in the answer order/],
    ["evidence that is not in the passage", cellPlanning({ gradeTarget: "7", deliveryLevel: "7", tutorSlug: "sage", subject: "Reading & Writing", topic: "Reading closely" }, (t) => t[4] === "find-the-evidence"), (l) => { stubStep(l, (s) => s.visual?.type === "passage" && !s.isCheck).choices[1].t = "A sentence that is not in the passage."; }, /a choice is not a sentence of the passage/],
    ["a check that reuses the practice items", cellPlanning({ gradeTarget: "2", deliveryLevel: "2" }, (t) => t[4] === "sort-into-groups"), (l) => { const practice = stubStep(l, (s) => s.kind === "manipulate" && !s.isCheck); stubStep(l, (s) => s.kind === "manipulate" && s.isCheck).activity.items = practice.activity.items; }, /the independent check reuses the items of s5/],
    ["a check that repeats a practice prompt", cell(), (l) => { stubStep(l, (s) => s.isCheck === true).prompt = l.steps[4]!.prompt; }, /the independent check repeats the prompt of s5/],
  ];
  for (const [name, c2, edit, detail] of rules) {
    const out = await resolveBroken(c2, edit);
    assert.equal(out.reason, "grounding_gate_failed", `${name}: ${out.detail}`);
    assert.match(out.detail ?? "", detail, name);
  }
});

test("objective mismatch: another concept, another declared skill, or another kind of evidence than the objective asks for", async () => {
  // Fraction content under a whole-number word-problem objective, ids echoed.
  const wordProblems = cell({ skillCode: "ccss-math.4.OA.A.3", topic: "Solve multistep word problems posed with whole numbers using the four operations" });
  {
    const { store, rows } = keyedStore();
    const generate = (async (params: Record<string, any>) => ({
      content: JSON.stringify(stubLessonForPlan(params.activityPlan, { skillCode: wordProblems.skillCode, gradeTarget: "4", pack: FRACTIONS_PACK })),
      model: "stub-generation", promptTokens: 1, completionTokens: 1, qualityScore: 1, qualityGatePassed: true, qualityGateLog: {},
    })) as never;
    const out = await resolveLeveledTemplate(store, wordProblems, LOG, generate);
    assert.deepEqual([out.outcome, (out as { reason?: string }).reason, rows.size], ["failed", "grounding_gate_failed", 0]);
    assert.match((out as { detail?: string }).detail ?? "", /objective-alignment/);
  }
  // The model says it taught another skill.
  const drifted = await resolveBroken(cell(), (lesson) => { lesson.skillCode = "6.RP.3"; });
  assert.match(drifted.detail ?? "", /exact-target/);
  // The objective asks the learner to SORT; a lesson that only asks them to order is not it.
  const sorting = cell({ gradeTarget: "2", deliveryLevel: "2", topic: "Sort shapes by their attributes" });
  assert.equal(activityPlanForCell(sorting).evidence.primary, "sort");
  assert.equal(activityPlanForCell(sorting).evidence.source, "objective_text");
  const ordered = await resolveBroken(sorting, (lesson) => {
    const sort = stubStep(lesson, (s) => s.kind === "manipulate" && !s.isCheck);
    Object.assign(sort, { kind: "order", items: [{ t: "second" }, { t: "first" }, { t: "third" }], answer: [1, 0, 2], activity: { template: "put-in-order@1" } });
  });
  assert.equal(ordered.reason, "schema_invalid");
  assert.match(ordered.detail ?? "", /step s5: kind "order" is not the planned "manipulate"/);
});

test("access-induced loss of the work surface: an AAC-first cell is planned choice alternates and refuses any other surface", async () => {
  const standard = cellPlanning({ gradeTarget: "2", deliveryLevel: "2" }, (t) => t[4] === "sort-into-groups" && t[5] === "draw-to-show");
  const aac: LeveledCell = { ...standard, accessPlanClass: "aac_first" };
  const plan = activityPlanForCell(aac);
  // Same objective, same slots; the two surfaces a switch cannot reach are alternates.
  assert.deepEqual(plan.slots[4]!.alternateOf, { template: { id: "sort-into-groups", version: 1 }, reason: "access_surface_unavailable" });
  assert.deepEqual(plan.slots[5]!.alternateOf, { template: { id: "draw-to-show", version: 1 }, reason: "access_surface_unavailable" });
  assert.equal(plan.evidence.primary, activityPlanForCell(standard).evidence.primary);

  const { store } = keyedStore();
  const served = await resolveLeveledTemplate(store, aac, LOG, stubGenerateFor().generate);
  assert.equal(served.outcome, "generated");
  if (served.outcome !== "generated") return;
  const s5 = served.template.lesson.steps[4]!;
  // The block says what the construct asked for and how this step collects it.
  assert.deepEqual([s5.kind, s5.activity!.demand, s5.activity!.responseForm, s5.activity!.alternateOf?.reason], ["mcq", "manipulation", "selection", "access_surface_unavailable"]);
  assert.ok(s5.activity!.responseBinding.modes.includes("switch") && s5.activity!.responseBinding.modes.includes("aac"));

  // A lesson written with the drag surface for this learner is refused.
  const drawn = await resolveBroken(aac, (lesson) => { Object.assign(lesson.steps[5]!, stubLessonFor(standard).steps[5]); });
  assert.equal(drawn.reason, "schema_invalid");
  assert.match(drawn.detail ?? "", /step s6: kind "ink" is not the planned "mcq"/);

  // A script cached for the standard cell is another cell: never read for the AAC-first one.
  const shared = keyedStore();
  const forStandard = await resolveLeveledTemplate(shared.store, standard, LOG, stubGenerateFor().generate);
  assert.equal(forStandard.outcome, "generated");
  assert.notEqual(scriptGroundingKey(standard), scriptGroundingKey(aac));
  // Even handed that row directly, the read refuses it.
  const row = [...shared.rows.values()][0];
  const leaky: ScriptStore = { loadActive: async () => row, save: async () => ({ id: "never" }) };
  const refused = await resolveLeveledTemplate(leaky, aac, LOG, stubGenerateFor().generate);
  assert.deepEqual([refused.outcome, (refused as { reason?: string }).reason], ["failed", "cached_inputs_mismatch"]);
  // And judged against the AAC-first access class, its surfaces have no work surface.
  if (forStandard.outcome === "generated") {
    const verdict = runActivityContractGate(forStandard.template.lesson, { plan: { ...activityPlanForCell(standard), accessClass: "aac_first" }, tutorSlug: "nova", skillCode: standard.skillCode, subject: standard.subject });
    assert.equal(verdict.verdict, "fail");
    assert.match(verdict.note, /carrier "manipulate" has no work surface for this access class \(access_surface_unavailable\)/);
    assert.match(verdict.note, /carrier "ink" has no work surface/);
  }
});

/* -------------------------------------------------------------------------- */
/* Cache reads, old versions, serve states                                     */
/* -------------------------------------------------------------------------- */

test("a cached row is re-checked on every read: an edited work contract, scene or key, or an unregistered template version, is refused", async () => {
  const c = cellPlanning({ gradeTarget: "2", deliveryLevel: "2" }, (t) => t[4] === "sort-into-groups" && t[5] === "draw-to-show");
  const tampers: Array<[string, (steps: any[]) => void, RegExp]> = [
    ["a drawing re-labelled as scored", (steps) => { steps[5].activity.responseBinding.scoring = "keyed"; }, /step s6: the stored work contract is not what the template derives/],
    ["a rubric edited after the fact", (steps) => { steps[5].activity.rubric.criteria = [{ id: "look-1", text: "Anything counts." }]; }, /step s6: the stored work contract is not what the template derives/],
    ["a scene edited after the fact", (steps) => { steps[4].scene.sources[0].category = "b"; }, /step s5: the stored scene is not what the template compiles/],
    ["a template version this build does not hold", (steps) => { steps[4].activity.template.version = 2; }, /template "sort-into-groups@2" is not registered in this build/],
    ["a reflection stripped of its choices", (steps) => { steps[7].choices = []; }, /reflection-interaction|render-capability/],
  ];
  for (const [name, tamper, detail] of tampers) {
    const { store, rows } = keyedStore();
    const fresh = await resolveLeveledTemplate(store, c, LOG, stubGenerateFor().generate);
    assert.equal(fresh.outcome, "generated", name);
    const row = [...rows.values()][0];
    tamper(row.template.lesson.steps);
    const { generate, calls } = stubGenerateFor();
    const read = await resolveLeveledTemplate(store, c, LOG, generate);
    assert.equal(read.outcome, "failed", name);
    assert.equal((read as { reason?: string }).reason, "grounding_gate_failed", name);
    assert.match((read as { detail?: string }).detail ?? "", detail, name);
    assert.equal(calls.length, 0, `${name}: a refused cache row is not silently regenerated over`);
  }
});

test("old content versions are kept: a script written under an earlier prompt contract is neither served nor overwritten", async () => {
  const c = cell();
  // CR-E: the IEP goal summary (2.1.0) and reviewed source material (2.2.0) joined the prompt, LS4 aligned
  // work-it-together@1 choice counts (2.3.0), objective-coverage/label rules joined (2.4.0), the
  // label caps were stated (2.5.0), DV1-3 removed the legacy functioning-level label (2.6.0), and the
  // disclosure gate joined the set (/5).
  assert.equal(LESSON_PROMPT_VERSION, "lesson-shell/2.7.0");
  assert.equal(GROUNDING_GATES_VERSION, "grounding-gates/5");
  const { store, rows } = keyedStore();
  // A row as lesson-shell/1.1.0 wrote it: the fixed sequence, keyed under that version's grounding key.
  const legacyKey = "sha256:" + "1".repeat(64);
  const legacy = {
    id: "legacy-row",
    template: { lesson: { title: "Old", objective: "o", why: "w", already: [], byEnd: "b", skillCode: c.skillCode, nextUp: "n", homeworkTie: null, steps: [
      { id: "s1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
      { id: "s2", stage: "practice", kind: "mcq", prompt: "Which part is bigger?", simplePrompt: "Which?", choices: [{ t: "one half", correct: true }, { t: "one fourth" }], hints: ["Look."], masteryDelta: 10 },
      { id: "s3", stage: "reflect", kind: "reflect", prompt: "What did you learn?", hints: [] },
    ] } },
    model: "old-model", qualityLog: {}, safetyGateResult: null, contentHash: "sha256:" + "2".repeat(64), createdAt: new Date("2026-06-01T00:00:00Z"),
    generationInputs: { groundingKey: legacyKey, promptVersion: "lesson-shell/1.1.0", groundingGatesVersion: "grounding-gates/3" },
  };
  rows.set(legacyKey, legacy);
  const before = JSON.stringify(legacy);

  const out = await resolveLeveledTemplate(store, c, LOG, stubGenerateFor().generate);
  assert.equal(out.outcome, "generated");
  assert.equal(rows.size, 2, "the new script is stored beside the old one");
  assert.equal(JSON.stringify(rows.get(legacyKey)), before, "the old row is untouched");
  assert.notEqual(scriptGroundingKey(c), legacyKey);
  // A store that hands the old row back for this cell does not get it served.
  const handsBack: ScriptStore = { loadActive: async () => legacy as never, save: async () => ({ id: "never" }) };
  const refused = await resolveLeveledTemplate(handsBack, c, LOG, stubGenerateFor().generate);
  assert.deepEqual([refused.outcome, (refused as { reason?: string }).reason], ["failed", "cached_invalid"]);
  // The new row records which templates, and which versions of them, it realizes.
  const stored = rows.get(scriptGroundingKey(c));
  assert.equal(stored.generationInputs.promptVersion, "lesson-shell/2.7.0");
  assert.equal(stored.generationInputs.activityPlan.version, "generated-activity-plan/1");
  assert.ok(stored.generationInputs.activityPlan.templates.every((tag: string) => /^s\d:[a-z-]+@\d+/.test(tag)));
});

test("fresh, cached, authored and withheld are four different states", async () => {
  assert.equal(lessonServeState({ contentSource: "generated", origin: "fresh_generation" }), "fresh");
  assert.equal(lessonServeState({ contentSource: "generated", origin: "cached_artifact" }), "cached");
  // A generated serve with no recorded origin is a stored artifact, never a fresh inference.
  assert.equal(lessonServeState({ contentSource: "generated" }), "cached");
  for (const source of ["authored", "authored_variant", "authored_fallback"] as const) assert.equal(lessonServeState({ contentSource: source, origin: "fresh_generation" }), "authored");
  assert.equal(lessonServeState({ contentSource: null }), "withheld");

  const c = cell();
  const { store } = keyedStore();
  const fresh = await resolveLeveledTemplate(store, c, LOG, stubGenerateFor().generate);
  const cached = await resolveLeveledTemplate(store, c, LOG, stubGenerateFor().generate);
  assert.equal(fresh.outcome === "generated" && fresh.serveState, "fresh");
  assert.equal(cached.outcome === "generated" && cached.serveState, "cached");
  // Generation off: nothing generated is served, and the reason is typed.
  process.env.AIVO_LESSON_SCRIPT_MODE = "authored_only";
  const off = await resolveLeveledTemplate(store, c, LOG, stubGenerateFor().generate);
  assert.deepEqual([off.outcome, (off as { reason?: string }).reason], ["failed", "flag_off"]);
});

/* -------------------------------------------------------------------------- */
/* Grade goals, unassessed work                                                */
/* -------------------------------------------------------------------------- */

test("simplified instructions keep the subject's grade goals: the templates follow the grade target, not the delivery level", async () => {
  const atGrade = cellPlanning({ gradeTarget: "10", deliveryLevel: "10", tutorSlug: "spark", subject: "Science", topic: "Cell structure" }, (t) => t[4] === "build-the-model");
  const simplified: LeveledCell = { ...atGrade, deliveryLevel: "3", readingDemand: "3" };
  const plan = activityPlanForCell(simplified);
  assert.deepEqual(plan.gradeGoal, { gradeTarget: "10", deliveryLevel: "3", instructionsSimplified: true });
  assert.equal(plan.band, "9-12");
  assert.deepEqual(plan.slots, activityPlanForCell(atGrade).slots);
  const { store } = keyedStore();
  const { generate, calls } = stubGenerateFor();
  const out = await resolveLeveledTemplate(store, simplified, LOG, generate);
  assert.equal(out.outcome, "generated");
  assert.deepEqual([calls[0]!.gradeTarget, calls[0]!.deliveryLevel], ["10", "3"]);
  // An early-grade task in its place is refused, however simple the wording has to be.
  const early = stubLessonFor(cellPlanning({ gradeTarget: "2", deliveryLevel: "2", tutorSlug: "spark", subject: "Science", topic: "Cell structure" }, (t) => t[4] === "sort-into-groups"));
  const downgraded = await resolveBroken(simplified, (lesson) => { lesson.steps = early.steps; });
  assert.equal(downgraded.reason, "schema_invalid");
});

test("unsupported independent work stays unassessed and may be passed; keyed work may not", async () => {
  const c = cellPlanning({ gradeTarget: "2", deliveryLevel: "2" }, (t) => t[4] === "sort-into-groups" && t[5] === "draw-to-show");
  const { store } = keyedStore();
  const out = await resolveLeveledTemplate(store, c, LOG, stubGenerateFor().generate);
  assert.equal(out.outcome, "generated");
  if (out.outcome !== "generated") return;
  const steps = out.template.lesson.steps;
  const draw = steps.find((s) => s.kind === "ink")!;
  const sort = steps.find((s) => s.kind === "manipulate")!;
  const shell = TUTOR_SHELLS.nova;

  // The drawing: accepted, no mastery, and the server's own classification is "unassessed".
  const drawn = scoreAnswer({ step: draw as Step, shell, answer: { sceneResponse: {} }, priorAttempts: 0, hintsUsed: 0 });
  assert.deepEqual([drawn.result, drawn.masteryDelta], ["accepted", 0]);
  assert.deepEqual(classifyLearnerWork({ result: drawn.result, masteryDelta: drawn.masteryDelta, hintsUsed: 0, priorAttempts: 0, answerExposed: false, practiceOnly: false, disposition: "response" }), { status: "unassessed", countsTowardMastery: false, reasonCode: "ungraded_step" });
  assert.deepEqual(classifyLearnerWork({ result: "accepted", masteryDelta: 0, hintsUsed: 0, priorAttempts: 0, answerExposed: false, practiceOnly: false, disposition: "skipped" }), { status: "skipped", countsTowardMastery: false, reasonCode: "learner_skipped" });
  assert.equal(activityAllowsSkip(draw), true);
  assert.deepEqual(draw.activity!.accessibleEquivalent, { form: "describe", modes: ["type", "voice", "aac", "partner"], preferredMode: null, prompt: draw.activity!.content.describeInstead });
  assert.deepEqual(draw.activity!.starter.parts, [{ kind: "typed_step", id: "caption", text: "" }]);
  assert.deepEqual(draw.activity!.independentCheck, { stepId: "s7", fresh: true });

  // The sort: scored by the server from the compiled scene, never passable.
  assert.equal(activityAllowsSkip(sort), false);
  const placements = sort.scene!.sources!.map((source) => sort.scene!.zones!.findIndex((zone) => zone.accepts === source.category));
  assert.equal(scoreAnswer({ step: sort as Step, shell, answer: { sceneResponse: { placements } }, priorAttempts: 0, hintsUsed: 0 }).result, "correct");
  assert.equal(scoreAnswer({ step: sort as Step, shell, answer: { sceneResponse: { placements: placements.map(() => 0) } }, priorAttempts: 0, hintsUsed: 0 }).result, "incorrect");
  assert.deepEqual(sort.activity!.responseBinding, { surfaceId: `${sort.id}:scene`, carrier: "manipulate", partKinds: ["placement"], modes: ["tap"], preferredMode: null, keyboardOperable: true, scoring: "keyed", skip: false });
  assert.equal(sort.activity!.accessibleEquivalent.form, "choose_per_item");
  assert.ok(sort.activity!.accessibleEquivalent.modes.includes("switch") && sort.activity!.accessibleEquivalent.modes.includes("aac"));

  // An explanation is saved with no learning credit as well.
  const explaining = cellPlanning({ gradeTarget: "10", deliveryLevel: "10" }, (t) => t.includes("explain-your-thinking"));
  const explained = await resolveLeveledTemplate(keyedStore().store, explaining, LOG, stubGenerateFor().generate);
  assert.equal(explained.outcome, "generated");
  if (explained.outcome !== "generated") return;
  const speak = explained.template.lesson.steps.find((s) => s.kind === "speak")!;
  const typed = scoreAnswer({ step: speak as Step, shell, answer: { text: "Because the parts are equal." }, priorAttempts: 0, hintsUsed: 0 });
  assert.deepEqual([typed.result, typed.masteryDelta, typed.responseInterpretation?.status], ["accepted", 0, "unscored"]);
  assert.equal(activityAllowsSkip(speak), true);
  assert.equal(speak.activity!.starter.parts[0]!.kind, "typed_step");
});

/* -------------------------------------------------------------------------- */
/* Learner profile and IEP inputs                                              */
/* -------------------------------------------------------------------------- */

const GOAL_TEXT_CANARY = "CANARY-GOAL-TEXT Jordan will decode CVC words with 80 percent accuracy";

const TOUCH_PLAN: AccessPlan = {
  languageComplexity: "6", readingDemand: "6", visualSupport: "light", audioSupport: false, responseMode: "touch", choiceCount: 3,
  stepSize: "standard", examplesRequired: 1, hintPolicy: "on_request", promptHierarchy: ["model"], breakPolicy: "standard",
  estimatedSessionLengthMinutes: 20, scaffoldLevel: "light",
};
const NONE_ON_FILE: Extract<GoverningProfileLookup, { status: "none_on_file" }> = { status: "none_on_file" };
const APPROVED = {
  status: "approved",
  revision: { id: "rev-secret-id", profileVersion: 3 },
  requiredAccommodations: ["read_aloud"],
  requiredAccommodationSources: [{ accommodation: "read_aloud", authority: "iep" }],
} as unknown as Extract<GoverningProfileLookup, { status: "approved" }>;

const LESSON = { subject: "Mathematics", skillCode: "ccss-math.6.RP.A.2", standardCodes: ["6.RP.A.2"] };

function contractFor(plan: AccessPlan, required: string[]) {
  return buildLessonInstructionContract({
    builtAt: "2026-11-01T10:00:00.000Z",
    scope: {
      tenantId: "t1", learnerId: "l1", tutorSlug: "nova", subject: "Mathematics", subjectKey: "math", mode: "lesson",
      profileRevisionId: null, profileVersion: null, profileReviewStatus: null,
      brainStateId: "b1", brainVersion: 1, brainApprovalStatus: "approved", consentEffective: true,
    } as never,
    curriculum: {
      target: {
        subjectId: "Mathematics", targetGrade: "6", framework: "CCSS", standardCode: "6.RP.A.2",
        standardDescription: "Use ratio reasoning to solve unit-rate problems.", unit: "Ratios & unit rates",
        lessonObjective: "Use ratio reasoning to solve unit-rate problems.", prerequisiteSkills: [],
        targetSkillId: "ccss-math.6.RP.A.2", curriculumSource: "teacher_plan", objectiveGradeBand: "6",
        targetStatus: "validated", creditsTargetGrade: true, remediation: null,
      },
      enrolledGrade: "6", targetGrade: "6", deliveryLevel: "6", gradeTargetSource: "alignment_subject",
      curriculumVersionId: "cv-2026-10", curriculumDigest: "sha256:" + "b".repeat(64), unitId: "unit-3", objectiveId: "obj-1",
      sourceType: "teacher_uploaded_plan", plannerTargetSource: "resolver",
    },
    skills: { targetSkill: { id: "ccss-math.6.RP.A.2", title: "Understand unit rate", gradeBand: "6", standardCode: "6.RP.A.2" }, bridgeSkills: [] },
    access: { plan, requiredAccommodations: required, scaffoldRung: 1 },
    language: { instructionLanguage: "en" },
    sequence: { scoringMode: "graded" },
    sources: { required: false, pinned: [], authorizationScope: "global", qualification: { cellState: "unsupported", cellRef: null } },
    provenance: { plannerVersion: "adaptive-planner/1", sequencerVersion: "skill-sequencer/2", selectionReasonCodes: [], scriptMode: "llm_required" },
  });
}

function learnerCell(plan: AccessPlan, context: GenerationLearnerContext, required: string[] = []): LeveledCell {
  return cell({
    skillCode: LESSON.skillCode, topic: "Understand unit rate", gradeTarget: "6", deliveryLevel: "6", readingDemand: plan.readingDemand,
    accessPlanClass: plan.responseMode === "aac" || plan.responseMode === "switch" ? "aac_first" : "standard",
    brainContext: { learner_id: "learner-uuid-1", tenant_id: "tenant-uuid-1", access_plan: plan },
    instructionContract: contractFor(plan, required), learnerContext: context,
  });
}

/** The governed IEP read, with a reader that (wrongly) returns goal text beside the links. */
async function iepLinks() {
  return loadGovernedIepLinks({}, { tenantId: "t1", learnerId: "l1", lookup: APPROVED }, {
    readPlane: async () => "canonical",
    readCanonical: async () => ({
      source: { planId: "plan-1", versionId: "version-secret-id", versionNumber: 2, contentHash: "sha256:" + "9".repeat(64), effectiveStart: null, effectiveEnd: null, activatedAt: null, status: "in_force", asOf: "2026-11-01" } as never,
      scheduledVersionId: null, scheduledEffectiveStart: null, accommodations: [],
      goals: [
        { goalId: "goal-secret-id", domain: "Math", standardRefs: ["6.RP.A.2"], skillRefs: [], continuesGoalId: null, statement: GOAL_TEXT_CANARY, baseline: GOAL_TEXT_CANARY } as never,
        { goalId: "goal-secret-id-2", domain: "Communication", standardRefs: [], skillRefs: [], continuesGoalId: null, goalText: GOAL_TEXT_CANARY } as never,
      ],
    }),
  });
}

async function threeLearners() {
  const speechPlan: AccessPlan = { ...TOUCH_PLAN, responseMode: "speech" };
  const iepPlan: AccessPlan = { ...TOUCH_PLAN, audioSupport: true };
  const noIep = buildGenerationLearnerContext({ lookup: NONE_ON_FILE, accessPlan: TOUCH_PLAN, functioningLevel: "STANDARD", activeAccommodations: [], interestTheme: null, iep: await loadGovernedIepLinks({}, { tenantId: "t1", learnerId: "l0", lookup: NONE_ON_FILE }), lesson: LESSON });
  const withIep = buildGenerationLearnerContext({ lookup: APPROVED, accessPlan: iepPlan, functioningLevel: "SUPPORTED", activeAccommodations: ["extended_time", "read_aloud"], interestTheme: "trains", iep: await iepLinks(), lesson: LESSON });
  const otherMethod = buildGenerationLearnerContext({ lookup: NONE_ON_FILE, accessPlan: speechPlan, functioningLevel: "STANDARD", activeAccommodations: [], interestTheme: null, iep: { state: "not_read" }, lesson: LESSON });
  return {
    a: { context: noIep, cell: learnerCell(TOUCH_PLAN, noIep) },
    b: { context: withIep, cell: learnerCell(iepPlan, withIep, ["read_aloud"]) },
    c: { context: otherMethod, cell: learnerCell(speechPlan, otherMethod) },
  };
}

test("an IEP reaches generation as links: goal text, ids and versions never leave the governed read", async () => {
  const links = await iepLinks();
  assert.deepEqual(links, { state: "in_force", goals: [{ domain: "Math", standardRefs: ["6.RP.A.2"], skillRefs: [] }, { domain: "Communication", standardRefs: [], skillRefs: [] }] });
  assert.doesNotMatch(JSON.stringify(links), /CANARY|secret-id/);
  assert.deepEqual(projectGoalLinks([{ domain: "Reading", goalText: GOAL_TEXT_CANARY, notes: "x", skillRefs: ["a"] }, "junk", null]), [{ domain: "Reading", standardRefs: [], skillRefs: ["a"] }]);
  // No approved governing profile: the IEP is not read at all (the reader is never called).
  let read = 0;
  const notRead = await loadGovernedIepLinks({}, { tenantId: "t1", learnerId: "l1", lookup: NONE_ON_FILE }, { readPlane: async () => { read += 1; return "canonical"; } });
  assert.deepEqual([notRead, read], [{ state: "not_read" }, 0]);
  // A failed read is "unavailable", never "no IEP".
  assert.deepEqual(await loadGovernedIepLinks({}, { tenantId: "t1", learnerId: "l1", lookup: APPROVED }, { readPlane: async () => null }), { state: "unavailable" });
  assert.deepEqual(await loadGovernedIepLinks({}, { tenantId: "t1", learnerId: "l1", lookup: APPROVED }, { readPlane: async () => "canonical", readCanonical: async () => { throw new Error("db down"); } }), { state: "unavailable" });
  // Legacy plane: the domain column only.
  assert.deepEqual(await loadGovernedIepLinks({}, { tenantId: "t1", learnerId: "l1", lookup: APPROVED }, { readPlane: async () => "legacy", readLegacyDomains: async () => [{ domain: "Reading", goalText: GOAL_TEXT_CANARY } as never] }), { state: "in_force", goals: [{ domain: "Reading", standardRefs: [], skillRefs: [] }] });
  assert.deepEqual(await loadGovernedIepLinks({}, { tenantId: "t1", learnerId: "l1", lookup: APPROVED }, { readPlane: async () => "legacy", readLegacyDomains: async () => [] }), { state: "none" });
});

test("the same objective for a learner with no IEP, one with an IEP goal and accommodations, and one with another response method", async () => {
  const { a, b, c } = await threeLearners();
  const logs: unknown[] = [];
  const log = { warn: (obj: unknown, msg: string) => logs.push([obj, msg]), info: (obj: unknown, msg: string) => logs.push([obj, msg]) };
  const { store, rows } = keyedStore();
  const run = async (who: { cell: LeveledCell }) => {
    const { generate, calls } = stubGenerateFor();
    const out = await resolveLeveledTemplate(store, who.cell, log, generate);
    assert.equal(out.outcome, "generated", JSON.stringify(out));
    return { out: out as Extract<typeof out, { outcome: "generated" }>, request: calls[0]! };
  };
  const ra = await run(a);
  const rb = await run(b);
  const rc = await run(c);

  // (a) No IEP: generated from the profile alone, not refused, not degraded.
  assert.equal(ra.out.serveState, "fresh");
  assert.deepEqual(ra.request.learnerContext.iep, { state: "not_read" });
  assert.equal(ra.request.learnerContext.profileStatus, "none_on_file");
  assert.equal(ra.out.template.lesson.steps.length, 8);

  // The REQUESTS differ in the expected fields.
  // The links-only read carries no statement, so the goal summary is empty (CR-E covers the statement read in cre-iep-goal-summary.test.ts).
  assert.deepEqual(rb.request.learnerContext.iep, { state: "in_force", goalDomains: ["communication", "math"], alignedGoals: 1, alignedBy: ["domain", "standard"], goalSummary: { version: "iep-goal-summary/1", statements: [], basis: "none" } });
  assert.deepEqual(rb.request.learnerContext.accommodations, { required: ["read_aloud"], requiredByIep: ["read_aloud"], active: ["extended_time", "read_aloud"] });
  assert.equal(rb.request.learnerContext.interestTheme, "trains");
  assert.deepEqual([ra.request.learnerContext.response.mode, rc.request.learnerContext.response.mode], ["touch", "speech"]);
  assert.deepEqual(ra.request.activityPlan.profile, { responseMode: "tap", reducedReadingLoad: false, supportLadder: "standard", interestTheme: null });
  assert.deepEqual(rb.request.activityPlan.profile, { responseMode: "tap", reducedReadingLoad: false, supportLadder: "full", interestTheme: "trains" });
  assert.equal(rc.request.activityPlan.profile.responseMode, "voice");

  // The objective does not: same grade target, same band, same first practice task, same check.
  for (const r of [rb, rc]) {
    assert.equal(r.request.gradeTarget, ra.request.gradeTarget);
    assert.equal(r.request.activityPlan.band, ra.request.activityPlan.band);
    assert.deepEqual(r.request.activityPlan.evidence.primary, ra.request.activityPlan.evidence.primary);
    assert.deepEqual(r.request.activityPlan.slots[4], ra.request.activityPlan.slots[4]);
    assert.deepEqual(r.request.activityPlan.slots[6], ra.request.activityPlan.slots[6]);
    assert.deepEqual(r.request.curriculumContext.objectives, ra.request.curriculumContext.objectives);
    assert.equal(r.out.template.lesson.objective, ra.out.template.lesson.objective);
  }

  // The VALIDATED activity differs in the expected fields.
  const ladder = (r: typeof ra, id: string) => Object.fromEntries(r.out.template.lesson.steps.find((s) => s.id === id)!.activity!.supportLadder.map((rung) => [rung.rung, rung.count]));
  // (b) An aligned IEP goal: a fuller ladder on the same task, never an easier task.
  assert.deepEqual([ladder(ra, "s5").hint, ladder(ra, "s5").another_way], [1, undefined]);
  assert.deepEqual([ladder(rb, "s5").hint, ladder(rb, "s5").another_way], [2, 1]);
  assert.equal(rb.out.template.lesson.steps[4]!.masteryDelta, ra.out.template.lesson.steps[4]!.masteryDelta);
  assert.equal(ladder(rb, "s7").another_way, undefined, "the independent check keeps the plain ladder");
  // (c) Another response method: the second practice slot is the explanation, led by voice.
  assert.equal(rc.request.activityPlan.evidence.secondary, "explain");
  const spoken = rc.out.template.lesson.steps[5]!;
  assert.deepEqual([spoken.kind, spoken.activity!.responseBinding.preferredMode], ["speak", "voice"]);
  assert.equal(ra.out.template.lesson.steps[4]!.activity!.responseBinding.preferredMode, "tap");

  // A lesson with the plain ladder is not accepted for the learner who needs the fuller one.
  const plain = await resolveLeveledTemplate(keyedStore().store, b.cell, LOG, stubGenerateFor({ edit: (lesson) => { delete stubStep(lesson, (s) => s.id === "s5").anotherWay; } }).generate);
  assert.equal(plain.outcome, "failed");
  assert.match((plain as { detail?: string }).detail ?? "", /the learner's support ladder needs anotherWay on supported practice/);

  // CACHE KEY: three learners, three cells; nothing readable in any key.
  const keys = [a, b, c].map((who) => scriptGroundingKey(who.cell));
  assert.equal(new Set(keys).size, 3);
  for (const key of keys) assert.match(key, /^sha256:[0-9a-f]{64}$/);
  assert.equal(rows.size, 3);
  // A second learner with (a)'s profile shares (a)'s cell; one with (b)'s IEP links does not share (a)'s.
  const twin = learnerCell(TOUCH_PLAN, buildGenerationLearnerContext({ lookup: NONE_ON_FILE, accessPlan: TOUCH_PLAN, functioningLevel: "STANDARD", activeAccommodations: [], interestTheme: null, iep: { state: "not_read" }, lesson: LESSON }));
  twin.brainContext = { learner_id: "learner-uuid-2", tenant_id: "tenant-uuid-1", access_plan: TOUCH_PLAN };
  assert.equal(scriptGroundingKey(twin), keys[0]);
  const { generate: twinGenerate, calls: twinCalls } = stubGenerateFor();
  const shared = await resolveLeveledTemplate(store, twin, log, twinGenerate);
  assert.deepEqual([shared.outcome === "generated" && shared.serveState, twinCalls.length], ["cached", 0]);
  // (a) adds nothing the contract does not already bind, so it is the program-authored cell too.
  assert.equal(learnerContextKeyPart(a.context, true), null);
  assert.equal(scriptGroundingKey({ ...a.cell, learnerContext: null }), keys[0]);
  assert.match(learnerContextKeyPart(b.context, true) ?? "", /^sha256:[0-9a-f]{64}$/);
  // Without a contract the whole context is the key part.
  assert.equal(learnerContextKeyPart(a.context, false), a.context.fingerprint);
  // A different IEP link set is a different cell.
  const otherGoals = buildGenerationLearnerContext({ lookup: APPROVED, accessPlan: { ...TOUCH_PLAN, audioSupport: true }, functioningLevel: "SUPPORTED", activeAccommodations: ["extended_time", "read_aloud"], interestTheme: "trains", iep: { state: "in_force", goals: [{ domain: "Reading", standardRefs: [], skillRefs: [] }] }, lesson: LESSON });
  assert.notEqual(scriptGroundingKey(learnerCell({ ...TOUCH_PLAN, audioSupport: true }, otherGoals, ["read_aloud"])), keys[1]);

  // PRIVACY: no goal text, id or version anywhere it could be stored, keyed or logged;
  // no profile detail in a log or in what is stored with the script.
  const requests = JSON.stringify([ra.request, rb.request, rc.request]);
  const stored = JSON.stringify([...rows.values()]);
  const logged = JSON.stringify(logs);
  for (const [name, text] of [["requests", requests], ["stored rows", stored], ["logs", logged], ["keys", keys.join(" ")]] as const) {
    assert.doesNotMatch(text, /CANARY|goal-secret-id|version-secret-id|rev-secret-id/, name);
  }
  for (const [name, text] of [["stored rows", stored], ["logs", logged]] as const) {
    assert.doesNotMatch(text, /trains|extended_time|goalDomains|"communication"|alignedGoals|interestTheme/, name);
  }
  // What IS stored about the learner context is its digest.
  const rowB = rows.get(keys[1]!);
  assert.equal(rowB.generationInputs.learnerContextFingerprint, b.context.fingerprint);
  assert.equal("learnerContext" in rowB.generationInputs, false);
  assert.ok(logs.length > 0, "the run logged something, so the log scan above is not vacuous");
});

test("the learner context carries no identifier and a goal in another subject does not ask for the fuller ladder", async () => {
  const { b } = await threeLearners();
  assert.doesNotMatch(JSON.stringify(b.context), /learner-uuid|tenant-uuid|rev-secret-id|goal-secret-id|version-secret-id/);
  assert.match(b.context.fingerprint, /^sha256:[0-9a-f]{64}$/);
  const speechOnly = buildGenerationLearnerContext({ lookup: APPROVED, accessPlan: TOUCH_PLAN, functioningLevel: "STANDARD", activeAccommodations: [], interestTheme: null, iep: { state: "in_force", goals: [{ domain: "Communication", standardRefs: [], skillRefs: [] }] }, lesson: LESSON });
  assert.deepEqual(speechOnly.iep, { state: "in_force", goalDomains: ["communication"], alignedGoals: 0, alignedBy: [], goalSummary: { version: "iep-goal-summary/1", statements: [], basis: "none" } });
  assert.equal(activityPlanForCell(learnerCell(TOUCH_PLAN, speechOnly, ["read_aloud"])).profile.supportLadder, "standard");
  // An unreadable IEP is its own cell: a script written without seeing the IEP is not the no-IEP script.
  const unreadable = buildGenerationLearnerContext({ lookup: APPROVED, accessPlan: TOUCH_PLAN, functioningLevel: "STANDARD", activeAccommodations: ["read_aloud"], interestTheme: null, iep: { state: "unavailable" }, lesson: LESSON });
  assert.match(learnerContextKeyPart(unreadable, true) ?? "", /^sha256:/);
  const out = await resolveLeveledTemplate(keyedStore().store, learnerCell(TOUCH_PLAN, unreadable, ["read_aloud"]), LOG, stubGenerateFor().generate);
  assert.equal(out.outcome, "generated", "an unreadable IEP does not refuse the lesson");
});
