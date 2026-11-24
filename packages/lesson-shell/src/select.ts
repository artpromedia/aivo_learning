/**
 * Lesson selection (selector v1, deterministic).
 *
 * Chooses the next lesson template for (learner × tutor) from:
 *   1. the tutor requested,
 *   2. the adaptation profile's difficulty band (mastery/baseline-derived),
 *   3. recently completed templates (no immediate repeats while alternatives exist),
 *   4. homework mode (homework templates only).
 *
 * Returns the SelectedLessonContext with both an internal rationale (logs,
 * adult surfaces) and a learner-safe rationale (shell copy).
 */
import type { TutorKey } from "@aivo/billing-entitlements";
import { graphSkillIdsMatchSkill, skillCodeMatchesSkill, type ContractSkillRef } from "@aivo/pedagogy";
import {
  GRADE_BAND_GROUPS,
  gradeBandGroupBounds,
  gradeBandGroupIndex,
  gradeBandGroupOf,
  normalizeGradeBand,
  parseGradeSpan,
} from "@aivo/scoring";
import { compileHomeworkProgramTemplate, type HomeworkProgramInput } from "./homework-program.js";
import { getStudioPracticeTemplates } from "./studio-practice.js";
import { getScoredLessonByTemplateId, getScoredLessons, servableScoredLessonTemplates } from "./scored-lessons/registry.js";
import { scoredLessonServingGate, type ScoredLessonWithheldReason } from "./scored-lessons/serving-gate.js";
import { getTemplatesForTutor, HOMEWORK_TEMPLATE } from "./templates/index.js";
import type {
  LessonTemplate,
  ObjectiveBinding,
  SelectedLessonContext,
  TutorAdaptationProfile,
} from "./types.js";

export const SELECTOR_MODEL = { name: "lesson-selector", version: "2" } as const;

/**
 * The objective slice of the LessonInstructionContract (Devin mission WS3):
 * the bound target skill, the bridge skills, and whether the target is
 * validated. Selection matches templates to THIS before any band heuristic
 * — tutor plus a broad difficulty band is not objective alignment (R02).
 */
export interface SelectionObjective {
  targetSkill: ContractSkillRef | null;
  bridgeSkills: ContractSkillRef[];
  targetStatus: "validated" | "bridge_only" | "unresolved";
}

export interface SelectInput {
  tutorSlug: TutorKey;
  adaptation: TutorAdaptationProfile;
  mode: "lesson" | "homework";
  /** Template ids completed recently (newest first). */
  recentTemplateIds?: string[];
  /** The instruction contract's objective; absent = legacy band selection. */
  objective?: SelectionObjective | null;
  /**
   * B23/C2 grade guard: the learner's grade targets. When the target grade
   * resolves, the band heuristic below may only pick a template whose
   * `gradeBand` span intersects the learner's band group — a below-grade
   * delivery level widens the group downward (a grade-7 learner reading at 3
   * may get 3-5 content, labelled practice), and an above-grade adaptation
   * band widens it one group upward. Nothing in group → null, so the caller
   * serves an honest "no lesson for your grade yet" state. Absent / an
   * unresolvable target grade = legacy ungated selection (grade-unresolvable
   * learners are refused upstream). Objective-first matching is NEVER gated:
   * a template that teaches the bound target or bridge wins regardless of
   * its grade span.
   */
  gradeContext?: { targetGrade: string | null; deliveryLevel: string | null } | null;
  /**
   * teaching-program/v1 rollout gate (`AIVO_FEATURE_TEACHING_PROGRAMS`,
   * per tenant). When not true, compiled teaching-program templates are not
   * eligible at all and selection is exactly the authored rotation.
   */
  teachingPrograms?: boolean;
  /**
   * studio-practice/v1 rollout gate (`AIVO_FEATURE_STUDIO_PRACTICE_LESSONS`,
   * per tenant). When true, and only when the objective names a skill that
   * NO authored template teaches as a target or a bridge, the compiled
   * practice lesson for that exact skill is selected instead of an unbound
   * band pick. The flag defaults to on; when the caller passes false or
   * nothing, selection is exactly the authored rotation.
   */
  studioPractice?: boolean;
  /**
   * scored-lesson/v1 rollout gate (`AIVO_FEATURE_SCORED_LESSONS`, per
   * tenant, default off). When true, a scored lesson whose target IS the
   * validated objective is selected first; when the objective is only
   * reachable through a bridge that no authored lesson teaches, the scored
   * lesson for that bridge skill is selected ahead of studio practice. When
   * the caller passes false or nothing, scored lessons are not eligible and
   * selection is exactly the authored rotation and studio practice.
   */
  scoredLessons?: boolean;
  /**
   * The client declared it renders an evidence form
   * (`clientCapabilities.evidence_form`, constructed-response/v1). False or
   * absent: a scored lesson version assessed with evidence forms is never
   * selected; the earlier version of that lesson is.
   */
  evidenceForms?: boolean;
  /**
   * scored-lesson/v1 (C8, C24): the courses the learner is enrolled in (the
   * resolved course and active classroom enrollments). A course-scoped
   * scored lesson is offered only to a learner enrolled in one of its
   * courses (`scoredLessonServingGate`); absent, no enrollment is
   * established and such a lesson is never offered. Lessons with no course
   * condition are unaffected.
   */
  enrolledCourses?: readonly string[] | null;
  /**
   * Homework Teaching Studio (`homework-program/v1`): confirmed source-bound
   * homework task metadata. When present in `homework` mode, compiles a
   * domain-specific studio program for `tutorSlug` instead of falling back to
   * the static generic fractions homework script.
   */
  homeworkTask?: Omit<HomeworkProgramInput, "tutorSlug" | "difficultyBand"> | null;
}

