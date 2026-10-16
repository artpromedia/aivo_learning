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
 *
 * THE SECOND GUARANTEE (R02, red-team review Oct 2026): a never-lowered
 * grade LABEL is not proof that the carried objective teaches that grade.
 * When the skill walk supplies a lower-grade skill and no canonical
 * objective is pinned, the resolver says so: `targetStatus: "bridge_only"`,
 * `objectiveGradeBand` = the skill's own band, `creditsTargetGrade: false`.
 * It never relabels a grade-4 standard as the grade-6 objective.
 */
import { gradeBandIndex, normalizeGradeBand } from "@aivo/scoring";
import type {
  CurriculumSource,
  CurriculumTarget,
  CurriculumTargetRemediation,
  CurriculumTargetStatus,
} from "./types.js";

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

  // Target/bridge separation (R02). The objective the resolver CARRIES has
  // a grade band of its own: the canonical objective's class grade when a
  // complete canonical target rules, otherwise the walked skill's band. The
  // target grade is compared against it; a carried band below the target
  // is a bridge, never the target itself.
  const carriedBand = canonicalUsable
    ? normalizeGradeBand(canonical?.gradeTarget ?? targetGrade)
    : normalizeGradeBand(input.skill.gradeBand === "PRE_K" ? "K" : input.skill.gradeBand);
  const targetBand = normalizeGradeBand(targetGrade);
  let targetStatus: CurriculumTargetStatus;
  let remediation: CurriculumTargetRemediation | null = null;
  if (canonicalUsable || modified) {
    // A complete canonical objective is the class target by definition; an
    // authorized modified target is validated at ITS grade by its authority.
    targetStatus = "validated";
  } else if (carriedBand === null || targetBand === null) {
    targetStatus = "unresolved";
    remediation = "unresolvable_objective_grade_band";
  } else {
    const delta = gradeBandIndex(carriedBand) - gradeBandIndex(targetBand);
    if (delta === 0) {
      targetStatus = "validated";
    } else if (delta < 0) {
      targetStatus = "bridge_only";
      remediation = "pin_canonical_objective_or_sequence_on_grade_skill";
    } else if (input.targetGrade && normalizeGradeBand(input.targetGrade) === carriedBand) {
      // An explicit approved stretch band that the skill sits on.
      targetStatus = "validated";
    } else {
      targetStatus = "unresolved";
      remediation = "authorize_stretch_or_sequence_on_grade_skill";
    }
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
    prerequisiteSkills: [...(input.skill.prerequisites ?? [])],
    targetSkillId: input.skill.id,
    curriculumSource,
    objectiveGradeBand: carriedBand,
    targetStatus,
    creditsTargetGrade: targetStatus === "validated",
    remediation,
  };
}
