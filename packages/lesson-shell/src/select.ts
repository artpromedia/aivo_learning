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
}

export interface SelectResult {
  context: SelectedLessonContext;
  template: LessonTemplate;
}

const BAND_ORDER = ["below_grade", "approaching_grade", "on_grade", "above_grade"] as const;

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
  const byDistance = [...templates].sort((a, b) => {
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
