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
import { skillCodeMatchesSkill, type ContractSkillRef } from "@aivo/pedagogy";
import {
  GRADE_BAND_GROUPS,
  gradeBandGroupBounds,
  gradeBandGroupIndex,
  gradeBandIndex,
  normalizeGradeBand,
  type GradeBand,
} from "@aivo/scoring";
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
   * Grade facts for the grade guard (coverage-reality gap 2): the enrolled
   * (target) band and the placement delivery band. When absent, both fall
   * back to `adaptation.targetGradeLevel ?? adaptation.gradeLevel`; with no
   * resolvable grade at all the guard cannot run and selection behaves as
   * before (callers refuse unresolvable grades upstream).
   */
  grade?: { enrolled: GradeBand | null; delivery?: GradeBand | null } | null;
}

export interface SelectResult {
  context: SelectedLessonContext;
  template: LessonTemplate;
}

const BAND_ORDER = ["below_grade", "approaching_grade", "on_grade", "above_grade"] as const;

/**
 * The inclusive K→12 ladder-index window of grade-appropriate content for
 * this learner (the GRADE GUARD, coverage-reality gap 2):
 *   - base: the enrolled grade's band group (K-2 / 3-5 / 6-8 / 9-12);
 *   - a below-grade DELIVERY placement widens the window DOWN to the
 *     delivery band's group (a grade-7 learner reading at 3 may get 3-5
 *     content, served as labelled practice — never a lowered goal);
 *   - an above-grade learner keeps the upward widening the band heuristic
 *     already gave them, bounded to the NEXT band group up.
 * Returns null when no grade is resolvable (guard cannot run).
 */
export function gradeGuardWindow(args: {
  enrolled: GradeBand | null;
  delivery?: GradeBand | null;
  difficultyBand: (typeof BAND_ORDER)[number];
}): { lo: number; hi: number } | null {
  if (!args.enrolled) return null;
  const base = gradeBandGroupBounds(args.enrolled);
  let lo = base.lo;
  let hi = base.hi;
  const delivery = args.delivery ?? null;
  if (delivery && gradeBandIndex(delivery) < gradeBandIndex(args.enrolled)) {
    lo = Math.min(lo, gradeBandGroupBounds(delivery).lo);
  }
  if (args.difficultyBand === "above_grade") {
    const nextGroup = GRADE_BAND_GROUPS[Math.min(gradeBandGroupIndex(args.enrolled) + 1, GRADE_BAND_GROUPS.length - 1)]!;
    hi = Math.max(hi, gradeBandIndex(nextGroup[nextGroup.length - 1]!));
  }
  return { lo, hi };
}

/** True iff the template's authored grade span touches the guard window.
 *  A template object without a span (runtime-constructed before the field
 *  existed) makes no grade claim and stays selectable — the compiled
 *  catalogue always carries one (type-required, pinned in tests). */
function templateInWindow(template: LessonTemplate, window: { lo: number; hi: number }): boolean {
  if (!template.gradeSpan) return true;
  return gradeBandIndex(template.gradeSpan.min) <= window.hi && gradeBandIndex(template.gradeSpan.max) >= window.lo;
}

export function selectLesson(input: SelectInput): SelectResult | null {
  if (input.mode === "homework") {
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

  const templates = getTemplatesForTutor(input.tutorSlug);
  if (templates.length === 0) return null;

  const band = input.adaptation.difficultyBand;
  const recent = new Set(input.recentTemplateIds ?? []);

  // Objective-first selection (WS3): a template that teaches the bound
  // target skill wins; else one that teaches a bridge skill; only then the
  // legacy band heuristic — and the result SAYS which of the three it was.
  const objective = input.objective ?? null;
  if (objective) {
    const matchTarget = objective.targetStatus === "validated" && objective.targetSkill
      ? templates.filter((t) => skillCodeMatchesSkill(t.skillCode, objective.targetSkill!))
      : [];
    const matchBridge = templates.filter((t) => objective.bridgeSkills.some((b) => skillCodeMatchesSkill(t.skillCode, b)));
    const pick = (pool: LessonTemplate[]): LessonTemplate | null =>
      pool.length === 0 ? null : (pool.find((t) => !recent.has(t.id)) ?? pool[0]!);
    const target = pick(matchTarget);
    const bridge = target ? null : pick(matchBridge);
    const chosen = target ?? bridge;
    if (chosen) {
      const binding: ObjectiveBinding = target ? "target" : "bridge";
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
          rationale: `objective=${binding} (${binding === "target" ? objective.targetSkill!.id : chosen.skillCode}); band=${band}; template=${chosen.id}`,
          learnerRationale:
            binding === "target"
              ? "This is the next step in what your class is learning."
              : "We'll warm up with something this builds on first.",
        },
      };
    }
  }

  // GRADE GUARD (coverage-reality gap 2): the band heuristic below only ever
  // sees templates whose authored grade span touches the learner's band-group
  // window. Objective matching above is untouched — a template that teaches
  // the bound target wins regardless of band. With a resolvable grade and
  // nothing in group, selection honestly returns null (the caller serves a
  // typed "no lesson for your grade yet" state), never an off-grade lesson.
  const enrolled =
    input.grade?.enrolled ??
    normalizeGradeBand(input.adaptation.targetGradeLevel ?? input.adaptation.gradeLevel);
  const guardWindow = gradeGuardWindow({ enrolled, delivery: input.grade?.delivery ?? null, difficultyBand: band });
  const inGroup = guardWindow ? templates.filter((t) => templateInWindow(t, guardWindow)) : templates;
  if (inGroup.length === 0) return null;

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
  const byDistance = [...inGroup].sort((a, b) => {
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
      rationale: `${objective ? "objective=unbound (no authored template teaches the bound target or a bridge); " : ""}band=${band} (${masteryNote}); gradeGuard=${guardWindow ? `${enrolled} window [${guardWindow.lo}..${guardWindow.hi}] (${inGroup.length}/${templates.length} in group)` : "off (no resolvable grade)"}; template=${template.id}${fresh ? "" : " (repeat: all templates recently done)"}`,
      learnerRationale: learnerRationaleFor(band, Boolean(fresh)),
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
