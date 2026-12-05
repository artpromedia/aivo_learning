import {
  buildLessonInstructionContract,
  resolveCurriculumTarget,
  TEACHER_OBJECTIVE_UNBOUND,
  type AccessPlan,
  type CanonicalCurriculumTargetLike,
} from "@aivo/pedagogy";
import type { EvalCell } from "./corpus.js";

export type CurriculumProbeRole = "bound" | "bridge" | "unbound";

export interface TeacherMaterialLine {
  kind: "worked_example";
  text: string;
  anchor_label: string;
}

export interface CurriculumProbe {
  role: CurriculumProbeRole;
  teacherMaterial: readonly TeacherMaterialLine[];
}

const ACCESS_PLAN: AccessPlan = {
  languageComplexity: "3", readingDemand: "3", visualSupport: "moderate",
  audioSupport: true, responseMode: "touch", choiceCount: 3, stepSize: "small",
  examplesRequired: 1, hintPolicy: "after_first_error", promptHierarchy: ["model"],
  breakPolicy: "frequent", estimatedSessionLengthMinutes: 10, scaffoldLevel: "moderate",
};

const SKILLS = {
  bound: { code: "3.NF.A.3d", title: "Compare unit fractions using wholes of the same size" },
  bridge: { code: "3.NF.A.1", title: "Name one equal part of a whole as a unit fraction" },
  unbound: { code: "3.NBT.A.2", title: "Add whole numbers in a word problem" },
} as const;

const SKILL_PREFIX = "ccss-math.";
const FRACTION_BAR_METHOD = "Use fraction bars of equal length to model the equal parts.";
const MATERIAL: TeacherMaterialLine = {
  kind: "worked_example",
  text: "Start with two paper strips of equal length. Split one into three equal parts and the other into five. Show one part on each strip before comparing.",
  anchor_label: "Synthetic term plan, page 2",
};
const CANONICAL: CanonicalCurriculumTargetLike = {
  curriculumVersionId: "eval-fractions-v1",
  unitId: "eval-fractions",
  unitTitle: "Comparing unit fractions",
  objectiveId: "eval-compare-unit-fractions",
  objectiveText: SKILLS.bound.title,
  standardCodes: [SKILLS.bound.code],
  skillRefs: [SKILL_PREFIX + SKILLS.bound.code],
  framework: "CCSS-Math",
  gradeTarget: "3",
  sourceType: "teacher_uploaded_plan",
  mappingStatus: "confirmed",
  teacherConstraints: [FRACTION_BAR_METHOD],
  sourceAnchor: { label: "Synthetic term plan", page: 2, locator: "Worked example" },
};

/** Fixed synthetic curriculum rows, deliberately independent of the sampling budget. */
export function curriculumProbeCells(base: EvalCell): EvalCell[] {
  return (["bound", "bridge", "unbound"] as const).map((role) => {
    const { code, title } = SKILLS[role];
    const id = SKILL_PREFIX + code;
    const target = resolveCurriculumTarget({
      subjectId: "math",
      enrolledGrade: base.gradeTarget,
      skill: {
        id, title, gradeBand: base.deliveryLevel,
        prerequisites: [],
        frameworkRefs: [{ framework: "CCSS-Math", code }],
      },
      canonicalTarget: role === "unbound"
        ? { ...CANONICAL, skillRefs: [], mappingStatus: "unmapped", unboundReason: TEACHER_OBJECTIVE_UNBOUND }
        : CANONICAL,
      // The graph's unit-fraction prerequisite comes before the comparison objective.
      ...(role === "bridge"
        ? { canonicalPrerequisitePath: { destinationSkillId: SKILL_PREFIX + SKILLS.bound.code, distance: 4 } }
        : {}),
    });
    const instructionContract = buildLessonInstructionContract({
      builtAt: "2026-12-05T00:00:00.000Z",
      // These are synthetic contract identifiers. The generation request takes
      // the curriculum projection, which omits the contract's scope.
      scope: {
        tenantId: "eval-tenant", learnerId: "eval-learner", tutorSlug: "nova",
        subject: base.subject, subjectKey: "math", mode: "lesson",
        profileRevisionId: "eval-profile", profileVersion: 1, profileReviewStatus: "approved",
        brainStateId: "eval-brain", brainVersion: 1, brainApprovalStatus: "approved", consentEffective: true,
      },
      curriculum: {
        target, enrolledGrade: base.gradeTarget, targetGrade: base.gradeTarget,
        deliveryLevel: base.deliveryLevel, gradeTargetSource: "alignment_subject",
        curriculumVersionId: role === "unbound" ? null : CANONICAL.curriculumVersionId,
        unitId: role === "unbound" ? null : CANONICAL.unitId,
        objectiveId: role === "unbound" ? null : CANONICAL.objectiveId,
        sourceType: role === "unbound" ? null : CANONICAL.sourceType,
        plannerTargetSource: "resolver",
      },
      skills: {
        targetSkill: { id, title, gradeBand: base.deliveryLevel, standardCode: code }, bridgeSkills: [],
      },
      access: { plan: ACCESS_PLAN, scaffoldRung: 2 },
      language: { instructionLanguage: "en" },
      sequence: { scoringMode: "graded" },
      provenance: { plannerVersion: "adaptive-planner/1", sequencerVersion: "skill-sequencer/2", selectionReasonCodes: [], scriptMode: "llm_required" },
    });
    return {
      ...base,
      cellId: `curriculum.${role}`,
      topic: title,
      skillCode: id,
      instructionContract,
      // The class source does not steer a practice-only target.
      curriculumProbe: { role, teacherMaterial: role === "unbound" ? [] : [MATERIAL] },
    };
  });
}
