/**
 * R02 at the planner (red-team review Oct 2026): a grade-6 learner delivered
 * at grade 4 with no canonical objective pinned walks to a grade-4 skill.
 * The planner must label that skill as a BRIDGE (plan row, mastery
 * evidence plan, adult explanation) — never as the grade-6 objective — and
 * keep the target grade at 6.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { planAdaptiveLesson } from "../src/services/adaptive-lesson-planner.js";

const BASE = {
  learnerId: "l1",
  tenantId: "t1",
  tutorSlug: "nova",
  subject: "Math",
  learnerGradeLevel: "6",
  functioningLevel: "STANDARD",
  activeAccommodations: [] as string[],
  scaffoldLevels: null,
  masteredSkillIds: new Set<string>(),
  recentSkillIds: new Set<string>(),
};

test("R02: below-target walked skill is a bridge, the target grade stays 6, and the bridge credits nothing", () => {
  const plan = planAdaptiveLesson({
    ...BASE,
    alignment: { grade_band: "6", delivery_level: "4" },
  });
  assert.ok(plan && plan.skill && plan.curriculumTarget);
  assert.equal(plan.targets.gradeTarget, "6");
  assert.equal(plan.targets.deliveryLevel, "4");
  const t = plan.curriculumTarget!;
  if (t.objectiveGradeBand !== "6") {
    assert.equal(t.targetGrade, "6");
    assert.equal(t.targetStatus, "bridge_only");
    assert.equal(t.creditsTargetGrade, false);
    assert.equal(plan.prerequisiteBridge[0]?.skillId, plan.skill!.skillId, "the walked skill is listed as a bridge");
    const lead = plan.explanations[0]!;
    assert.match(lead.decision, /bridge/i);
    assert.match(lead.parentFacingSummary, /does not count toward/i);
    assert.doesNotMatch(lead.parentFacingSummary, /teaches the grade-6 objective/i);
  } else {
    assert.equal(t.targetStatus, "validated");
  }
});

const CANONICAL_6RP = {
  curriculumVersionId: "cv-1",
  unitId: "u-1",
  unitTitle: "Ratios & unit rates",
  objectiveId: "obj-1",
  objectiveText: "Use ratio reasoning to solve unit-rate problems.",
  standardCodes: ["6.RP.A.2"],
  framework: "CCSS",
  gradeTarget: "6",
  sourceType: "teacher_uploaded_plan" as const,
  skillRefs: [],
};

test("a COMPLETE canonical grade-6 objective: validated when the walk reaches it; an honest BRIDGE when the walk sits lower", () => {
  // Until the 2026-11-06 graph promotion 6.RP.A.2 matched no graph node, so
  // a complete canonical target read `validated` whatever the walk served —
  // the card could claim "teaches the grade-6 objective" over a grade-4
  // prerequisite lesson. The promoted Wave-1 graph carries the node, so the
  // BX06 bridge classification now applies: a walk below the objective is a
  // bridge TOWARD it and credits nothing.
  const low = planAdaptiveLesson({
    ...BASE,
    alignment: { grade_band: "6", delivery_level: "4" },
    canonicalCurriculumTarget: CANONICAL_6RP,
  });
  assert.ok(low && low.curriculumTarget);
  assert.equal(low.curriculumTarget!.targetStatus, "bridge_only");
  assert.equal(low.curriculumTarget!.creditsTargetGrade, false);
  assert.doesNotMatch(low.explanations[0]!.parentFacingSummary, /teaches the grade-6 objective/i);

  // Delivered ON grade, the walk binds the objective itself → validated,
  // the canonical text is the lesson objective, and the card may say so.
  const onGrade = planAdaptiveLesson({
    ...BASE,
    alignment: { grade_band: "6", delivery_level: "6" },
    masteredSkillIds: new Set<string>(["ccss-math.6.RP.A.1"]),
    canonicalCurriculumTarget: CANONICAL_6RP,
  });
  assert.ok(onGrade && onGrade.curriculumTarget);
  assert.equal(onGrade.curriculumTarget!.targetStatus, "validated", JSON.stringify(onGrade.curriculumTarget));
  assert.equal(onGrade.curriculumTarget!.lessonObjective, "Use ratio reasoning to solve unit-rate problems.");
  assert.equal(onGrade.curriculumTarget!.creditsTargetGrade, true);
});

test("on-grade delivery: the walked skill is the validated AIVO-default target", () => {
  const plan = planAdaptiveLesson({
    ...BASE,
    alignment: { grade_band: "4", delivery_level: "4" },
    learnerGradeLevel: "4",
  });
  assert.ok(plan && plan.curriculumTarget);
  assert.equal(plan.curriculumTarget!.targetStatus, "validated");
  assert.equal(plan.curriculumTarget!.objectiveGradeBand, "4");
});
