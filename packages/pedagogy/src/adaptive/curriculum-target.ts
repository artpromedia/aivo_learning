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
  CurriculumObjectiveBinding,
  CurriculumSource,
  CurriculumSourceAnchor,
  CurriculumTarget,
  CurriculumTargetRemediation,
  CurriculumTargetStatus,
} from "./types.js";

/**
 * BX06: the typed verdict the ONE instructional-target plane stamps on a
 * TEACHER-sourced objective (syllabus or weekly plan) that carries no
 * steering graph skill — unmapped, or a proposal the tenant does not let
 * steer. The default walk runs and the objective is never claimed.
 */
export const TEACHER_OBJECTIVE_UNBOUND = "teacher_objective_unbound" as const;

/** BX06: the learner-facing goal of a bridge toward the class objective. */
export function objectiveBridgeGoal(objectiveText: string): string {
  return `Building toward this week's class topic: ${objectiveText}`;
}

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
  /**
   * Internal skill-graph refs the objective maps onto. BX06: ONLY the
   * STEERING mappings (confirmed; proposed under the tenant policy) — the
   * sequencer walks to these skills (or their nearest prerequisite on the
   * learner's path) and the binding verdict is computed against them.
   */
  skillRefs?: readonly string[];
  /** BX06: the objective's mapping status (proposed | confirmed | unmapped). */
  mappingStatus?: string | null;
  /**
   * BX06: set by the instructional-target plane when a TEACHER objective has
   * no steering skill. The objective is then never draped over the walked
   * skill and never `validated` — the default walk is honest practice.
   */
  unboundReason?: typeof TEACHER_OBJECTIVE_UNBOUND | null;
  /**
   * SG08: method/material lines the class source requires for THIS objective
   * (wire contract §2 `teacherConstraints`). Untrusted source text — it is
   * normalised here and only ever rendered as quoted data.
   */
  teacherConstraints?: readonly string[] | null;
  /** SG08: where THIS objective sits in the class source (contract §2). */
  sourceAnchor?: { label?: unknown; page?: unknown; locator?: unknown } | null;
}

/** SG08 bounds: a constraint is a short source line, not a document. */
export const TEACHER_CONSTRAINT_MAX_CHARS = 300;
export const TEACHER_CONSTRAINTS_MAX = 8;

function oneLine(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const text = value.replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, " ").replace(/\s{2,}/g, " ").trim();
  if (!text) return null;
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

/**
 * SG08: normalise untrusted teacher-constraint lines — strings only, one
 * line each, bounded, de-duplicated, order preserved (the source's order is
 * meaningful). Anything else is dropped rather than guessed at.
 */
export function normalizeTeacherConstraints(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const item of raw) {
    const line = oneLine(item, TEACHER_CONSTRAINT_MAX_CHARS);
    if (line && !out.includes(line)) out.push(line);
    if (out.length >= TEACHER_CONSTRAINTS_MAX) break;
  }
  return out;
}

/**
 * SG08: accept ONLY the wire-contract anchor shape `{ label, page, locator }`
 * with a non-empty label. Legacy anchors of other shapes (`{ line }`,
 * `{ start, end }`) are not a displayable source position → null.
 */
export function normalizeSourceAnchor(raw: unknown): CurriculumSourceAnchor | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const a = raw as Record<string, unknown>;
  const label = oneLine(a.label, 160);
  if (!label) return null;
  const page = typeof a.page === "number" && Number.isInteger(a.page) && a.page > 0 ? a.page : null;
  return { label, page, locator: oneLine(a.locator, 160) };
}

/** The class-source fields a target carries when the class objective is in
 *  play. Absent keys (not empty values) keep legacy targets byte-identical. */
function classSourceFields(
  canonical: CanonicalCurriculumTargetLike,
): Pick<CurriculumTarget, "teacherConstraints" | "sourceAnchor"> {
  const teacherConstraints = normalizeTeacherConstraints(canonical.teacherConstraints);
  const sourceAnchor = normalizeSourceAnchor(canonical.sourceAnchor);
  return {
    ...(teacherConstraints.length > 0 ? { teacherConstraints } : {}),
    ...(sourceAnchor ? { sourceAnchor } : {}),
  };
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
  /**
   * BX06: the sequencer reached the canonical objective's skill only via its
   * prerequisite chain — the walked skill is the nearest prerequisite of
   * `destinationSkillId` on this learner's path (`distance` hops below it).
   */
  canonicalPrerequisitePath?: { destinationSkillId: string; distance: number } | null;
}

/**
 * BX06 — how the walked skill relates to a usable canonical objective.
 * null = legacy canonical (no skill refs, no verdict, no code match, no
 * path): the pre-BX06 behaviour stands for it.
 */