export interface SelectResult {
  context: SelectedLessonContext;
  template: LessonTemplate;
  /**
   * scored-lesson/v1: scored lessons written for the objective that the
   * serving gate withheld from this learner or client, and why. Absent when
   * none was. Identifiers and reason codes only.
   */
  scoredLessonWithheld?: { templateId: string; skillId: string; reason: ScoredLessonWithheldReason }[];
}

const BAND_ORDER = ["below_grade", "approaching_grade", "on_grade", "above_grade"] as const;

/**
 * True when the template teaches the given contract skill — by its display
 * `skillCode` (legacy heuristics) OR by its declared `graphSkillIds` (BX01).
 * This is the ONE binding predicate selection and conformance share: a
 * template annotated with the planner's target graph skill binds as target.
 */
export function templateBindsSkill(template: LessonTemplate, skill: ContractSkillRef): boolean {
  return (
    skillCodeMatchesSkill(template.skillCode, skill) ||
    graphSkillIdsMatchSkill(template.graphSkillIds, skill)
  );
}

/**
 * teaching-program/v1: among templates that bind the target, a compiled
 * teaching program whose canonical target IS this skill comes first (stable
 * otherwise). A template merely annotated with the skill id — e.g. the
 * "Comparing fractions" deep script, annotated 3.NF.A.1 because 3.NF.A.3 has
 * no graph node — still binds, but it no longer stands in for teaching the
 * target itself to a learner who has not had it (it stays reachable via the
 * no-immediate-repeat rule on the next session).
 */
/**
 * The id a template is bound to a contract skill by: the template's own
 * declared graph id for that skill when it has one (the spelling its topic
 * maps and evidence fold use), else the contract skill's id.
 */
export function boundSkillIdFor(template: LessonTemplate, skill: ContractSkillRef): string {
  return (template.graphSkillIds ?? []).find((id) => graphSkillIdsMatchSkill([id], skill)) ?? skill.id;
}

function preferTeachingPrograms(pool: LessonTemplate[], skill: ContractSkillRef): LessonTemplate[] {
  const exact = (t: LessonTemplate) => Boolean(t.teaching) && (t.graphSkillIds ?? []).includes(skill.id);
  return [...pool.filter(exact), ...pool.filter((t) => !exact(t))];
}

/**
 * Among templates that bind a skill, one that DECLARES the skill's graph id
 * comes before one that binds only through its display `skillCode` (stable
 * otherwise). A display code can equal a framework's competency label, which
 * many skills share: Harmony's "Inside weather" (display code
 * "Self-awareness") matches every skill whose CASEL reference is
 * "Self-Awareness", so it was the first pick for the Grade 1 body-clues skill
 * although it does not teach body clues. A lesson written for the skill
 * declares it and is served first; the display-code match keeps its place
 * behind it.
 */
