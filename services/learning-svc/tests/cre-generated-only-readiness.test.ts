/**
 * CR-E part 2 — the readiness decision, the pause mode it is projected
 * under, and the concept-bundle grounding lines, as pure units.
 *
 *   1. under `llm_required` the ONE readiness decision never reports
 *      authored inventory, never `practice_only`, and never an authored
 *      template's title; a cell with nothing to generate for is `none`;
 *   2. `authored_only` and `llm_preferred` are unchanged;
 *   3. a paused `llm_required` deployment is projected as `llm_required`;
 *   4. a concept bundle's grounding lines are its reviewed distinctions,
 *      corrections and glossary, bounded, and never its items or keys.
 *
 * Pure — no DB, no app boot, no model.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { getTemplatesForTutor, getTutorShell } from "@aivo/lesson-shell";
import { decideLessonReadiness, type LessonReadinessInput } from "../src/services/lesson-readiness.js";
import {
  GENERATED_LESSONS_FLAG_ENV,
  GENERATED_LESSONS_KILL_ENV,
  HOMEWORK_STAGE_KIND,
  LESSON_SCRIPT_MODE_ENV,
  describeLessonServing,
  lessonScriptMode,
  lessonServingDecision,
  readinessScriptMode,
  servedStageKind,
} from "../src/services/lesson-script-mode.js";
import { CONCEPT_GROUNDING_LIMITS, conceptBundleGroundingMaterials } from "../src/services/concepts/grounding.js";
import { CONCEPT_BUNDLES } from "../src/services/concepts/registry.js";
import { scriptGroundingKey, curriculumContextFor, type LeveledCell } from "../src/services/lesson-script-generator.js";

const NOW = new Date("2026-11-24T12:00:00Z");

function input(overrides: Partial<LessonReadinessInput> = {}): LessonReadinessInput {
  const shell = getTutorShell("nova")!;
  return {
    tutorSlug: "nova",
    subject: shell.subject,
    learner: { gradeLevel: "3", curriculumAlignment: { grade_band: "3", delivery_level: "3" } },
    masteredSkillIds: new Set<string>(),
    hasEvidence: false,
    evidenceFingerprint: null,
    scriptMode: "authored_only",
    servingDecision: null,
    entitlement: "entitled",
    baselineCompleted: true,
    consentReady: true,
    certifiedAvailable: null,
    preparation: null,
    now: NOW,
    ...overrides,
  };
}

const AUTHORED_TITLES = new Set(getTemplatesForTutor("nova").map((t) => t.lesson.title));

test("under llm_required a cell with a bound authored template is generated-eligible, and its title is the objective's", () => {
  const authored = decideLessonReadiness(input());
  assert.deepEqual([authored.readinessV2.state, authored.readinessV2.inventory], ["ready", "authored"]);
  assert.ok(AUTHORED_TITLES.has(authored.nextLessonTitle!), "authored_only names the authored lesson it will serve");

  const generated = decideLessonReadiness(input({ scriptMode: "llm_required" }));
  assert.deepEqual([generated.readiness, generated.readinessV2.state, generated.readinessV2.inventory, generated.readinessV2.reasons], ["ready", "ready", "generated_eligible", []]);
  assert.ok(generated.readinessV2.objective);
  assert.equal(generated.nextLessonTitle, generated.readinessV2.objective!.title, "the title of what will be generated");
  assert.equal(generated.nextLessonTitle, generated.target!.title);
  assert.notEqual(generated.readinessV2.etag, authored.readinessV2.etag, "a client cache does not carry one mode's answer into the other");
});

test("under llm_required an objective no authored lesson teaches is ready, never practice_only and never unavailable", () => {
  // Sage at grade 12 has no authored lesson in range: authored_only cannot serve it at all.
  const sage = getTutorShell("sage")!;
  const sage12 = (scriptMode: LessonReadinessInput["scriptMode"]) =>
    decideLessonReadiness(input({ tutorSlug: "sage", subject: sage.subject, learner: { gradeLevel: "12", curriculumAlignment: { grade_band: "12", delivery_level: "12" } }, scriptMode }));
  assert.deepEqual([sage12("authored_only").readinessV2.state, sage12("authored_only").readinessV2.inventory], ["unavailable", "none"]);
  const generated = sage12("llm_required");
  assert.deepEqual([generated.readinessV2.state, generated.readinessV2.inventory, generated.readinessV2.reasons], ["ready", "generated_eligible", []]);
  assert.equal(generated.nextLessonTitle, generated.readinessV2.objective!.title);

  // An in-range authored lesson that does not teach the objective is `practice_only` under authored serving only.
  for (const tutor of ["nova", "sage", "spark", "chrono"] as const) {
    const shell = getTutorShell(tutor)!;
    for (const grade of ["K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"]) {
      const decision = decideLessonReadiness(input({ tutorSlug: tutor, subject: shell.subject, learner: { gradeLevel: grade, curriculumAlignment: { grade_band: grade, delivery_level: grade } }, scriptMode: "llm_required" }));
      assert.notEqual(decision.readinessV2.state, "practice_only", `${tutor} ${grade}`);
      assert.notEqual(decision.readinessV2.inventory, "authored", `${tutor} ${grade}`);
      if (decision.readinessV2.state === "ready") {
        assert.equal(decision.nextLessonTitle, decision.target?.title ?? null, `${tutor} ${grade}`);
      } else {
        assert.deepEqual([decision.readinessV2.state, decision.readinessV2.inventory, decision.nextLessonTitle], ["unavailable", "none", null], `${tutor} ${grade}`);
      }
    }
  }
});

test("under llm_required a learner with no resolvable grade target has nothing to generate for: unavailable, inventory none", () => {
  const decision = decideLessonReadiness(input({ learner: { gradeLevel: "ungraded", curriculumAlignment: { grade_band: "ungraded" } }, scriptMode: "llm_required" }));
  assert.deepEqual([decision.readiness, decision.readinessV2.state, decision.readinessV2.inventory, decision.readinessV2.reasons, decision.nextLessonTitle], ["none", "unavailable", "none", ["no_inventory"], null]);
  // The locks still come first, and a certified script is still ready without generation.
  assert.equal(decideLessonReadiness(input({ scriptMode: "llm_required", entitlement: "not_entitled" })).readinessV2.state, "locked");
  assert.equal(decideLessonReadiness(input({ scriptMode: "llm_required", consentReady: false })).readinessV2.state, "locked");
  assert.deepEqual(decideLessonReadiness(input({ scriptMode: "llm_required", baselineCompleted: false })).readinessV2.reasons, ["baseline_required"]);
  const certified = decideLessonReadiness(input({ scriptMode: "llm_required", certifiedAvailable: true }));
  assert.deepEqual([certified.readinessV2.state, certified.readinessV2.inventory], ["ready", "certified"]);
});

test("llm_preferred (development and tests only) keeps the authored projection it had", () => {
  // The same cell as the first test. llm_preferred still describes authored inventory (its fallback IS an authored
  // lesson): an in-range lesson that does not teach the objective is `practice_only`, which llm_required never says.
  const preferred = decideLessonReadiness(input({ scriptMode: "llm_preferred" }));
  assert.deepEqual([preferred.readinessV2.state, preferred.readinessV2.inventory, preferred.readinessV2.reasons], ["practice_only", "generated_eligible", ["objective_unaligned"]]);
  assert.ok(AUTHORED_TITLES.has(preferred.nextLessonTitle!), "and it still names an authored lesson");
  const required = decideLessonReadiness(input({ scriptMode: "llm_required" }));
  assert.equal(required.readinessV2.objective!.id, preferred.readinessV2.objective!.id, "the same objective; only what is said about serving it differs");
});

test("a paused llm_required deployment is projected as llm_required, not as authored inventory; homework is its own stage", () => {
  const paused = { [LESSON_SCRIPT_MODE_ENV]: "llm_required", [GENERATED_LESSONS_KILL_ENV]: "true" };
  assert.equal(lessonScriptMode(paused), "authored_only", "the generation gate is closed");
  assert.equal(lessonServingDecision(paused).state, "paused");
  assert.equal(readinessScriptMode(paused), "llm_required");
  assert.equal(readinessScriptMode({ [LESSON_SCRIPT_MODE_ENV]: "llm_required", [GENERATED_LESSONS_FLAG_ENV]: "false" }), "llm_required");
  // Everywhere else it is the generation gate.
  assert.equal(readinessScriptMode({ [LESSON_SCRIPT_MODE_ENV]: "llm_required" }), "llm_required");
  assert.equal(readinessScriptMode({ [LESSON_SCRIPT_MODE_ENV]: "authored_only", [GENERATED_LESSONS_KILL_ENV]: "true" }), "authored_only");
  assert.equal(readinessScriptMode({}), "authored_only");
  assert.equal(readinessScriptMode({ [LESSON_SCRIPT_MODE_ENV]: "llm_preferred" }), "llm_preferred");

  assert.deepEqual([servedStageKind("homework"), servedStageKind("lesson")], [HOMEWORK_STAGE_KIND, "lesson"]);
  assert.equal(HOMEWORK_STAGE_KIND, "homework_socratic_stage");
  assert.match(describeLessonServing(lessonServingDecision({ [LESSON_SCRIPT_MODE_ENV]: "llm_required" })), /never an authored substitute.*Homework mode is the dedicated Socratic stage, not a lesson/);
});

test("a concept bundle's grounding lines are its reviewed distinctions, corrections and glossary, bounded, and never its items or keys", () => {
  assert.ok(CONCEPT_BUNDLES.length >= 2);
  for (const bundle of CONCEPT_BUNDLES) {
    const pin = bundle.sources.find((source) => source.kind === "authored_bundle")!;
    const lines = conceptBundleGroundingMaterials(bundle);
    assert.ok(lines.length > 0 && lines.length <= CONCEPT_GROUNDING_LIMITS.maxLines, bundle.bundleId);
    assert.ok(lines.every((line) => line.sourceId === pin.sourceId && line.text.length > 0 && line.text.length <= CONCEPT_GROUNDING_LIMITS.maxLineChars), bundle.bundleId);
    assert.ok(lines.reduce((n, line) => n + line.text.length, 0) <= CONCEPT_GROUNDING_LIMITS.maxTotalChars, bundle.bundleId);
    assert.equal(new Set(lines.map((line) => line.text)).size, lines.length);
    // The distinctions a simplification may never drop come first, and all of them are sent.
    assert.deepEqual(lines.slice(0, bundle.essentialDistinctions.length).map((line) => [line.label, line.text]), bundle.essentialDistinctions.map((text) => ["essential distinction", text]), bundle.bundleId);
    assert.deepEqual(conceptBundleGroundingMaterials(bundle), lines, "deterministic");
    // No item, choice, key or fresh check of the bundle is among them.
    const sent = JSON.stringify(lines);
    for (const step of [...bundle.template.lesson.steps, ...bundle.freshChecks, ...(bundle.delayedReviewForms ?? [])]) {
      if (step.kind !== "teach" && step.prompt) assert.equal(sent.includes(step.prompt), false, `${bundle.bundleId} ${step.id}`);
      for (const choice of step.choices ?? []) if (choice.t.length > 24) assert.equal(sent.includes(choice.t), false, `${bundle.bundleId} ${step.id}`);
    }
  }
  // A bundle that pins no authored source has nothing to attribute lines to.
  assert.deepEqual(conceptBundleGroundingMaterials({ ...CONCEPT_BUNDLES[0]!, sources: CONCEPT_BUNDLES[0]!.sources.filter((source) => source.kind !== "authored_bundle") }), []);
});

test("forwarded source material is part of the cache key, so a changed reviewed line is a different cell", () => {
  const bundle = CONCEPT_BUNDLES[0]!;
  const lines = conceptBundleGroundingMaterials(bundle);
  const cell = (sourceMaterials?: LeveledCell["sourceMaterials"]): LeveledCell => ({
    tutorSlug: "spark", subject: "Science", skillCode: bundle.targetSkillId, topic: "Plant and animal cells", gradeTarget: "7", deliveryLevel: "7",
    functioningLevel: "STANDARD", difficultyBand: "on_grade", locale: "en", accessPlanClass: "standard", brainContext: {},
    pinnedSources: bundle.sources.map((source) => ({ sourceId: source.sourceId, contentHash: source.contentHash })),
    ...(sourceMaterials ? { sourceMaterials } : {}),
  });
  const plain = scriptGroundingKey(cell());
  const grounded = scriptGroundingKey(cell(lines));
  const edited = scriptGroundingKey(cell([{ ...lines[0]!, text: `${lines[0]!.text} (revised)` }, ...lines.slice(1)]));
  assert.equal(new Set([plain, grounded, edited]).size, 3);
  assert.equal(scriptGroundingKey(cell(lines)), grounded);
  assert.equal(scriptGroundingKey(cell([])), plain, "no lines: the key every other cell has always had");
  // Without an instruction contract there is no curriculum context to carry the lines in.
  assert.equal(curriculumContextFor(cell(lines)), null);
});
