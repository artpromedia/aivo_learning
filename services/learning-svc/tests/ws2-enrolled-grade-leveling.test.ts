/**
 * WS2.1 – WS2.6 — Persona end-to-end tests:
 * Persona: enrolled grade 7, math functioning at grade 4.
 *
 * Proves:
 *   1. LessonTarget ALWAYS fills targetObjective from grade 7 and bridgeSkills
 *      from @aivo/skill-graphs.
 *   2. authored_only mode serves a certified grade-7 objective leveled to
 *      grade-4 readability using a fixture certification row (and falls back
 *      to a bridge skill with explicit recorded reason only when absent).
 *   3. llm mode against a stubbed model serves a grade-7 objective at grade-4
 *      readability and rejects an off-level grade-7 prose draft via the hard
 *      readability gate.
 *   4. Offline leveling pipeline certifies enrolled-1..enrolled-4 variants only
 *      when gates + WS9 review agent pass, refusing auto-certification when
 *      readability is not-run (unsupported locale).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Lesson, LessonTemplate } from "@aivo/lesson-shell";
import { extractProseFromLesson, fleschKincaidGrade } from "@aivo/pedagogy";
import { planAdaptiveLesson, resolveLessonTarget } from "../src/services/adaptive-lesson-planner.js";
import { selectAuthoredServePlan } from "../src/services/content-variant-gate.js";
import { runGroundingGates } from "../src/services/grounding-gates.js";
import {
  runOfflineLevelingPipeline,
  targetDeliveryLevelsForObjective,
} from "../src/services/offline-leveling-pipeline.js";

function makeGrade4LeveledLessonForGrade7Standard(skillCode: string): Lesson {
  return {
    title: "Unit Rates in Soccer",
    objective: "Find a unit rate with ratios of fractions (7.RP.A.1)",
    why: "Unit rates help compare speed on the soccer field.",
    already: "You know how to make equal fractions.",
    byEnd: "You can find a unit rate per one hour.",
    skillCode,
    nextUp: "Proportional tables",
    homeworkTie: "Find your run rate in soccer drill.",
    steps: [
      { id: "s1", stage: "ready", kind: "welcome", prompt: "Let us warm up with a quick fraction step.", hints: [] },
      {
        id: "s2",
        stage: "learn",
        kind: "teach",
        prompt: "Maya ran 1/2 mile in 1/4 hour. How many miles is that in 1 full hour? Four 1/4 hours make 1 hour. So multiply 1/2 by 4 to get 2 miles.",
        simplePrompt: "Multiply 1/2 by 4 to find miles in 1 hour.",
        hints: ["Four quarters make one whole hour."],
      },
      {
        id: "s3",
        stage: "practice",
        kind: "mcq",
        prompt: "A player runs 6 miles in 3 hours. What is the unit rate in miles per hour?",
        simplePrompt: "How many miles in 1 hour?",
        choices: [
          { t: "2 miles per hour", correct: true },
          { t: "1 mile per hour" },
        ],
        hints: ["Divide 6 miles by 3 hours to get miles for 1 hour."],
      },
      {
        id: "s4",
        stage: "reflect",
        kind: "reflect",
        prompt: "How did this rate step feel?",
        choices: [{ t: "I got it" }, { t: "I want one more try" }],
        hints: [],
      },
    ],
  };
}

function makeOffLevelGrade7ProseLesson(skillCode: string): Lesson {
  return {
    ...makeGrade4LeveledLessonForGrade7Standard(skillCode),
    steps: [
      { id: "s1", stage: "ready", kind: "welcome", prompt: "Welcome.", hints: [] },
      {
        id: "s2",
        stage: "practice",
        kind: "mcq",
        prompt:
          "Systematically evaluate the proportional relationship characterized by fractional quantities across heterogeneous measurement denominations in order to synthesize the corresponding multiplicative unit rate coefficient.",
        simplePrompt: "Find the unit rate.",
        choices: [
          { t: "2", correct: true },
          { t: "1" },
        ],
        hints: ["Divide distance by time."],
      },
      {
        id: "s3",
        stage: "reflect",
        kind: "reflect",
        prompt: "Reflect on your performance.",
        choices: [{ t: "Confident" }, { t: "Need review" }],
        hints: [],
      },
    ],
  };
}

test("WS2.1: persona (enrolled 7, math at 4) resolves LessonTarget with grade-7 objective and skill-graph bridges", () => {
  const plan = planAdaptiveLesson({
    subject: "math",
    alignment: {
      grade_band: "7",
      delivery_level: "4",
      delivery_levels: { math: "4", reading: "7" },
      delivery_levels_status: { math: "sufficient", reading: "sufficient" },
    },
    learnerGradeLevel: "7",
    functioningLevel: "STANDARD",
    activeAccommodations: ["read_aloud", "extended_time"],
    scaffoldLevels: null,
    masteredSkillIds: new Set(),
    recentSkillIds: new Set(),
  });

  assert.ok(plan, "adaptive plan must resolve");
  const target = resolveLessonTarget({
    subject: "math",
    enrolledGrade: "7",
    deliveryLevel: "4",
    readingDemand: plan.accessPlan.readingDemand,
    scaffoldRung: plan.scaffoldRung,
    sequencedSkill: plan.skill,
    masteredSkillIds: new Set(),
  });
  assert.ok(target, "LessonTarget must resolve");
  assert.equal(target.targetObjective.gradeBand, "7");
  assert.equal(target.deliveryLevel, "4");
  assert.ok(target.bridgeSkills.length > 0, "must include prerequisite bridge skills from @aivo/skill-graphs");
});

test("WS2.4 & WS2.6 (authored_only mode): serves fixture certified grade-7 variant at grade-4 readability", async () => {
  const skillCode = "math-g7-unit-rates";
  const leveledLesson = makeGrade4LeveledLessonForGrade7Standard(skillCode);
  const measured = fleschKincaidGrade(extractProseFromLesson(leveledLesson));
  assert.ok(measured <= 5.5, `Expected grade-4 band readability (<= 5.5 FK), got ${measured}`);

  const fixtureTemplate = {
    id: "tpl-g7-unit-rates-d4-v1",
    lesson: leveledLesson,
  } as unknown as LessonTemplate;

  const plan = await selectAuthoredServePlan({
    tutorSlug: "math",
    targetObjectiveSkillId: skillCode,
    targetGrade: "7",
    deliveryLevel: "4",
    locale: "en",
    responseMode: "any",
    fallbackBridgeSkillId: "math-g4-equivalent-fractions",
    selectVariant: async (key) => {
      assert.equal(key.targetGrade, "7");
      assert.equal(key.readingDemand, "4");
      return {
        row: {
          id: "cert-row-fixture-1",
          tutorSlug: "math",
          skillCode,
          subjectId: "math",
          targetStandardCode: "7.RP.A.1",
          targetGrade: "7",
          readingDemandBand: "4",
          locale: "en",
          responseMode: "any",
          contentVersion: "offline-leveling/1",
          templateId: "tpl-g7-unit-rates-d4-v1",
          actualReadability: measured,
          expectedReadabilityMin: 2.5,
          expectedReadabilityMax: 5.5,
          answerKeyPreserved: true,
          accessibilityMetadata: { reviewerOfRecord: "automated_redteam_review_agent" },
          certificationStatus: "certified",
          reviewedBy: "verdict-ws9-001",
          reviewedAt: new Date(),
          createdAt: new Date(),
          updatedAt: new Date(),
        },
        template: fixtureTemplate,
      };
    },
  });

  assert.equal(plan.strategy, "certified_variant");
  assert.equal(plan.targetGrade, "7");
  assert.equal(plan.deliveryLevel, "4");
  assert.equal(plan.fallbackReason, null);
  if (plan.strategy === "certified_variant") {
    assert.equal(plan.variant.row.targetStandardCode, "7.RP.A.1");
    assert.equal(plan.variant.row.reviewedBy, "verdict-ws9-001");
  }

  // When no certified variant exists, fall back to bridge skill with explicit recorded reason.
  const fallbackPlan = await selectAuthoredServePlan({
    tutorSlug: "math",
    targetObjectiveSkillId: skillCode,
    targetGrade: "7",
    deliveryLevel: "4",
    locale: "en",
    responseMode: "any",
    fallbackBridgeSkillId: "math-g4-equivalent-fractions",
    selectVariant: async () => null,
    queueRequest: async () => ({ id: "req-missing-variant-1" }),
  });
  assert.equal(fallbackPlan.strategy, "bridge_fallback");
  assert.equal(fallbackPlan.fallbackReason, "certified_variant_unavailable_fallback_bridge");
  if (fallbackPlan.strategy === "bridge_fallback") {
    assert.equal(fallbackPlan.bridgeSkillId, "math-g4-equivalent-fractions");
    assert.equal(fallbackPlan.queuedRequestId, "req-missing-variant-1");
  }
});

test("WS2.3 & WS2.6 (llm mode + offline leveling pipeline): certifies grade-4 variant and blocks off-level grade-7 prose", async () => {
  assert.deepEqual(targetDeliveryLevelsForObjective("7"), ["6", "5", "4", "3"]);

  const skillCode = "7.RP.A.1";
  const goodDraft = makeGrade4LeveledLessonForGrade7Standard(skillCode);
  const badDraft = makeOffLevelGrade7ProseLesson(skillCode);

  // Stubbed LLM mode: good grade-4 draft passes hard readability & grounding gates.
  const goodGates = runGroundingGates({
    lesson: goodDraft,
    target: { skillCode },
    servedSkillCode: skillCode,
    requestedReadingDemand: "4",
    pinnedSources: [],
    citedSourceChunkIds: [],
    objectiveReference: { texts: ["Unit rates with ratios of fractions"], locale: "en" },
  });
  assert.equal(
    goodGates.hardFailure,
    false,
    `Unexpected hardFailure: ${JSON.stringify(goodGates.verdicts.filter((v) => v.verdict === "fail"))}`,
  );
  assert.equal(
    goodGates.verdicts.find((v) => v.validatorKey === "readability-heuristic")?.verdict,
    "pass",
  );

  // Off-level prose is blocked by hard readability gate.
  const badGates = runGroundingGates({
    lesson: badDraft,
    target: { skillCode },
    servedSkillCode: skillCode,
    requestedReadingDemand: "4",
    pinnedSources: [],
    citedSourceChunkIds: [],
    objectiveReference: { texts: ["Unit rates with ratios of fractions"], locale: "en" },
  });
  assert.equal(badGates.hardFailure, true);
  assert.equal(
    badGates.verdicts.find((v) => v.validatorKey === "readability-heuristic")?.verdict,
    "fail",
  );

  // Offline leveling pipeline inserts ONLY agent-passed variants with agent verdict id.
  const inserted: Record<string, unknown>[] = [];
  const run = await runOfflineLevelingPipeline({
    objective: {
      tutorSlug: "math",
      subjectId: "math",
      skillCode,
      targetStandardCode: "7.RP.A.1",
      targetGrade: "7",
      objectiveTitle: "Compute unit rates associated with ratios of fractions",
      locale: "en",
    },
    generateVariant: async ({ deliveryLevel }) => ({
      templateId: `tpl-7rp1-d${deliveryLevel}`,
      lesson: deliveryLevel === "3" ? badDraft : goodDraft,
      generatorModelId: "aivo-tutor",
      generatorModelFamily: "qwen",
    }),
    reviewVariant: async ({ deliveryLevel }) => ({
      passed: deliveryLevel !== "5", // reject level 5 at review agent stage
      verdictId: `verdict-ws9-d${deliveryLevel}`,
      reviewerModelId: "omniedu-9b-routine-tutor",
      reviewerModelFamily: "omni-edu",
      rubricVersion: "redteam-rubric/1",
      reasons: deliveryLevel === "5" ? ["age_register_mismatch"] : [],
    }),
    insertCertification: async (row) => {
      inserted.push(row);
    },
  });

  // Levels 6 and 4 certified; level 5 rejected by review agent; level 3 rejected by hard readability gate.
  assert.equal(run.certifiedCount, 2);
  assert.equal(inserted.length, 2);
  assert.deepEqual(
    inserted.map((r) => r.readingDemandBand),
    ["6", "4"],
  );
  assert.equal(inserted[1]?.reviewedBy, "verdict-ws9-d4");

  // Unsupported locale ("ja") returns readability not-run and refuses auto-certification.
  const unsupportedInserted: Record<string, unknown>[] = [];
  const unsupportedRun = await runOfflineLevelingPipeline({
    objective: {
      tutorSlug: "math",
      subjectId: "math",
      skillCode,
      targetStandardCode: "7.RP.A.1",
      targetGrade: "7",
      objectiveTitle: "Compute unit rates",
      locale: "ja",
    },
    generateVariant: async ({ deliveryLevel }) => ({
      templateId: `tpl-ja-d${deliveryLevel}`,
      lesson: goodDraft,
      generatorModelId: "aivo-tutor",
      generatorModelFamily: "qwen",
    }),
    reviewVariant: async () => ({
      passed: true,
      verdictId: "should-never-certify",
      reviewerModelId: "omniedu-9b-routine-tutor",
      reviewerModelFamily: "omni-edu",
      rubricVersion: "redteam-rubric/1",
    }),
    insertCertification: async (row) => {
      unsupportedInserted.push(row);
    },
  });
  assert.equal(unsupportedRun.certifiedCount, 0);
  assert.equal(unsupportedInserted.length, 0);
  assert.ok(unsupportedRun.items.every((i) => i.status === "rejected_readability_not_run"));
});