function preferDeclaredSkill(pool: LessonTemplate[], skills: readonly ContractSkillRef[]): LessonTemplate[] {
  const declared = (t: LessonTemplate) => skills.some((skill) => graphSkillIdsMatchSkill(t.graphSkillIds, skill));
  return [...pool.filter(declared), ...pool.filter((t) => !declared(t))];
}

export function selectLesson(input: SelectInput): SelectResult | null {
  const result = selectLessonUnrecorded(input);
  if (!result) return result;
  const withheld = withheldScoredLessons(input);
  return withheld.length > 0 ? { ...result, scoredLessonWithheld: withheld } : result;
}

/**
 * The objective's scored lessons whose newest version the serving gate
 * withholds (C8, C24): per lesson key, the highest registered version, when
 * the gate refuses it. An earlier version of the same lesson may still have
 * been selected (a client without evidence forms is served version 1).
 * Empty when scored lessons are off or none applies.
 */
function withheldScoredLessons(input: SelectInput): NonNullable<SelectResult["scoredLessonWithheld"]> {
  if (input.mode === "homework" || input.scoredLessons !== true || !input.objective) return [];
  const objective = input.objective;
  const skills = [...(objective.targetStatus === "validated" && objective.targetSkill ? [objective.targetSkill] : []), ...objective.bridgeSkills];
  const recentKeys = new Set((input.recentTemplateIds ?? []).flatMap((id) => getScoredLessonByTemplateId(id)?.key ?? []));
  const newest = new Map<string, ReturnType<typeof getScoredLessons>[number]>();
  for (const def of getScoredLessons()) {
    if (def.tutorSlug !== input.tutorSlug || recentKeys.has(def.key)) continue;
    if (def.version > (newest.get(def.key)?.version ?? 0)) newest.set(def.key, def);
  }
  const eligibility = { evidenceForms: input.evidenceForms === true, enrolledCourses: input.enrolledCourses ?? null };
  const out: NonNullable<SelectResult["scoredLessonWithheld"]> = [];
  for (const def of newest.values()) {
    const skill = skills.find((s) => graphSkillIdsMatchSkill(def.template.graphSkillIds, s));
    const reason = skill ? scoredLessonServingGate(def, eligibility) : null;
    if (skill && reason) out.push({ templateId: def.template.id, skillId: skill.id, reason });
  }
  return out;
}

