/**
 * BX06 — the teacher's syllabus chooses the lesson (pure learning-svc half;
 * the DB-backed end-to-end cases live in bx06-syllabus-steering.test.ts).
 *
 * Pins:
 *   - the sequencer walks TO the objective's mapped skill, or — when the
 *     child cannot reach it yet — to its NEAREST prerequisite on their path
 *     (decision.canonicalFocus.outcome "prerequisite_path"), never to an
 *     unrelated generic next skill;
 *   - delivery level is applied to the teacher's topic: a grade-7 class
 *     topic for a child delivered at grade 3 resolves to the topic's
 *     prerequisite chain inside the child's band, as a BRIDGE whose
 *     destination is the teacher's objective and whose goal says
 *     "Building toward this week's class topic: …";
 *   - a teacher objective with no steering skill is teacher_objective_unbound:
 *     no focus at all (not even its standard codes), the default walk runs,
 *     the target is never validated;
 *   - contract C wire parsing: objectiveDetails skillRefs in either stored
 *     shape reach the planner (they were hardcoded [] before);
 *   - weekly-plan objectives carry their own mapping (contract A/B);
 *   - child copy: the WhyLesson card claims the class goal only for a
 *     steering teacher target / bound-or-bridge binding.
 */
process.env.AIVO_FEATURE_WHY_LESSON_PANEL ??= "true";
import { test } from "node:test";
import assert from "node:assert/strict";
import { decideNextSkill } from "../src/services/skill-sequencer.js";
import { canonicalFocusSets, planAdaptiveLesson } from "../src/services/adaptive-lesson-planner.js";
import {
  buildResolvedTarget,
  canonicalTargetForPlanner,
  objectiveDetailsFrom,
} from "../src/services/instructional-target.js";
import { plannerTargetFromWeeklyPlan, type ActiveWeeklyPlan } from "../src/services/weekly-plan-target.js";
import { flattenSkillRefs, mappingSteers, normalizeMappingStatus } from "../src/services/objective-skill-mapping.js";
import { assembleWhyLessonDescriptor } from "../src/services/why-lesson.js";
import { curriculumContextFor, scriptGroundingKey } from "../src/services/lesson-script-generator.js";
import { buildLessonInstructionContract } from "@aivo/pedagogy";

const BASE = {
  learnerId: "l1",
  tenantId: "t1",
  tutorSlug: "nova",
  subject: "Math",
  functioningLevel: "STANDARD",
  activeAccommodations: [] as string[],
  scaffoldLevels: null,
  masteredSkillIds: new Set<string>(),
  recentSkillIds: new Set<string>(),
};

const NBT_OBJECTIVE = {
  curriculumVersionId: "ver-4",
  unitId: "unit-2",
  unitTitle: "Multi-digit addition",
  objectiveId: "obj-nbt",
  objectiveText: "Fluently add and subtract multi-digit whole numbers.",
  standardCodes: ["4.NBT.B.4"],
  framework: "CCSS",
  gradeTarget: "4",
  sourceType: "teacher_uploaded_plan",
  skillRefs: ["ccss-math.4.NBT.B.4"],
  mappingStatus: "confirmed",
} as const;

// ── sequencer ──────────────────────────────────────────────────────────────

test("sequencer: an eligible mapped skill IS the pick (focus_matched)", () => {
  const d = decideNextSkill({
    subject: "Math",
    deliveryLevel: "4",
    gradeTarget: "4",
    masteredSkillIds: new Set(),
    focusSkillIds: new Set(["ccss-math.4.NBT.B.4"]),
  });
  assert.equal(d.selected?.skillId, "ccss-math.4.NBT.B.4");
  assert.equal(d.canonicalFocus?.outcome, "focus_matched");
  assert.ok(d.selectionReasonCodes.includes("canonical-target-focus"));
});

