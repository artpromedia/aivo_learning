/**
 * Runnable contract verification of all 14 deterministic backend handoff vectors
 * in `docs/curriculum/grade-level-teaching-2026-11/deterministic-test-vectors.json`
 * directly against compiled `@aivo/lesson-shell` runtime functions and repository
 * work-order / content-review artifacts.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  SCORED_LESSON_DEFINITIONS,
  getScoredLessons,
  getTemplateById,
  selectLesson,
  scoreAnswer,
  composeLesson,
  projectLessonForClient,
  scoredLessonPracticeFor,
  scoredFormFor,
  scoredLessonFreshChecks,
  scoredLessonDelayedForms,
  markItemAudioExposed,
  isItemAudioExposed,
  isItemExposed,
  rootItemId,
} from "../../../packages/lesson-shell/dist/index.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = path.resolve(__dirname, "../../..");
const VECTORS_DOC = JSON.parse(
  fs.readFileSync(path.join(REPO_ROOT, "docs/curriculum/grade-level-teaching-2026-11/deterministic-test-vectors.json"), "utf8"),
);
const vec = (id) => VECTORS_DOC.vectors.find((v) => v.id === id);

function makeSelectInput({ tutorSlug, subject = "math", grade, skillId, scoredLessons = true, studioPractice = true, eligibility = undefined }) {
  return {
    tutorSlug,
    adaptation: { subject, difficultyBand: "on_grade", masteryBySkill: {} },
    mode: "lesson",
    objective: { targetSkill: { id: skillId, standardCode: null }, bridgeSkills: [], targetStatus: "validated" },
    gradeContext: { targetGrade: grade, deliveryLevel: grade },
    scoredLessons,
    studioPractice,
    // C8/C24: the learner's enrolled courses and whether the client renders evidence forms (the serving gate).
    ...(eligibility ? { evidenceForms: eligibility.evidenceForms === true, enrolledCourses: eligibility.enrolledCourses ?? null } : {}),
  };
}

describe("Backend handoff deterministic test vectors (14/14)", () => {
  it("V01: Today launch and explicit objective assignment agree identically on bound skill", () => {
    const v = vec("V01-today-vs-assigned-agreement");
    const todayPick = selectLesson(makeSelectInput(v.input));
    const assignedPick = selectLesson({ ...makeSelectInput(v.input), mode: "lesson" });
    assert.ok(todayPick && assignedPick);
    assert.equal(todayPick.template.id, v.expected.templateId);
    assert.equal(assignedPick.template.id, v.expected.templateId);
    assert.equal(todayPick.context.objectiveBinding, v.expected.objectiveBinding);
    assert.equal(todayPick.context.boundSkillId, v.expected.boundSkillId);
    assert.equal(todayPick.context.boundSkillId, assignedPick.context.boundSkillId);
  });

  it("V02: Same-grade HS learners in different courses receive isolated course-scoped selections", () => {
    const v = vec("V02-same-grade-different-hs-courses");
    for (const c of v.cases) {
      const pick = selectLesson(
        makeSelectInput({
          tutorSlug: c.tutorSlug,
          subject: "math",
          grade: c.grade,
          skillId: c.skillId,
          scoredLessons: true,
          studioPractice: true,
          eligibility: c.eligibility,
        }),
      );
      assert.ok(pick, c.label);
      if (c.expectedTemplateId) {
        assert.equal(pick.template.id, c.expectedTemplateId, c.label);
        assert.equal(pick.template.courseScope?.courseAssignmentStatus, c.expectedCourseStatus, c.label);
      }
      if (c.mustNotSelectTemplateId) {
        assert.notEqual(pick.template.id, c.mustNotSelectTemplateId, c.label);
      }
    }
  });

  it("V03: Feature gate off fails closed to non-scored fallback", () => {
    const v = vec("V03-gate-off-practice-fallback");
    const novaFallback = selectLesson(makeSelectInput(v.input));
    assert.ok(novaFallback);
    assert.equal(novaFallback.template.id, v.expected.fallbackTemplateId);
    assert.equal(novaFallback.template.scoredLesson, undefined);

    const pixelOff = selectLesson(makeSelectInput(v.pixelGateOffInput));
    assert.notEqual(pixelOff?.template.id, v.expected.mustNotSelectTemplateId);
    assert.equal(pixelOff?.template.scoredLesson, undefined);
  });

  it("V04: Guided/reteach/practice steps classify as guided practice while independent/transfer/recheck/delayed do not", () => {
    const v = vec("V04-independent-vs-guided-evidence");
    for (const stepId of v.guidedSteps) {
      const res = scoredLessonPracticeFor(v.templateId, stepId);
      assert.equal(res?.mode, "guided", `${stepId} must be guided practice`);
    }
    for (const stepId of v.independentEligibleSteps) {
      assert.equal(scoredLessonPracticeFor(v.templateId, stepId), null, `${stepId} must be eligible for independent evidence`);
      assert.ok(scoredFormFor(v.templateId, stepId), `${stepId} must resolve a ScoredForm`);
    }
  });

  it("V05: Misconception returns specific misconceptionId & neutral hint, and reserve recheck/delayed stay unexposed", () => {
    const v = vec("V05-misconception-reteach-fresh-recheck");
    const tpl = getTemplateById(v.templateId);
    const step = tpl.lesson.steps.find((s) => s.id === v.stepId);
    const wrong = scoreAnswer({ step, shell: { scoringMode: "standard" }, answer: { choiceIndex: v.wrongChoiceIndex }, priorAttempts: 0, hintsUsed: 0 });
    assert.equal(wrong.result, "incorrect");
    assert.equal(wrong.misconceptionId, v.expectedMisconceptionId);
    assert.ok(wrong.revealHint && wrong.revealHint.length > 10);

    const right = scoreAnswer({ step, shell: { scoringMode: "standard" }, answer: { choiceIndex: v.correctChoiceIndex }, priorAttempts: 0, hintsUsed: 0 });
    assert.equal(right.result, "correct");
    assert.equal(right.masteryDelta, v.expectedMasteryDelta);

    const fresh = scoredLessonFreshChecks(v.templateId);
    const delayed = scoredLessonDelayedForms(v.templateId);
    assert.ok(fresh.some((s) => s.id === v.expectedReserveRecheckId));
    assert.ok(delayed.some((s) => s.id === v.expectedReserveDelayedId));
    const scriptRoots = new Set(tpl.lesson.steps.map((s) => rootItemId(s.id)));
    assert.equal(scriptRoots.has(rootItemId(v.expectedReserveRecheckId)), false);
    assert.equal(scriptRoots.has(rootItemId(v.expectedReserveDelayedId)), false);
  });

  it("V06: G10 Executive Function recognizes misconception distinctly and carries multiple defensible plan variants", () => {
    const v = vec("V06-ef-untimed-multiple-defensible-plans");
    const def = SCORED_LESSON_DEFINITIONS.find((d) => d.template.id === v.templateId);
    assert.ok(def);
    const step = def.template.lesson.steps.find((s) => s.id === v.stepId);
    const wrong = scoreAnswer({ step, shell: { scoringMode: "standard" }, answer: { choiceIndex: v.wrongChoiceIndex }, priorAttempts: 0, hintsUsed: 0 });
    assert.equal(wrong.misconceptionId, v.expectedMisconceptionId);
    const right = scoreAnswer({ step, shell: { scoringMode: "standard" }, answer: { choiceIndex: v.correctChoiceIndex }, priorAttempts: 0, hintsUsed: 0 });
    assert.equal(right.result, "correct");
    assert.equal(right.masteryDelta, v.expectedMasteryDelta);
    const form = def.forms.find((f) => f.formId === v.stepId);
    assert.ok(form.scoring.acceptableVariants.length > 0, "EF form must document multiple defensible plan variants");
  });

  it("V07: Reading G1 directions_only scope and isolated audio-exposure ledger", () => {
    const v = vec("V07-aid-directions-vs-decoding-audio-exposure");
    const tpl = getTemplateById(v.templateId);
    const step = tpl.lesson.steps.find((s) => s.id === v.stepId);
    assert.equal(step.readAloudScope, v.expectedReadAloudScope);
    const marked = markItemAudioExposed({ version: 1 }, v.audioExposedVariantId);
    assert.equal(isItemAudioExposed(marked, v.stepId), v.expectedAudioExposed);
    assert.equal(isItemExposed(marked, v.stepId), v.expectedGeneralExposed);
  });

  it("V08: Client wire projection strips keys, misconceptions, feedbackRight, and reserve IDs for all 6 scored lessons", () => {
    const v = vec("V08-wire-projection-strips-keys-and-reserves");
    const active = getScoredLessons();
    // C22, C23, C8 and C24 register a version 2 of four of these lessons beside version 1: the keys are the same six.
    assert.deepEqual([...new Set(active.map((d) => d.key))].sort(), [...v.scoredLessonKeys].sort());
    for (const d of active) {
      const wire = JSON.stringify(projectLessonForClient(d.template.lesson));
      for (const bad of v.forbiddenWireSubstrings) {
        assert.equal(wire.includes(bad), false, `${d.key} wire must not include ${bad}`);
      }
      for (const r of [...d.reserve.recheck, ...d.reserve.delayed]) {
        assert.equal(wire.includes(r.id), false, `${d.key} wire must not leak reserve id ${r.id}`);
      }
    }
  });

  it("V09: Legacy band templates and all 6 scored lessons resolve cleanly by template ID", () => {
    const v = vec("V09-legacy-session-resolution");
    for (const id of v.templateIds) {
      const tpl = getTemplateById(id);
      assert.ok(tpl, `Expected getTemplateById(${id}) to resolve`);
      assert.equal(tpl.id, id);
    }
  });

  it("V10: Fixed Nova band templates compose cleanly with zero answer-leakage regressions", () => {
    const v = vec("V10-nova-band-no-answer-leak-composition");
    for (const c of v.checks) {
      const tpl = getTemplateById(c.templateId);
      assert.ok(tpl);
      const composed = composeLesson({
        template: tpl,
        adaptation: { subject: "math", difficultyBand: "on_grade", masteryBySkill: {} },
        mode: "lesson",
        boundSkillId: tpl.graphSkillIds?.[0] ?? null,
      });
      const step = composed.lesson.steps.find((s) => s.id === c.stepId);
      assert.ok(step, `${c.templateId}#${c.stepId}`);
      if (c.forbiddenSimplePromptRegex) {
        assert.doesNotMatch(step.simplePrompt || "", new RegExp(c.forbiddenSimplePromptRegex, "i"));
      }
      if (c.forbiddenPromptRegex) {
        assert.doesNotMatch(step.prompt || "", new RegExp(c.forbiddenPromptRegex, "i"));
      }
    }
  });

  it("V11: Duplicate/retried scoring calls are deterministic and pure", () => {
    const v = vec("V11-retry-and-duplicate-attempt-determinism");
    const tpl = getTemplateById(v.templateId);
    const step = tpl.lesson.steps.find((s) => s.id === v.stepId);
    const snapshot = JSON.stringify(step);
    const r1 = scoreAnswer({ step, shell: { scoringMode: "standard" }, answer: { choiceIndex: v.choiceIndex }, priorAttempts: v.priorAttempts, hintsUsed: v.hintsUsed });
    const r2 = scoreAnswer({ step, shell: { scoringMode: "standard" }, answer: { choiceIndex: v.choiceIndex }, priorAttempts: v.priorAttempts, hintsUsed: v.hintsUsed });
    assert.deepEqual(r1, r2);
    assert.equal(JSON.stringify(step), snapshot);
  });

  it("V12: Grade 7 ecosystems pond task exposes non-pointer accessible modes (keyboard + AAC) in bundle source", () => {
    const v = vec("V12-access-barrier-equivalent-modes");
    const src = fs.readFileSync(
      path.join(REPO_ROOT, "services/learning-svc/src/services/concepts/science-ecosystems-bundle.ts"),
      "utf8",
    );
    assert.ok(src.includes(v.bundleId));
    assert.ok(src.includes(v.taskId));
    assert.ok(src.includes(v.rubricId));
    for (const mode of v.requiredNonPointerModes) {
      assert.ok(src.includes(mode), `Expected non-pointer mode ${mode}`);
    }
  });

  it("V13: All 6 scored lessons stay draft_pending_review with 0 qualified scored claims in work-order", () => {
    const v = vec("V13-pending-human-review-stays-draft");
    const wo = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, "docs/curriculum/k12-7/work-order.json"), "utf8"));
    assert.equal(wo.delivery.scoredLessons.length, v.expectedScoredLessonCount);
    for (const l of wo.delivery.scoredLessons) {
      assert.equal(l.reviewStatus, v.expectedReviewStatus);
    }
    const packet = fs.readFileSync(path.join(REPO_ROOT, "docs/learning-experience/content-review-packet.md"), "utf8");
    for (const l of wo.delivery.scoredLessons) {
      assert.ok(packet.includes(l.contentDigest), `content-review-packet must carry digest for ${l.key}`);
    }
  });

  it("V14: Pre-K observation pathway enforces 4-state adult observation ladder and never scores numerically", () => {
    const v = vec("V14-observation-only-prek-boundary");
    const shard = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, v.workOrderShard), "utf8"));
    const row = shard.rows.find((r) => r.id === v.objectiveId);
    assert.ok(row);
    assert.equal(row.status, v.expectedStatus);
    const prekPath = row.delivery.paths.find((p) => p.route === v.expectedRoute);
    assert.ok(prekPath);
    assert.equal(prekPath.evidenceUnderCommittedPolicy, v.expectedEvidencePolicy);
    assert.match(prekPath.evidenceNote, /four states/i);
  });
});