function selectLessonUnrecorded(input: SelectInput): SelectResult | null {
  if (input.mode === "homework") {
    if (input.homeworkTask && input.homeworkTask.taskText.trim().length > 0) {
      const compiled = compileHomeworkProgramTemplate({
        ...input.homeworkTask,
        tutorSlug: input.tutorSlug,
        difficultyBand: input.adaptation.difficultyBand,
      });
      const hasBridge = Boolean(input.homeworkTask.prerequisiteBridge?.length);
      return {
        template: compiled,
        context: {
          tutorSlug: input.tutorSlug,
          subject: input.adaptation.subject,
          skillCode: compiled.skillCode,
          templateId: compiled.id,
          lessonVersion: compiled.version,
          difficultyBand: input.adaptation.difficultyBand,
          objectiveBinding: hasBridge ? "bridge" : "no_contract",
          rationale: `homework studio (${input.tutorSlug}/${compiled.skillCode})${hasBridge ? " + prerequisite warm-up" : ""}`,
          learnerRationale: hasBridge
            ? "We'll do a quick warm-up, model a similar example, and then tackle your homework question together."
            : "We'll model a separate example first, then help you solve your homework question step by step.",
        },
      };
    }
    return {
      template: HOMEWORK_TEMPLATE,
      context: {
        tutorSlug: input.tutorSlug,
        subject: input.adaptation.subject,
        skillCode: HOMEWORK_TEMPLATE.skillCode,
        templateId: HOMEWORK_TEMPLATE.id,
        lessonVersion: HOMEWORK_TEMPLATE.version,
        difficultyBand: input.adaptation.difficultyBand,
        objectiveBinding: "no_contract",
        rationale: "homework mode: guided-support template",
        learnerRationale: "We'll work through your real homework, step by step.",
      },
    };
  }

  const templates = getTemplatesForTutor(input.tutorSlug).filter((t) => input.teachingPrograms === true || !t.teaching);
  if (templates.length === 0) return null;

  const band = input.adaptation.difficultyBand;
  const recent = new Set(input.recentTemplateIds ?? []);

  // Objective-first selection (WS3): a template that teaches the bound
  // target skill wins; else one that teaches a bridge skill; only then the
  // legacy band heuristic — and the result SAYS which of the three it was.
  const objective = input.objective ?? null;
  // scored-lesson/v1: the lesson written for exactly this target comes
  // before any template that merely binds it. Offered once in a row, like a
  // studio practice lesson: a learner who has just done it gets the
  // authored rotation, so one lesson is never the only thing a skill serves.
  // Once in a row is per lesson, across its versions.
  const recentScoredKeys = new Set([...recent].flatMap((id) => getScoredLessonByTemplateId(id)?.key ?? []));
  const scored =
    input.scoredLessons === true
      ? servableScoredLessonTemplates(input.tutorSlug, { evidenceForms: input.evidenceForms === true, enrolledCourses: input.enrolledCourses ?? null }).filter((t) => !recent.has(t.id) && !recentScoredKeys.has(t.scoredLesson!.key))
      : [];
  const scoredPick = (skill: ContractSkillRef, binding: ObjectiveBinding): SelectResult | null => {
    const chosen = scored.find((t) => graphSkillIdsMatchSkill(t.graphSkillIds, skill));
    if (!chosen) return null;
    return {
      template: chosen,
      context: {
        tutorSlug: input.tutorSlug,
        subject: input.adaptation.subject,
        skillCode: chosen.skillCode,
        templateId: chosen.id,
        lessonVersion: chosen.version,
        difficultyBand: band,
        objectiveBinding: binding,
        boundSkillId: boundSkillIdFor(chosen, skill),
        rationale: `objective=${binding} (${skill.id}); scored lesson ${chosen.scoredLesson?.key}@${chosen.scoredLesson?.version}; template=${chosen.id}`,
        learnerRationale:
          binding === "target"
            ? "This is the next step in what your class is learning."
            : "We'll warm up with something this builds on first.",
      },
    };
  };
  if (objective && objective.targetStatus === "validated" && objective.targetSkill) {
    const pick = scoredPick(objective.targetSkill, "target");
    if (pick) return pick;
  }
  if (objective) {
    const matchTarget = objective.targetStatus === "validated" && objective.targetSkill
      ? preferTeachingPrograms(preferDeclaredSkill(templates.filter((t) => templateBindsSkill(t, objective.targetSkill!)), [objective.targetSkill]), objective.targetSkill)
      : [];
    const matchBridge = preferDeclaredSkill(templates.filter((t) => objective.bridgeSkills.some((b) => templateBindsSkill(t, b))), objective.bridgeSkills);
    const pick = (pool: LessonTemplate[]): LessonTemplate | null =>
      pool.length === 0 ? null : (pool.find((t) => !recent.has(t.id)) ?? pool[0]!);
    const target = pick(matchTarget);
    const bridge = target ? null : pick(matchBridge);
    const chosen = target ?? bridge;
    if (chosen) {
      const binding: ObjectiveBinding = target ? "target" : "bridge";
      const boundSkill = target
        ? objective.targetSkill!
        : objective.bridgeSkills.find((b) => templateBindsSkill(chosen, b))!;
      return {
        template: chosen,
        context: {
          tutorSlug: input.tutorSlug,
          subject: input.adaptation.subject,
          skillCode: chosen.skillCode,
          templateId: chosen.id,
          lessonVersion: chosen.version,
          difficultyBand: band,
          objectiveBinding: binding,
          boundSkillId: boundSkillIdFor(chosen, boundSkill),
          rationale: `objective=${binding} (${binding === "target" ? objective.targetSkill!.id : chosen.skillCode}); band=${band}; template=${chosen.id}`,
          learnerRationale:
            binding === "target"
              ? "This is the next step in what your class is learning."
              : "We'll warm up with something this builds on first.",
        },
      };
    }
  }

  // scored-lesson/v1: no authored lesson teaches the target or a bridge. A
  // scored lesson written for one of the bridge skills comes before an
  // unscored practice lesson for it.
  if (objective) {
    for (const skill of objective.bridgeSkills) {
      const pick = scoredPick(skill, "bridge");
      if (pick) return pick;
    }
  }

  // studio-practice/v1: the objective names a skill no authored lesson
  // teaches (neither target nor bridge matched above). If a compiled studio
  // practice lesson exists for that exact skill, serve it, bound to the
  // skill, rather than an unbound band pick. Practice only, offered once: a
  // learner who has just done it falls through to the authored rotation, so
  // an unscored lesson can never become the only thing a skill serves.
  //
  // Here it stands in for a band pick, so it needs an authored lesson in
  // the learner's grade range to stand in for. A grade with no authored
  // lesson is a different decision with its own rule, shared with the tutor
  // list: see `selectStudioPracticeForEmptyGrade`.
  if (objective && input.studioPractice === true && applyGradeGuard(templates, input.gradeContext ?? null, band).length > 0) {
    const practice = getStudioPracticeTemplates(input.tutorSlug).filter((t) => !recent.has(t.id));
    const wanted: { skill: ContractSkillRef; binding: ObjectiveBinding }[] = [
      ...(objective.targetStatus === "validated" && objective.targetSkill ? [{ skill: objective.targetSkill, binding: "target" as const }] : []),
      ...objective.bridgeSkills.map((skill) => ({ skill, binding: "bridge" as const })),
    ];
    for (const { skill, binding } of wanted) {
      const chosen = practice.find((t) => graphSkillIdsMatchSkill(t.graphSkillIds, skill));
      if (!chosen) continue;
      return {
        template: chosen,
        context: {
          tutorSlug: input.tutorSlug,
          subject: input.adaptation.subject,
          skillCode: chosen.skillCode,
          templateId: chosen.id,
          lessonVersion: chosen.version,
          difficultyBand: band,
          objectiveBinding: binding,
          boundSkillId: boundSkillIdFor(chosen, skill),
          rationale: `objective=${binding} (${skill.id}); no authored template teaches it; studio practice (unscored, practice_only); template=${chosen.id}`,
          learnerRationale: "We'll practise this one together. Nothing in it is scored.",
        },
      };
    }
  }

  // B23/C2 grade guard: band distance is a difficulty heuristic, not grade
  // alignment — before it runs, drop every template written outside the
  // learner's allowed grade range. A kindergartner and a senior opening the
  // same tutor must not get the same grade-3 lesson.
  const guarded = applyGradeGuard(templates, input.gradeContext ?? null, band);
  if (guarded.length === 0) return null;

  // Prefer: exact band match not recently done → nearest band not recently
  // done → exact band even if recent → first template (stable order).
  const bandIndex = BAND_ORDER.indexOf(band);
  // Ties break on REGISTRATION order, not template id. `getTemplatesForTutor`
  // lists each tutor's curated deep script first and supplementary packs
  // after, so that array already encodes curation priority. Sorting by id
  // discarded it alphabetically: adding `nova.all-tutors.v1` silently
  // promoted a K-level lesson ahead of `nova.comparing-fractions.v1` and
  // changed what every on-grade Nova learner was served — a content decision
  // nobody made, taken by string comparison.
  const registrationOrder = new Map(templates.map((t, i) => [t.id, i]));
  const byDistance = [...guarded].sort((a, b) => {
    const da = Math.abs(BAND_ORDER.indexOf(a.difficultyBand) - bandIndex);
    const dbb = Math.abs(BAND_ORDER.indexOf(b.difficultyBand) - bandIndex);
    if (da !== dbb) return da - dbb;
    return (registrationOrder.get(a.id) ?? 0) - (registrationOrder.get(b.id) ?? 0);
  });
  const fresh = byDistance.find((t) => !recent.has(t.id));
  const template = fresh ?? byDistance[0];

  const mastery = input.adaptation.masteryBySkill;
  const masteryNote = Object.keys(mastery).length
    ? `mastery ${Object.entries(mastery).map(([k, v]) => `${k}:${v}`).join(",")}`
    : "no mastery evidence";

  return {
    template,
    context: {
      tutorSlug: input.tutorSlug,
      subject: input.adaptation.subject,
      skillCode: template.skillCode,
      templateId: template.id,
      lessonVersion: template.version,
      difficultyBand: band,
      // Band selection never proves objective alignment: with a contract in
      // hand and no matching template this is honestly "unbound"; without a
      // contract the legacy path made no objective claim at all.
      objectiveBinding: objective ? "unbound" : "no_contract",
      rationale: `${objective ? "objective=unbound (no authored template teaches the bound target or a bridge); " : ""}band=${band} (${masteryNote}); template=${template.id}${fresh ? "" : " (repeat: all templates recently done)"}`,
      learnerRationale: learnerRationaleFor(band, Boolean(fresh)),
    },
  };
}

