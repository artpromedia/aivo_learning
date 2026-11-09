/**
 * BX06 — the teacher's syllabus chooses the lesson (pedagogy half).
 *
 * resolveCurriculumTarget binds the walked skill to the canonical objective:
 *   bound   — the walk IS the objective's mapped skill → validated, the
 *             objective's text is the lesson objective;
 *   bridge  — the walk is the mapped skill's nearest prerequisite on the
 *             learner's path → bridge_only at the skill's own band, the goal
 *             "Building toward this week's class topic: …", never credited;
 *   unbound — a teacher objective with no steering skill
 *             (teacher_objective_unbound) or a walk outside it → the walked
 *             skill's own target, NEVER validated, no class claim.
 * The contract carries the binding (only when present — legacy digests are
 * unchanged) and conformance labels the serve truthfully.
 */
import { describe, expect, it } from "vitest";
import {
  objectiveBridgeGoal,
  resolveCurriculumTarget,
  TEACHER_OBJECTIVE_UNBOUND,
  type CanonicalCurriculumTargetLike,
} from "../adaptive/curriculum-target.js";
import { buildLessonInstructionContract, checkLessonConformance } from "../adaptive/instruction-contract.js";
import type { AccessPlan, CurriculumTarget } from "../adaptive/types.js";

const NBT_B4 = {
  id: "ccss-math.4.NBT.B.4",
  title: "Add and subtract multi-digit numbers",
  gradeBand: "4",
  prerequisites: ["ccss-math.2.NBT.A.1"],
  frameworkRefs: [{ framework: "CCSS-Math", code: "4.NBT.B.4" }],
};
const NBT_A1 = {
  id: "ccss-math.2.NBT.A.1",
  title: "Place value to 1000",
  gradeBand: "2",
  prerequisites: ["ccss-math.1.NBT.B.2"],
  frameworkRefs: [{ framework: "CCSS-Math", code: "2.NBT.A.1" }],
};

const TEACHER_OBJECTIVE: CanonicalCurriculumTargetLike = {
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
};

const PLAN: AccessPlan = {
  languageComplexity: "4",
  readingDemand: "4",
  visualSupport: "light",
  audioSupport: false,
  responseMode: "typing",
  choiceCount: 4,
  stepSize: "standard",
  examplesRequired: 1,
  hintPolicy: "on_request",
  promptHierarchy: [],
  breakPolicy: "standard",
  estimatedSessionLengthMinutes: 15,
  scaffoldLevel: "moderate",
};

function contractFor(target: CurriculumTarget, skill: typeof NBT_B4, bridges: Array<typeof NBT_B4> = []) {
  return buildLessonInstructionContract({
    builtAt: "2026-10-25T12:00:00.000Z",
    scope: {
      tenantId: "t",
      learnerId: "l",
      tutorSlug: "nova",
      subject: "math",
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
      target,
      enrolledGrade: "4",
      targetGrade: "4",
      deliveryLevel: "2",
      gradeTargetSource: "alignment",
      curriculumVersionId: "ver-4",
      objectiveId: "obj-nbt",
      sourceType: "teacher_uploaded_plan",
      plannerTargetSource: "resolver",
    },
    skills: {
      targetSkill: { id: skill.id, title: skill.title, gradeBand: skill.gradeBand, standardCode: skill.frameworkRefs[0]!.code },
      bridgeSkills: bridges.map((b) => ({ id: b.id, title: b.title, gradeBand: b.gradeBand, standardCode: b.frameworkRefs[0]!.code, reason: "bridge" })),
    },
    access: { plan: PLAN, scaffoldRung: 1 },
    language: { instructionLanguage: "en" },
    sequence: { scoringMode: "graded" },
    provenance: { plannerVersion: "p", sequencerVersion: "s", selectionReasonCodes: [], scriptMode: "authored_only" },
  });
}

