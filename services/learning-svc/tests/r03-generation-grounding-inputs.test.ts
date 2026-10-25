/**
 * R03 reproduction (red-team review Oct 2026): resolveLeveledTemplate
 * called generateLessonContent WITHOUT curriculumContext even though the
 * latter forwards it; the prepare route supplied `pinnedSources: []`; the
 * canonical objective never reached ai-svc as an enforceable target.
 *
 * Contract after the fix: when the cell carries an instruction contract,
 * the generation call forwards the canonical objective, standards, grade
 * target, prerequisite plan, access constraints and pinned sources as
 * `curriculumContext` — and a required-sources cell with nothing pinned is
 * a typed refusal, never a generation.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { buildLessonInstructionContract, type AccessPlan } from "@aivo/pedagogy";
import {
  resolveLeveledTemplate,
  type LeveledCell,
  type ScriptStore,
} from "../src/services/lesson-script-generator.js";

process.env.AIVO_LESSON_SCRIPT_MODE = "llm_preferred";

const PLAN: AccessPlan = {
  languageComplexity: "4", readingDemand: "4", visualSupport: "moderate", audioSupport: true,
  responseMode: "touch", choiceCount: 3, stepSize: "small", examplesRequired: 2,
  hintPolicy: "after_first_error", promptHierarchy: ["model"], breakPolicy: "frequent",
  estimatedSessionLengthMinutes: 15, scaffoldLevel: "moderate",
};

function contractFor(opts: { required?: boolean; pinned?: Array<{ sourceId: string; contentHash: string }> } = {}) {
  return buildLessonInstructionContract({
    builtAt: "2026-10-15T10:00:00.000Z",
    scope: {
      tenantId: "t1", learnerId: "l1", tutorSlug: "nova", subject: "Mathematics", subjectKey: "math", mode: "lesson",
      profileRevisionId: "rev-1", profileVersion: 2, profileReviewStatus: "approved",
      brainStateId: "b1", brainVersion: 1, brainApprovalStatus: "approved", consentEffective: true,
    },
    curriculum: {
      target: {
        subjectId: "Mathematics", targetGrade: "6", framework: "CCSS", standardCode: "6.RP.A.2",
        standardDescription: "Use ratio reasoning to solve unit-rate problems.", unit: "Ratios & unit rates",
        lessonObjective: "Use ratio reasoning to solve unit-rate problems.", prerequisiteSkills: ["ccss-math.4.NF.A.1"],
        targetSkillId: "ccss-math.6.RP.A.2", curriculumSource: "teacher_plan", objectiveGradeBand: "6",
        targetStatus: "validated", creditsTargetGrade: true, remediation: null,
      },
      enrolledGrade: "6", targetGrade: "6", deliveryLevel: "4", gradeTargetSource: "alignment_subject",
      curriculumVersionId: "cv-2026-10", curriculumDigest: "sha256:" + "b".repeat(64), unitId: "unit-3", objectiveId: "obj-1",
      sourceType: "teacher_uploaded_plan", plannerTargetSource: "resolver",
    },
    skills: {
      targetSkill: { id: "ccss-math.6.RP.A.2", title: "Understand unit rate", gradeBand: "6", standardCode: "6.RP.A.2" },
      bridgeSkills: [{ id: "ccss-math.4.NF.A.1", title: "Equivalent fractions", gradeBand: "4", standardCode: "4.NF.A.1", reason: "needed for unit rate" }],
    },
    access: { plan: PLAN, requiredAccommodations: ["read_aloud"], scaffoldRung: 2 },
    language: { instructionLanguage: "en" },
    sequence: { scoringMode: "graded" },
    sources: { required: opts.required ?? false, pinned: opts.pinned ?? [], authorizationScope: "tenant", qualification: { cellState: "unsupported", cellRef: null } },
    provenance: { plannerVersion: "adaptive-planner/1", sequencerVersion: "skill-sequencer/2", selectionReasonCodes: [], scriptMode: "llm_preferred" },
  });
}

const LESSON = {
  title: "Unit rates", objective: "Use ratio reasoning to solve unit-rate problems.", why: "Rates are everywhere.",
  already: ["Fractions"], byEnd: "You'll find a unit rate.",
  steps: [
    { id: "s1", stage: "ready", kind: "welcome", prompt: "", hints: [] },
    { id: "s2", stage: "practice", kind: "mcq", prompt: "12 km in 3 h: km per hour?", simplePrompt: "12 ÷ 3 = ?", choices: [{ t: "4", correct: true }, { t: "3" }], hints: ["Divide."], masteryDelta: 10 },
    { id: "s3", stage: "reflect", kind: "reflect", prompt: "What did you learn?", hints: [] },
  ],
  nextUp: "Percent.", homeworkTie: null,
};

const emptyStore: ScriptStore = { loadActive: async () => null, save: async () => ({ id: "row-1" }) };
const LOG = { warn: () => {}, info: () => {} };

function cell(contract: ReturnType<typeof contractFor>): LeveledCell {
  return {
    tutorSlug: "nova", subject: "Mathematics", skillCode: "ccss-math.6.RP.A.2", topic: "Understand unit rate",
    gradeTarget: "6", deliveryLevel: "4", functioningLevel: "STANDARD", difficultyBand: "below_grade", locale: "en",
    accessPlanClass: "standard", readingDemand: "4", brainContext: { learner_id: "l1" },
    pinnedSources: contract.sources.pinned,
    instructionContract: contract,
  };
}

test("R03: the canonical objective, standards, prerequisite plan and access constraints reach ai-svc", async () => {
  const seen: Array<Record<string, unknown>> = [];
  const generate = (async (params: Record<string, unknown>) => {
    seen.push(params);
    return { content: JSON.stringify(LESSON), model: "m", promptTokens: 1, completionTokens: 1, qualityScore: 1, qualityGatePassed: true, qualityGateLog: {} };
  }) as never;
  const out = await resolveLeveledTemplate(emptyStore, cell(contractFor()), LOG, generate);
  assert.equal(out.outcome, "generated");
  const ctx = seen[0]!.curriculumContext as Record<string, unknown>;
  assert.ok(ctx, "generateLessonContent must receive curriculumContext");
  const objectives = ctx.objectives as Array<{ text: string; id?: string }>;
  assert.equal(objectives[0]!.text, "Use ratio reasoning to solve unit-rate problems.");
  assert.deepEqual(ctx.standards, ["6.RP.A.2"]);
  assert.equal(ctx.gradeTarget, "6");
  assert.equal(ctx.curriculumVersionId, "cv-2026-10");
  assert.equal(ctx.instructionContractDigest, contractFor().digest);
  const bridge = ctx.prerequisiteBridge as Array<{ skillId: string }>;
  assert.equal(bridge[0]!.skillId, "ccss-math.4.NF.A.1");
  const access = ctx.accessConstraints as Record<string, unknown>;
  assert.equal(access.readingDemand, "4");
  assert.deepEqual(access.requiredAccommodations, ["read_aloud"]);
});

test("R03: required sources with nothing pinned is a typed refusal, not a generation", async () => {
  let called = 0;
  const generate = (async () => {
    called += 1;
    return { content: JSON.stringify(LESSON), model: "m", promptTokens: 1, completionTokens: 1, qualityScore: 1, qualityGatePassed: true, qualityGateLog: {} };
  }) as never;
  const out = await resolveLeveledTemplate(emptyStore, cell(contractFor({ required: true })), LOG, generate);
  assert.equal(out.outcome, "failed");
  assert.equal((out as { reason: string }).reason, "required_sources_missing");
  assert.equal(called, 0);
});