function bindObjective(
  input: ResolveCurriculumTargetInput,
  canonical: CanonicalCurriculumTargetLike,
): CurriculumObjectiveBinding | null {
  const refs = [...(canonical.skillRefs ?? [])].filter((r) => typeof r === "string" && r.length > 0);
  const codes = new Set(canonical.standardCodes ?? []);
  const walkedCodes = (input.skill.frameworkRefs ?? []).map((r) => r.code);
  const path = input.canonicalPrerequisitePath ?? null;
  const base = {
    objectiveId: canonical.objectiveId ?? null,
    objectiveText: canonical.objectiveText ?? null,
    unitTitle: canonical.unitTitle ?? null,
    sourceType: canonical.sourceType ?? null,
    mappingStatus: canonical.mappingStatus ?? null,
    mappedSkillIds: refs,
    walkedSkillId: input.skill.id,
  };
  const make = (
    state: CurriculumObjectiveBinding["state"],
    basis: CurriculumObjectiveBinding["basis"],
    reason: CurriculumObjectiveBinding["reason"],
    dest: { destinationSkillId: string; distance: number } | null = null,
  ): CurriculumObjectiveBinding => ({
    state,
    basis,
    reason,
    ...base,
    destinationSkillId: dest?.destinationSkillId ?? null,
    pathDistance: dest?.distance ?? null,
    classClaimAllowed: state !== "unbound",
  });
  if (refs.length === 0 && canonical.unboundReason === TEACHER_OBJECTIVE_UNBOUND) {
    return make("unbound", null, TEACHER_OBJECTIVE_UNBOUND);
  }
  if (refs.length > 0) {
    if (refs.includes(input.skill.id)) return make("bound", "skill_ref", null);
    if (path && refs.includes(path.destinationSkillId)) return make("bridge", "prerequisite_path", null, path);
    return make("unbound", null, "walk_outside_objective");
  }
  if (walkedCodes.some((c) => codes.has(c))) return make("bound", "standard_code", null);
  if (path) return make("bridge", "prerequisite_path", null, path);
  return null;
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
  const canonicalHasObjective = Boolean(
    canonical && canonicalComplete && (canonical.objectiveText || canonical.unitTitle),
  );
  // BX06: a usable canonical objective is only DRAPED over the walked skill
  // when the walk actually teaches it (bound) — or, for a legacy canonical
  // with no binding evidence either way, as before. A bridge carries the
  // objective as its DESTINATION; an unbound walk carries none of it.
  const binding = canonicalHasObjective && canonical ? bindObjective(input, canonical) : null;
  if (binding && binding.state !== "bound") {
    return resolveDetachedTarget(input, canonical!, binding);
  }
  const canonicalUsable = canonicalHasObjective;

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
    ...(binding ? { objectiveBinding: binding } : {}),
    // SG08: only when the canonical objective IS the lesson objective.
    ...(canonicalUsable && canonical?.objectiveText ? classSourceFields(canonical) : {}),
  };
}

/**
 * BX06: the target for a walk that is a BRIDGE toward the canonical
 * objective, or UNBOUND from it. The canonical objective's text is never the
 * lesson objective here and the target is never `validated`:
 *   bridge  → bridge_only at the walked skill's own band; the lesson goal is
 *             "Building toward this week's class topic: …"; the class unit
 *             and source frame it; it credits nothing.
 *   unbound → the walked skill's own target (AIVO default authority); an
 *             on-grade skill that would otherwise read `validated` is
 *             `unresolved` with the mapping remediation — honest practice.
 */
function resolveDetachedTarget(
  input: ResolveCurriculumTargetInput,
  canonical: CanonicalCurriculumTargetLike,
  binding: CurriculumObjectiveBinding,
): CurriculumTarget {
  const primaryRef = input.skill.frameworkRefs?.[0];
  const skillBand = normalizeGradeBand(input.skill.gradeBand === "PRE_K" ? "K" : input.skill.gradeBand);
  if (binding.state === "bridge") {
    const targetGrade = canonical.gradeTarget ?? input.targetGrade ?? input.enrolledGrade;
    const destinationText = canonical.objectiveText ?? canonical.unitTitle ?? input.skill.title;
    return {
      subjectId: input.subjectId,
      targetGrade,
      framework: primaryRef?.framework ?? input.graphFramework ?? "AIVO",
      standardCode: primaryRef?.code ?? input.skill.id,
      standardDescription: input.skill.description ?? input.skill.title,
      unit: canonical.unitTitle ?? input.graphTitle ?? input.subjectId,
      lessonObjective: objectiveBridgeGoal(destinationText),
      prerequisiteSkills: [...(input.skill.prerequisites ?? [])],
      targetSkillId: input.skill.id,
      curriculumSource: (canonical.sourceType && RESOLVER_SOURCE_MAP[canonical.sourceType]) || "aivo_default",
      objectiveGradeBand: skillBand,
      targetStatus: "bridge_only",
      creditsTargetGrade: false,
      remediation: null,
      objectiveBinding: binding,
      // SG08: the destination objective's source requirements travel with
      // the bridge so the bridge never contradicts them.
      ...classSourceFields(canonical),
    };
  }
  // Unbound: resolve exactly as if no canonical objective were supplied …
  const detached = resolveCurriculumTarget({ ...input, canonicalTarget: null, canonicalPrerequisitePath: null });
  // An authorized modified-curriculum target is validated by ITS authority
  // at its own grade — the walked skill's own objective, never the class's.
  if (input.authorizedModifiedTarget) return { ...detached, objectiveBinding: binding };
  // … except that it can never read as a validated class target.
  const remediation: CurriculumTargetRemediation =
    binding.reason === TEACHER_OBJECTIVE_UNBOUND ? "map_objective_to_graph_skill" : "objective_skill_not_on_learner_path";
  // Only a target that WOULD have been validated is re-labelled with the
  // mapping remediation; a target already unresolved on its own (an
  // unauthorized overshoot, an unresolvable band) keeps its own reason, so
  // the conformance gate still refuses it.
  const demoted = detached.targetStatus === "validated";
  const status: CurriculumTargetStatus = demoted ? "unresolved" : detached.targetStatus;
  return {
    ...detached,
    targetStatus: status,
    creditsTargetGrade: false,
    remediation: demoted ? remediation : detached.remediation,
    objectiveBinding: binding,
  };
}