describe("BX06 objective binding", () => {
  it("bound: the walk is the mapped skill → validated, the teacher's objective text is the lesson objective", () => {
    const t = resolveCurriculumTarget({ subjectId: "math", enrolledGrade: "4", skill: NBT_B4, canonicalTarget: TEACHER_OBJECTIVE });
    expect(t.targetStatus).toBe("validated");
    expect(t.targetSkillId).toBe("ccss-math.4.NBT.B.4");
    expect(t.lessonObjective).toBe(TEACHER_OBJECTIVE.objectiveText);
    expect(t.curriculumSource).toBe("teacher_plan");
    expect(t.objectiveBinding).toMatchObject({
      state: "bound",
      basis: "skill_ref",
      objectiveId: "obj-nbt",
      mappedSkillIds: ["ccss-math.4.NBT.B.4"],
      classClaimAllowed: true,
    });
    const c = contractFor(t, NBT_B4);
    expect(c.curriculum.objectiveBinding?.state).toBe("bound");
    expect(checkLessonConformance(c, { skillCode: "ccss-math.4.NBT.B.4", locale: "en", contentSource: "authored" }).servedRole).toBe("target");
  });

  it("bridge: the walk is the mapped skill's prerequisite → bridge_only, 'Building toward…', servedRole bridge", () => {
    const t = resolveCurriculumTarget({
      subjectId: "math",
      enrolledGrade: "4",
      skill: NBT_A1,
      canonicalTarget: TEACHER_OBJECTIVE,
      canonicalPrerequisitePath: { destinationSkillId: "ccss-math.4.NBT.B.4", distance: 1 },
    });
    expect(t.targetStatus).toBe("bridge_only");
    expect(t.creditsTargetGrade).toBe(false);
    expect(t.targetSkillId).toBe("ccss-math.2.NBT.A.1");
    expect(t.objectiveGradeBand).toBe("2");
    expect(t.targetGrade).toBe("4");
    expect(t.lessonObjective).toBe(objectiveBridgeGoal(TEACHER_OBJECTIVE.objectiveText!));
    expect(t.lessonObjective).toMatch(/^Building toward this week's class topic: Fluently add/);
    expect(t.unit).toBe("Multi-digit addition");
    expect(t.objectiveBinding).toMatchObject({
      state: "bridge",
      basis: "prerequisite_path",
      destinationSkillId: "ccss-math.4.NBT.B.4",
      pathDistance: 1,
      classClaimAllowed: true,
    });
    const c = contractFor(t, NBT_A1);
    // The bound bridge skill is unshifted into the bridge list with the
    // destination named, and the target slot claims nothing.
    expect(c.skills.bridgeSkills[0]!.id).toBe("ccss-math.2.NBT.A.1");
    expect(c.skills.bridgeSkills[0]!.reason).toMatch(/class objective \(ccss-math\.4\.NBT\.B\.4\)/);
    expect(c.sequence.objectives.some((o) => o.kind === "target")).toBe(false);
    expect(checkLessonConformance(c, { skillCode: "ccss-math.2.NBT.A.1", locale: "en", contentSource: "authored" }).servedRole).toBe("bridge");
  });

  it("teacher_objective_unbound: no steering skill → the walk's own target, never validated, no class claim", () => {
    const t = resolveCurriculumTarget({
      subjectId: "math",
      enrolledGrade: "4",
      skill: NBT_B4,
      graphTitle: "Mathematics — Grades 1–8",
      canonicalTarget: { ...TEACHER_OBJECTIVE, skillRefs: [], mappingStatus: "unmapped", unboundReason: TEACHER_OBJECTIVE_UNBOUND },
    });
    expect(t.targetStatus).toBe("unresolved");
    expect(t.remediation).toBe("map_objective_to_graph_skill");
    expect(t.creditsTargetGrade).toBe(false);
    expect(t.lessonObjective).toBe(NBT_B4.title);
    expect(t.lessonObjective).not.toBe(TEACHER_OBJECTIVE.objectiveText);
    expect(t.curriculumSource).toBe("aivo_default");
    expect(t.objectiveBinding).toMatchObject({ state: "unbound", reason: "teacher_objective_unbound", classClaimAllowed: false });
    // Conformance: the served walked skill is UNRESOLVED (not a mismatch) —
    // practice, no hard failure, servedRole unbound.
    const c = contractFor(t, NBT_B4);
    const r = checkLessonConformance(c, { skillCode: "ccss-math.4.NBT.B.4", locale: "en", contentSource: "authored" });
    expect(r.servedRole).toBe("unbound");
    expect(r.checks.find((x) => x.check === "objective_binding")!.verdict).toBe("unresolved");
    expect(r.hardFailure).toBe(false);
  });

  it("only the BX06 unbound remediations relax objective_binding: an unauthorized overshoot still FAILS (R02 gate kept)", () => {
    const NF_5 = {
      id: "ccss-math.5.NF.A.1",
      title: "Add fractions with unlike denominators",
      gradeBand: "5",
      prerequisites: [],
      frameworkRefs: [{ framework: "CCSS-Math", code: "5.NF.A.1" }],
    };
    const served = { skillCode: "ccss-math.5.NF.A.1", locale: "en", contentSource: "authored" as const };
    // No canonical objective: an above-grade walk is unresolved with the
    // stretch remediation — serving it is a hard failure, as before BX06.
    const overshoot = resolveCurriculumTarget({ subjectId: "math", enrolledGrade: "4", skill: NF_5 });
    expect(overshoot.targetStatus).toBe("unresolved");
    expect(overshoot.remediation).toBe("authorize_stretch_or_sequence_on_grade_skill");
    const r1 = checkLessonConformance(contractFor(overshoot, NF_5), served);
    expect(r1.checks.find((x) => x.check === "objective_binding")!.verdict).toBe("fail");
    expect(r1.hardFailure).toBe(true);
    // The same overshoot under an UNBOUND teacher objective keeps the
    // stretch remediation and still fails: the binding does not excuse it.
    const unboundOvershoot = resolveCurriculumTarget({
      subjectId: "math",
      enrolledGrade: "4",
      skill: NF_5,
      canonicalTarget: { ...TEACHER_OBJECTIVE, skillRefs: [], unboundReason: TEACHER_OBJECTIVE_UNBOUND },
    });
    expect(unboundOvershoot.objectiveBinding?.state).toBe("unbound");
    expect(unboundOvershoot.remediation).toBe("authorize_stretch_or_sequence_on_grade_skill");
    const r2 = checkLessonConformance(contractFor(unboundOvershoot, NF_5), served);
    expect(r2.checks.find((x) => x.check === "objective_binding")!.verdict).toBe("fail");
    expect(r2.hardFailure).toBe(true);
    // An unresolvable grade band is not excused either.
    const odd = { ...NF_5, gradeBand: "??" };
    const unresolvable = resolveCurriculumTarget({ subjectId: "math", enrolledGrade: "4", skill: odd });
    expect(unresolvable.remediation).toBe("unresolvable_objective_grade_band");
    expect(checkLessonConformance(contractFor(unresolvable, odd), served).hardFailure).toBe(true);
  });

  it("a below-grade walk under an unbound teacher objective stays the honest R02 bridge_only, never validated", () => {
    const t = resolveCurriculumTarget({
      subjectId: "math",
      enrolledGrade: "4",
      skill: NBT_A1,
      canonicalTarget: { ...TEACHER_OBJECTIVE, skillRefs: [], unboundReason: TEACHER_OBJECTIVE_UNBOUND },
    });
    expect(t.targetStatus).toBe("bridge_only");
    expect(t.objectiveBinding?.state).toBe("unbound");
    expect(t.lessonObjective).toBe(NBT_A1.title);
  });

  it("legacy canonical (no refs, no verdict) keeps pre-BX06 behaviour and its contract digest shape", () => {
    const legacy = { ...TEACHER_OBJECTIVE, skillRefs: undefined, standardCodes: ["6.RP.A.2"] };
    const t = resolveCurriculumTarget({ subjectId: "math", enrolledGrade: "4", skill: NBT_B4, canonicalTarget: legacy });
    expect(t.targetStatus).toBe("validated");
    expect(t.objectiveBinding).toBeUndefined();
    expect("objectiveBinding" in contractFor(t, NBT_B4).curriculum).toBe(false);
  });

  it("a legacy canonical whose validated standard code the walk carries is bound by standard code", () => {
    const t = resolveCurriculumTarget({
      subjectId: "math",
      enrolledGrade: "4",
      skill: NBT_B4,
      canonicalTarget: { ...TEACHER_OBJECTIVE, skillRefs: undefined },
    });
    expect(t.objectiveBinding).toMatchObject({ state: "bound", basis: "standard_code" });
    expect(t.targetStatus).toBe("validated");
  });
});