/**
 * The inclusive grade-index range (K = 0 … 12 = 12) a learner may be
 * band-served from (B23/C2), or null when the target grade cannot be
 * resolved (no guard; refused upstream as grade_unresolvable).
 *
 *   - floor: the band GROUP of min(delivery level, target grade) — a
 *     below-grade reader legitimately works one or more groups down,
 *     labelled practice;
 *   - ceiling: the band group of the target grade, widened ONE group up for
 *     an above_grade adaptation band (the current stretch behaviour, now
 *     bounded: a grade-4 learner may stretch to 6-8 content, never to HS).
 */
export function allowedGradeRange(
  gradeContext: { targetGrade: string | null; deliveryLevel: string | null } | null,
  band: (typeof BAND_ORDER)[number],
): { lo: number; hi: number } | null {
  const target = normalizeGradeBand(gradeContext?.targetGrade);
  if (!target) return null;
  const delivery = normalizeGradeBand(gradeContext?.deliveryLevel) ?? target;
  const targetGroupIdx = gradeBandGroupIndex(gradeBandGroupOf(target));
  const deliveryGroupIdx = gradeBandGroupIndex(gradeBandGroupOf(delivery));
  const loGroupIdx = Math.min(deliveryGroupIdx, targetGroupIdx);
  const hiGroupIdx =
    band === "above_grade"
      ? Math.min(targetGroupIdx + 1, GRADE_BAND_GROUPS.length - 1)
      : targetGroupIdx;
  return {
    lo: gradeBandGroupBounds(GRADE_BAND_GROUPS[loGroupIdx]!).lo,
    hi: gradeBandGroupBounds(GRADE_BAND_GROUPS[hiGroupIdx]!).hi,
  };
}