test("sequencer: an unreachable mapped skill → its NEAREST prerequisite on the child's path", () => {
  // Delivery level 2: 4.NBT.B.4's prerequisite 2.NBT.A.1 sits inside the
  // window unmastered, so 4.NBT.B.4 is not yet eligible.
  const d = decideNextSkill({
    subject: "Math",
    deliveryLevel: "2",
    gradeTarget: "4",
    masteredSkillIds: new Set(),
    focusSkillIds: new Set(["ccss-math.4.NBT.B.4"]),
  });
  assert.equal(d.selected?.skillId, "ccss-math.2.NBT.A.1");
  assert.deepEqual(d.canonicalFocus, {
    outcome: "prerequisite_path",
    destinationSkillIds: ["ccss-math.4.NBT.B.4"],
    bridgeDestinationSkillId: "ccss-math.4.NBT.B.4",
    pathDistance: 1,
  });
  assert.ok(d.selectionReasonCodes.includes("canonical-target-prerequisite-path"));
  assert.ok(!d.selectionReasonCodes.includes("canonical-focus-unmatched"));
});

test("sequencer: a mastered mapped skill is not bridged toward (unmatched → generic walk)", () => {
  const d = decideNextSkill({
    subject: "Math",
    deliveryLevel: "4",
    gradeTarget: "4",
    masteredSkillIds: new Set(["ccss-math.4.NBT.B.4"]),
    focusSkillIds: new Set(["ccss-math.4.NBT.B.4"]),
  });
  assert.equal(d.canonicalFocus?.outcome, "unmatched");
  assert.notEqual(d.selected?.skillId, "ccss-math.2.NBT.A.1");
});

test("sequencer: a below-window objective the child can do now IS the pick (review week), with or without prerequisites", () => {
  // Grade-4 class revisiting grade-3 skills for a child delivered at 4.
  // 3.OA.A.1 has a prerequisite (2.OA.B.2, below the window → provisional);
  // 3.NF.A.1 has none. Neither is bridged around — both are taught directly.
  for (const focus of ["ccss-math.3.OA.A.1", "ccss-math.3.NF.A.1"]) {
    const d = decideNextSkill({
      subject: "Math",
      deliveryLevel: "4",
      gradeTarget: "4",
      masteredSkillIds: new Set(),
      focusSkillIds: new Set([focus]),
    });
    assert.equal(d.selected?.skillId, focus, focus);
    assert.equal(d.canonicalFocus?.outcome, "focus_matched", focus);
    assert.equal(d.canonicalFocus?.bridgeDestinationSkillId, null);
    assert.ok(d.selectionReasonCodes.includes("canonical-target-focus"));
    assert.ok(d.selectionReasonCodes.includes("canonical-target-below-window"));
  }
  // A mastered below-window objective is not re-taught (and not bridged).
  const mastered = decideNextSkill({
    subject: "Math",
    deliveryLevel: "4",
    gradeTarget: "4",
    masteredSkillIds: new Set(["ccss-math.3.NF.A.1"]),
    focusSkillIds: new Set(["ccss-math.3.NF.A.1"]),
  });
  assert.equal(mastered.canonicalFocus?.outcome, "unmatched");
});

test("planner: a below-band teacher objective is taught as the objective (bound), never as a bridge toward it", () => {
  for (const [skillId, code] of [
    ["ccss-math.3.OA.A.1", "3.OA.A.1"],
    ["ccss-math.3.NF.A.1", "3.NF.A.1"],
  ] as const) {
    const plan = planAdaptiveLesson({
      ...BASE,
      learnerGradeLevel: "4",
      alignment: { grade_band: "4", delivery_level: "4" },
      canonicalCurriculumTarget: { ...NBT_OBJECTIVE, objectiveText: `Review ${code}`, standardCodes: [code], skillRefs: [skillId] },
    })!;
    assert.equal(plan.skill?.skillId, skillId);
    assert.equal(plan.objectiveBinding?.state, "bound", skillId);
    assert.equal(plan.objectiveBinding?.objectiveId, "obj-nbt");
    assert.equal(plan.curriculumTarget?.targetStatus, "validated");
    assert.equal(plan.curriculumTarget?.lessonObjective, `Review ${code}`);
    assert.ok(!plan.curriculumTarget?.lessonObjective.startsWith("Building toward"));
  }
});

