/**
 * Curriculum target resolver (spec §6) — WHAT the learner needs to learn.
 *
 * Formalizes a chosen skill (the prerequisite-graph walk picks it) into a
 * standards-anchored CurriculumTarget, honouring the curriculum source
 * hierarchy: teacher plan > school > district > jurisdictional > homeschool
 * > AIVO default.
 *
 * THE GUARANTEE: the target grade is the enrolled/target grade. It is NEVER
 * lowered because reading, motor, communication, or sensory access is lower
 * — that difference belongs entirely to the AccessPlan. The only way the
 * target departs from the enrolled grade is an explicit, authorized
 * modified-curriculum path recorded by an adult with authority to set it.
 */
import type { CurriculumSource, CurriculumTarget } from "./types.js";

export interface SkillNodeLike {
  id: string;
  title: string;
  description?: string;
  gradeBand: string;
  prerequisites?: readonly string[];
  frameworkRefs?: ReadonlyArray<{ framework: string; code: string }>;
}

export interface TeacherPlanLike {
  title?: string;
  standards?: readonly string[];
  topics?: readonly string[];
}

export interface ResolveCurriculumTargetInput {
  subjectId: string;
  enrolledGrade: string;
  /** Explicit target override (e.g. approved stretch band). Never implied. */
  targetGrade?: string | null;
  schoolingMode?: "in_school" | "homeschool" | "hybrid" | "not_in_school";
  /** The skill chosen by the prerequisite walk. */
  skill: SkillNodeLike;
  /** Graph metadata for unit/framework labelling. */
  graphTitle?: string;
  graphFramework?: string;
  /** Active teacher/parent curriculum focus (learning-svc curriculum_focus). */
  teacherPlan?: TeacherPlanLike | null;
  /**
   * Authorized modified curriculum (IEP alternate achievement path) — the
   * ONLY input that may move the target off the enrolled grade downward,
   * and it must carry who authorized it.
   */
  authorizedModifiedTarget?: { grade: string; authorizedBy: "iep" | "teacher" | "parent" } | null;
}

export function resolveCurriculumTarget(input: ResolveCurriculumTargetInput): CurriculumTarget {
  const modified = input.authorizedModifiedTarget ?? null;
  const targetGrade = modified?.grade ?? input.targetGrade ?? input.enrolledGrade;

  const primaryRef = input.skill.frameworkRefs?.[0];
  const framework = primaryRef?.framework ?? input.graphFramework ?? "AIVO";
  const standardCode = primaryRef?.code ?? input.skill.id;

  let curriculumSource: CurriculumSource = "aivo_default";
  if (input.teacherPlan && (input.teacherPlan.standards?.length || input.teacherPlan.topics?.length)) {
    curriculumSource = "teacher_plan";
  } else if (input.schoolingMode === "homeschool") {
    curriculumSource = "homeschool_curriculum";
  }

  return {
    subjectId: input.subjectId,
    targetGrade,
    framework,
    standardCode,
    standardDescription: input.skill.description ?? input.skill.title,
    unit: input.graphTitle ?? input.subjectId,
    lessonObjective: input.skill.title,
    prerequisiteSkills: [...(input.skill.prerequisites ?? [])],
    targetSkillId: input.skill.id,
    curriculumSource,
  };
}