/**
 * Templates the band heuristic may consider: those whose declared gradeBand
 * span intersects the learner's allowed grade range. A template with no
 * parseable gradeBand is never band-eligible under the guard (the registry
 * completeness test keeps the authored catalogue annotated). With no
 * resolvable grade context the guard is a no-op (legacy behaviour).
 */
function applyGradeGuard(
  templates: LessonTemplate[],
  gradeContext: { targetGrade: string | null; deliveryLevel: string | null } | null,
  band: (typeof BAND_ORDER)[number],
): LessonTemplate[] {
  const allowed = allowedGradeRange(gradeContext, band);
  if (!allowed) return templates;
  return templates.filter((t) => {
    const span = parseGradeSpan(t.gradeBand);
    if (!span) return false;
    return span.lo <= allowed.hi && span.hi >= allowed.lo;
  });
}

/**
 * studio-practice/v1: the practice lessons a tutor has for a learner's grade
 * range. The range is the learner's own band group, widened downward by a
 * lower delivery level and never upward: the same `on_grade` range the tutor
 * list uses for authored lessons, so the list and the serve read one rule.
 */
export function studioPracticeTemplatesForGrade(
  tutorSlug: TutorKey,
  gradeContext: { targetGrade: string | null; deliveryLevel: string | null } | null,
): LessonTemplate[] {
  if (!allowedGradeRange(gradeContext, "on_grade")) return [];
  return applyGradeGuard(getStudioPracticeTemplates(tutorSlug), gradeContext, "on_grade");
}