test("sequencer: no focus → no canonicalFocus record (pre-BX06 decisions unchanged)", () => {
  const d = decideNextSkill({ subject: "Math", deliveryLevel: "4", gradeTarget: "4", masteredSkillIds: new Set() });
  assert.equal(d.canonicalFocus, undefined);
});

// ── planner ────────────────────────────────────────────────────────────────

test("planner: grade-4 child on grade → the target skill is the mapped graph skill, bound to the teacher objective", () => {
  const plan = planAdaptiveLesson({
    ...BASE,
    learnerGradeLevel: "4",
    alignment: { grade_band: "4", delivery_level: "4" },
    canonicalCurriculumTarget: NBT_OBJECTIVE,
  });
  assert.ok(plan?.curriculumTarget);
  assert.equal(plan!.skill?.skillId, "ccss-math.4.NBT.B.4");
  assert.equal(plan!.curriculumTarget!.targetSkillId, "ccss-math.4.NBT.B.4");
  assert.equal(plan!.curriculumTarget!.targetStatus, "validated");
  assert.equal(plan!.curriculumTarget!.lessonObjective, NBT_OBJECTIVE.objectiveText);
  assert.equal(plan!.objectiveBinding?.state, "bound");
  assert.equal(plan!.objectiveBinding?.objectiveId, "obj-nbt");
});

test("planner: the same objective for a child at delivery level 2 → bridge skill below it, objective as destination", () => {
  const plan = planAdaptiveLesson({
    ...BASE,
    learnerGradeLevel: "4",
    alignment: { grade_band: "4", delivery_level: "2" },
    canonicalCurriculumTarget: NBT_OBJECTIVE,
  });
  assert.ok(plan?.curriculumTarget);
  assert.equal(plan!.skill?.skillId, "ccss-math.2.NBT.A.1");
  assert.equal(plan!.curriculumTarget!.targetStatus, "bridge_only");
  assert.equal(plan!.curriculumTarget!.creditsTargetGrade, false);
  assert.equal(plan!.objectiveBinding?.state, "bridge");
  assert.equal(plan!.objectiveBinding?.destinationSkillId, "ccss-math.4.NBT.B.4");
  assert.equal(
    plan!.curriculumTarget!.lessonObjective,
    "Building toward this week's class topic: Fluently add and subtract multi-digit whole numbers.",
  );
  assert.equal(plan!.prerequisiteBridge[0]?.skillId, "ccss-math.2.NBT.A.1");
  assert.match(plan!.prerequisiteBridge[0]!.reason, /path to the class objective/);
  assert.match(plan!.explanations[0]!.decision, /bridge toward the class objective/);
  assert.doesNotMatch(plan!.explanations[0]!.parentFacingSummary, /no .*objective is pinned/i);
});

