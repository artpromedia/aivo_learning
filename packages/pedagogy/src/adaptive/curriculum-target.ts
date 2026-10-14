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

/**
 * The exact canonical instructional target as resolved by the ONE server-side
 * curriculum resolver (syllabus-sync WS3). When supplied, it IS the target:
 * the skill walk may map/enrich it (targetSkillId, prerequisite bridge) but
 * must never replace WHICH objective is taught.
 */
export interface CanonicalCurriculumTargetLike {
  /** Exact `curriculum_versions.id` pin (published human-reviewed version). */
  curriculumVersionId?: string | null;
  unitId?: string | null;
  unitTitle?: string | null;
  objectiveId?: string | null;
  objectiveText?: string | null;
  /** Catalogue-VALIDATED standard codes only. */
  standardCodes?: readonly string[];
  framework?: string | null;
  /** The CLASS grade target — never lowered by learner-profile adaptation. */
  gradeTarget?: string | null;
  /** Resolver vocabulary: teacher_uploaded_plan | school_curriculum | … */
  sourceType?: string | null;
  /** Internal skill-graph refs the objective maps onto (enrichment). */
  skillRefs?: readonly string[];
}

/** Resolver source vocabulary → pedagogy CurriculumSource. Unknown values
 *  map to aivo_default rather than inventing an authority. */
const RESOLVER_SOURCE_MAP: Readonly<Record<string, CurriculumSource>> = {
  teacher_uploaded_plan: "teacher_plan",
  school_curriculum: "school_curriculum",
  district_curriculum: "district_curriculum",
  jurisdictional_curriculum: "jurisdictional_curriculum",
  homeschool_framework: "homeschool_curriculum",
};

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
   * The canonical published target from the live resolver. PRESERVED when
   * present: unit/objective/standard/grade come from here, and the internal
   * graph only supplies the skill mapping — never an unrelated next skill.
   */
  canonicalTarget?: CanonicalCurriculumTargetLike | null;
  /**
   * Authorized modified curriculum (IEP alternate achievement path) — the
   * ONLY input that may move the target off the enrolled grade downward,
   * and it must carry who authorized it.
   */
  authorizedModifiedTarget?: { grade: string; authorizedBy: "iep" | "teacher" | "parent" } | null;
}

export function resolveCurriculumTarget(input: ResolveCurriculumTargetInput): CurriculumTarget {
  const modified = input.authorizedModifiedTarget ?? null;
  const canonical = input.canonicalTarget ?? null;
  // B08: a canonical claim that names an objective ID but carries no
  // objective text is INCOMPLETE — using it produced a mixed tuple (the
  // new objective's id over another objective's lesson text, the audited
  // fractions-vs-addition probe). An incomplete canonical target is not
  // usable at all: the resolver either supplies the complete objective or
  // no canonical authority is claimed.
  const canonicalComplete = !canonical?.objectiveId || Boolean(canonical?.objectiveText);
  const canonicalUsable = Boolean(
    canonical && canonicalComplete && (canonical.objectiveText || canonical.unitTitle),
  );

  const canonicalGrade = canonicalUsable ? (canonical?.gradeTarget ?? null) : null;
  const targetGrade =
    modified?.grade ?? canonicalGrade ?? input.targetGrade ?? input.enrolledGrade;

  if (canonical && !canonicalUsable) {
    throw new Error("curriculum_target_unresolved: complete the canonical objective before planning");
  }
  const grade = (s: string) => s.trim().replace(/^grade[ _-]*/i, "").toUpperCase();
  if (!modified && grade(targetGrade) !== grade(input.enrolledGrade)) {
    throw new Error("curriculum_target_unresolved: a changed grade requires an authorized modified curriculum");
  }
  if (!canonicalUsable && grade(input.skill.gradeBand) !== grade(targetGrade)) {
    throw new Error("curriculum_target_unresolved: resolve an on-grade target; lower-grade skills are bridges, not target credit");
  }

  const graphMapsToTarget = canonical?.skillRefs?.includes(input.skill.id) || input.skill.frameworkRefs?.some(ref => canonical?.standardCodes?.includes(ref.code));
  const primaryRef = input.skill.frameworkRefs?.[0];
  const framework =
    (canonicalUsable ? canonical?.framework ?? null : null) ??
    primaryRef?.framework ??
    input.graphFramework ??
    "AIVO";
  const standardCode =
    (canonicalUsable ? canonical?.standardCodes?.[0] ?? null : null) ??
    primaryRef?.code ??
    input.skill.id;

  let curriculumSource: CurriculumSource = "aivo_default";
  if (canonicalUsable && canonical?.sourceType) {
    curriculumSource = RESOLVER_SOURCE_MAP[canonical.sourceType] ?? "aivo_default";
  } else if (input.teacherPlan && (input.teacherPlan.standards?.length || input.teacherPlan.topics?.length)) {
    curriculumSource = "teacher_plan";
  } else if (input.schoolingMode === "homeschool") {
    curriculumSource = "homeschool_curriculum";
  }

  return {
    subjectId: input.subjectId,
    targetGrade,
    framework,
    standardCode,
    standardDescription: canonicalUsable
      ? (canonical?.objectiveText ?? canonical?.unitTitle ?? input.skill.description ?? input.skill.title)
      : (input.skill.description ?? input.skill.title),
    unit: canonicalUsable ? (canonical?.unitTitle ?? input.graphTitle ?? input.subjectId) : (input.graphTitle ?? input.subjectId),
    lessonObjective: canonicalUsable
      ? (canonical?.objectiveText ?? input.skill.title)
      : input.skill.title,
    prerequisiteSkills: !canonicalUsable || graphMapsToTarget ? [...(input.skill.prerequisites ?? [])] : [],
    targetSkillId: canonicalUsable
      ? canonical?.skillRefs?.find(id => id === input.skill.id) ??
        (input.skill.frameworkRefs?.some(ref => canonical?.standardCodes?.includes(ref.code))
          ? input.skill.id : canonical?.skillRefs?.[0] ?? `objective:${canonical?.objectiveId}`)
      : input.skill.id,
    curriculumSource,
  };
}