/**
 * studio-practice/v1, the empty grade: the tutor has NO authored lesson in
 * the learner's grade range, so `selectLesson` returned null and, with no
 * lesson generation, the learner would be told the tutor has nothing for
 * them. If the tutor has practice lessons in that range, one is served
 * instead. It is practice only and says so.
 *
 * Which one: the practice lesson for the objective's target, then for a
 * bridge skill, then the rotation in manifest order. A lesson the learner
 * has not done recently comes first; when every one is recent the least
 * recent is served again, the same way the authored rotation repeats a
 * lesson rather than serve nothing.
 *
 * The tutor list (`decideLessonReadiness`) shows a grade as practice only
 * exactly when `studioPracticeTemplatesForGrade` is non-empty, which is
 * exactly when this returns a lesson. Callers decide the gate
 * (`AIVO_FEATURE_STUDIO_PRACTICE_LESSONS`, authored-only serving).
 */
export function selectStudioPracticeForEmptyGrade(input: {
  tutorSlug: TutorKey;
  adaptation: TutorAdaptationProfile;
  recentTemplateIds?: string[];
  objective?: SelectionObjective | null;
  gradeContext: { targetGrade: string | null; deliveryLevel: string | null } | null;
}): { template: LessonTemplate; context: SelectedLessonContext } | null {
  const inGrade = studioPracticeTemplatesForGrade(input.tutorSlug, input.gradeContext);
  if (inGrade.length === 0) return null;
  const recentOrder = input.recentTemplateIds ?? [];
  // Never done recently first (manifest order), then least recently done.
  const staleness = (t: LessonTemplate) => {
    const at = recentOrder.indexOf(t.id);
    return at === -1 ? Number.POSITIVE_INFINITY : at;
  };
  const freshest = (pool: LessonTemplate[]): LessonTemplate | null =>
    pool.reduce<LessonTemplate | null>((best, t) => (best === null || staleness(t) > staleness(best) ? t : best), null);

  const objective = input.objective ?? null;
  const wanted: { skill: ContractSkillRef; binding: ObjectiveBinding }[] = objective
    ? [
        ...(objective.targetStatus === "validated" && objective.targetSkill ? [{ skill: objective.targetSkill, binding: "target" as const }] : []),
        ...objective.bridgeSkills.map((skill) => ({ skill, binding: "bridge" as const })),
      ]
    : [];
  const base = {
    tutorSlug: input.tutorSlug,
    subject: input.adaptation.subject,
    difficultyBand: input.adaptation.difficultyBand,
    learnerRationale: "We'll practise this one together. Nothing in it is scored.",
  };
  for (const { skill, binding } of wanted) {
    const chosen = freshest(inGrade.filter((t) => graphSkillIdsMatchSkill(t.graphSkillIds, skill)));
    if (!chosen) continue;
    return {
      template: chosen,
      context: {
        ...base,
        skillCode: chosen.skillCode,
        templateId: chosen.id,
        lessonVersion: chosen.version,
        objectiveBinding: binding,
        boundSkillId: boundSkillIdFor(chosen, skill),
        rationale: `objective=${binding} (${skill.id}); no authored lesson in the learner's grade range; studio practice (unscored, practice_only); template=${chosen.id}`,
      },
    };
  }
  const chosen = freshest(inGrade)!;
  return {
    template: chosen,
    context: {
      ...base,
      skillCode: chosen.skillCode,
      templateId: chosen.id,
      lessonVersion: chosen.version,
      objectiveBinding: objective ? "unbound" : "no_contract",
      rationale: `no authored lesson in the learner's grade range; studio practice rotation (unscored, practice_only); template=${chosen.id}`,
    },
  };
}

function learnerRationaleFor(band: (typeof BAND_ORDER)[number], fresh: boolean): string {
  if (!fresh) return "Practice makes strong brains — let's make this one even smoother.";
  switch (band) {
    case "above_grade":
      return "You were ready for a challenge, so I picked a stretch for you.";
    case "below_grade":
      return "We'll start from what you already know and build up.";
    default:
      return "I picked this because you're ready for the next step.";
  }
}