test("planner: a grade-7 class topic for a child delivered at grade 3 resolves to the topic's prerequisite chain in-band", () => {
  const plan = planAdaptiveLesson({
    ...BASE,
    learnerGradeLevel: "7",
    alignment: { grade_band: "7", delivery_level: "3" },
    canonicalCurriculumTarget: {
      ...NBT_OBJECTIVE,
      objectiveId: "obj-ns",
      unitTitle: "Rational numbers",
      objectiveText: "Add and subtract rational numbers, including negatives.",
      standardCodes: ["7.NS.A.1"],
      gradeTarget: "7",
      skillRefs: ["ccss-math.7.NS.A.1"],
    },
  });
  assert.ok(plan?.curriculumTarget && plan.skill);
  // 7.NS.A.1 → 5.NF.A.1 → 4.NF.B.3 → 3.NF.A.1: the only rung the child can
  // take at delivery band 3 is the grade-3 unit-fraction skill.
  assert.equal(plan!.skill!.skillId, "ccss-math.3.NF.A.1");
  assert.equal(plan!.skill!.gradeBand, "3");
  assert.equal(plan!.curriculumTarget!.targetGrade, "7");
  assert.equal(plan!.curriculumTarget!.targetStatus, "bridge_only");
  assert.equal(plan!.objectiveBinding?.state, "bridge");
  assert.equal(plan!.objectiveBinding?.destinationSkillId, "ccss-math.7.NS.A.1");
  assert.equal(plan!.objectiveBinding?.pathDistance, 3);
  assert.match(plan!.curriculumTarget!.lessonObjective, /^Building toward this week's class topic: Add and subtract rational/);
  // The contract the lesson is checked against names the bridge and the
  // destination; a served lesson teaching the bridge skill is servedRole bridge.
  const contract = buildContract(plan!);
  assert.equal(contract.curriculum.objectiveBinding?.state, "bridge");
  assert.ok(contract.skills.bridgeSkills.some((b) => b.id === "ccss-math.3.NF.A.1"));
});

test("planner: teacher_objective_unbound → no focus, default walk, never validated, practice copy", () => {
  const unbound = {
    ...NBT_OBJECTIVE,
    skillRefs: [],
    mappingStatus: "unmapped",
    unboundReason: "teacher_objective_unbound" as const,
  };
  assert.deepEqual(canonicalFocusSets(unbound), {}, "not even the standard codes steer");
  const plan = planAdaptiveLesson({
    ...BASE,
    learnerGradeLevel: "4",
    alignment: { grade_band: "4", delivery_level: "4" },
    canonicalCurriculumTarget: unbound,
  });
  assert.ok(plan?.curriculumTarget);
  assert.equal(plan!.skillDecision.canonicalFocus, undefined);
  assert.notEqual(plan!.curriculumTarget!.targetStatus, "validated");
  assert.notEqual(plan!.curriculumTarget!.lessonObjective, NBT_OBJECTIVE.objectiveText);
  assert.equal(plan!.objectiveBinding?.state, "unbound");
  assert.equal(plan!.objectiveBinding?.reason, "teacher_objective_unbound");
  assert.equal(plan!.objectiveBinding?.classClaimAllowed, false);
  assert.match(plan!.explanations[0]!.learnerFacingSummary, /practising/);
});

// ── grounding block ────────────────────────────────────────────────────────

test("grounding: the generator's block receives the objective text, unit title and mapped skill", () => {
  const plan = planAdaptiveLesson({
    ...BASE,
    learnerGradeLevel: "4",
    alignment: { grade_band: "4", delivery_level: "4" },
    canonicalCurriculumTarget: NBT_OBJECTIVE,
  })!;
  const contract = buildContract(plan);
  const ctx = curriculumContextFor({ instructionContract: contract } as never)!;
  const block = ctx.classObjective as Record<string, unknown>;
  assert.equal(block.objectiveText, NBT_OBJECTIVE.objectiveText);
  assert.equal(block.unitTitle, "Multi-digit addition");
  assert.deepEqual(block.mappedSkillIds, ["ccss-math.4.NBT.B.4"]);
  assert.equal(block.binding, "bound");
  assert.deepEqual((ctx.objectives as Array<{ text: string }>).map((o) => o.text), [NBT_OBJECTIVE.objectiveText]);
  // A legacy contract (no binding) keeps its grounding key shape.
  const legacyPlan = planAdaptiveLesson({ ...BASE, learnerGradeLevel: "4", alignment: { grade_band: "4", delivery_level: "4" } })!;
  const legacy = buildContract(legacyPlan);
  assert.equal("classObjective" in (curriculumContextFor({ instructionContract: legacy } as never) ?? {}), false);
  assert.match(scriptGroundingKey({ instructionContract: contract, tutorSlug: "nova", subject: "Math", skillCode: "x", gradeTarget: "4", deliveryLevel: "4", locale: "en", functioningLevel: "STANDARD" } as never), /^sha256:/);
});

// ── wire parsing (contract C) ──────────────────────────────────────────────

test("contract C: objectiveDetails skillRefs (either stored shape) reach the planner target and the wire target", () => {
  const context = {
    curriculumSource: "teacher_uploaded_plan",
    curriculumVersionId: "ver-4",
    activeUnit: "Multi-digit addition",
    gradeLevel: "4",
    standards: ["4.NBT.B.4"],
    objectiveDetails: [
      {
        id: "obj-nbt",
        text: NBT_OBJECTIVE.objectiveText,
        standardCodes: ["4.NBT.B.4"],
        skillRefs: [{ graph: "ccss-math-1-8", skillId: "ccss-math.4.NBT.B.4" }, "ccss-math.4.NBT.B.4", " "],
        mappingStatus: "confirmed",
      },
    ],
    provenance: { objectiveIds: ["obj-nbt"], unitId: "unit-2" },
  };
  assert.deepEqual(objectiveDetailsFrom(context)[0]!.skillRefs, ["ccss-math.4.NBT.B.4"]);
  const { target } = canonicalTargetForPlanner(context);
  assert.deepEqual(target?.skillRefs, ["ccss-math.4.NBT.B.4"]);
  assert.equal(target?.unboundReason, null);
  const wire = buildResolvedTarget({
    context,
    learnerId: "l1",
    tenantId: "t1",
    subject: "math",
    externalFocusEntry: null,
    supplementalRequested: false,
  });
  assert.deepEqual(wire.curriculum.objectives[0]!.skillRefs, ["ccss-math.4.NBT.B.4"]);

  // No steering skill on a TEACHER objective → teacher_objective_unbound.
  const unmapped = canonicalTargetForPlanner({
    ...context,
    objectiveDetails: [{ ...context.objectiveDetails[0], skillRefs: [], mappingStatus: "unmapped" }],
  });
  assert.equal(unmapped.target?.unboundReason, "teacher_objective_unbound");
  // A school curriculum keeps its legacy semantics (no stamp).
  const school = canonicalTargetForPlanner({
    ...context,
    curriculumSource: "school_curriculum",
    objectiveDetails: [{ ...context.objectiveDetails[0], skillRefs: [] }],
  });
  assert.equal(school.target?.unboundReason, null);
});

test("mapping rules mirror brain-svc: shapes, backfill status, contract B", () => {
  assert.deepEqual(flattenSkillRefs('[{"graph":"g","skillId":"a"},{"skill_id":"b"},"a"]'), ["a", "b"]);
  assert.deepEqual(flattenSkillRefs(null), []);
  assert.equal(normalizeMappingStatus(undefined, ["a"]), "confirmed");
  assert.equal(normalizeMappingStatus(undefined, []), "unmapped");
  assert.equal(normalizeMappingStatus("weird", ["a"]), "unmapped");
  assert.equal(mappingSteers("confirmed", false), true);
  assert.equal(mappingSteers("proposed", false), false);
  assert.equal(mappingSteers("proposed", true), true);
  assert.equal(mappingSteers("unmapped", true), false);
});

test("weekly plan: the chosen objective carries its OWN standard codes + steering skill refs", () => {
  const plan: ActiveWeeklyPlan = {
    id: "p1",
    revision: 1,
    scopeType: "LEARNER",
    subject: "math",
    curriculumVersionId: null,
    weekStart: "2026-10-19",
    weekEnd: "2026-10-25",
    timezone: "UTC",
    objectives: [
      {
        orderIndex: 0,
        text: "Add multi-digit numbers",
        skillRefs: ["ccss-math.4.NBT.B.4"],
        standardCodes: ["4.NBT.B.4"],
        mappingStatus: "proposed",
      },
    ],
  };
  const off = plannerTargetFromWeeklyPlan(plan, null);
  assert.deepEqual(off.standardCodes, ["4.NBT.B.4"]);
  assert.deepEqual(off.skillRefs, [], "a proposal does not steer by default");
  assert.equal(off.unboundReason, "teacher_objective_unbound");
  const on = plannerTargetFromWeeklyPlan(plan, null, undefined, { proposedMappingsSteer: true });
  assert.deepEqual(on.skillRefs, ["ccss-math.4.NBT.B.4"]);
  assert.equal(on.unboundReason, null);
});

// ── child-facing copy ──────────────────────────────────────────────────────

test("WhyLesson claims the class goal only when the teacher target steers / the binding allows it", () => {
  const row = {
    curriculumSource: "teacher_uploaded_plan",
    schoolingMode: "in_school",
    curriculumProvenance: { unit: "Multi-digit addition" },
  };
  const steering = assembleWhyLessonDescriptor({
    row: {
      ...row,
      curriculumProvenance: { ...row.curriculumProvenance, teacherTarget: { steering: true }, objectiveBinding: { state: "bound", classClaimAllowed: true } },
    },
    objectiveText: NBT_OBJECTIVE.objectiveText,
  });
  assert.equal(steering?.goal.objectiveText, NBT_OBJECTIVE.objectiveText);
  for (const prov of [
    // Copy rule (changed from the pin that let a steering teacher target
    // alone name the class goal): with no binding verdict the lesson is not
    // shown as the class's goal.
    { teacherTarget: { steering: true } },
    { teacherTarget: { steering: false, reason: "teacher_alignment_off" } },
    { teacherTarget: { steering: false, reason: "teacher_objective_unbound" } },
    { teacherTarget: { steering: true }, objectiveBinding: { state: "unbound", classClaimAllowed: false } },
  ]) {
    const d = assembleWhyLessonDescriptor({
      row: { ...row, curriculumProvenance: { ...row.curriculumProvenance, ...prov } },
      objectiveText: NBT_OBJECTIVE.objectiveText,
    });
    assert.equal(d, null, `no class claim and no false 'no class plan' card for ${JSON.stringify(prov)}`);
  }
});

function buildContract(plan: NonNullable<ReturnType<typeof planAdaptiveLesson>>) {
  return buildLessonInstructionContract({
    builtAt: "2026-10-25T12:00:00.000Z",
    scope: {
      tenantId: "t1",
      learnerId: "l1",
      tutorSlug: "nova",
      subject: "Math",
      subjectKey: "math",
      mode: "lesson",
      profileRevisionId: null,
      profileVersion: null,
      profileReviewStatus: null,
      brainStateId: null,
      brainVersion: null,
      brainApprovalStatus: null,
      consentEffective: null,
    },
    curriculum: {
      target: plan.curriculumTarget,
      enrolledGrade: plan.targets.gradeTarget,
      targetGrade: plan.targets.gradeTarget,
      deliveryLevel: plan.targets.deliveryLevel,
      gradeTargetSource: plan.targets.source,
      sourceType: "teacher_uploaded_plan",
      plannerTargetSource: "resolver",
    },
    skills: {
      targetSkill: plan.skill
        ? { id: plan.skill.skillId, title: plan.skill.title, gradeBand: plan.skill.gradeBand, standardCode: plan.skill.frameworkRefs[0]?.code ?? null }
        : null,
      bridgeSkills: plan.prerequisiteBridge.map((b) => ({ id: b.skillId, title: b.title, gradeBand: b.gradeBand ?? "", standardCode: b.standardCode, reason: b.reason })),
    },
    access: { plan: plan.accessPlan, scaffoldRung: plan.scaffoldRung },
    language: { instructionLanguage: "en" },
    sequence: { scoringMode: "graded" },
    provenance: { plannerVersion: plan.plannerVersion, sequencerVersion: plan.skillDecision.sequencerVersion, selectionReasonCodes: plan.skillDecision.selectionReasonCodes, scriptMode: "authored_only" },
  });
}
