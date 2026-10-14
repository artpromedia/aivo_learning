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
import { contentInstructionKey, type LessonInstructionContract } from "@aivo/aivo-intelligence-contracts";
import { conformLessonToInstruction } from "./instruction-conformity.js";
import { getTemplatesForTutor, HOMEWORK_TEMPLATE } from "./templates/index.js";
import type { LessonTemplate, SelectedLessonContext, TutorAdaptationProfile } from "./types.js";

export const SELECTOR_MODEL = { name: "lesson-selector", version: "1" } as const;

export interface SelectInput {
  instructionContract?: LessonInstructionContract;
  instructionKey?: string;
  targetSkillId?: string;
  tutorSlug: TutorKey;
  adaptation: TutorAdaptationProfile;
  mode: "lesson" | "homework";
  /** Template ids completed recently (newest first). */
  recentTemplateIds?: string[];
}

export interface SelectResult {
  context: SelectedLessonContext;
  template: LessonTemplate;
}

const BAND_ORDER = ["below_grade", "approaching_grade", "on_grade", "above_grade"] as const;

export function selectLesson(input: SelectInput): SelectResult | null {
  if (input.mode === "homework") {
    if (input.instructionContract && !conformLessonToInstruction(HOMEWORK_TEMPLATE, input.instructionContract)) return null;
    return {
      template: HOMEWORK_TEMPLATE,
      context: {
        tutorSlug: input.tutorSlug,
        subject: input.adaptation.subject,
        skillCode: HOMEWORK_TEMPLATE.skillCode,
        templateId: HOMEWORK_TEMPLATE.id,
        lessonVersion: HOMEWORK_TEMPLATE.version,
        difficultyBand: input.adaptation.difficultyBand,
        rationale: "homework mode: guided-support template",
        learnerRationale: "We'll work through your real homework, step by step.",
      },
    };
  }

  const templates = getTemplatesForTutor(input.tutorSlug).filter(t =>
    (!input.instructionContract || (t.instructionKey === contentInstructionKey(input.instructionContract) && !!conformLessonToInstruction(t, input.instructionContract))) &&
    (!input.instructionKey || t.instructionKey === input.instructionKey) &&
    (!input.targetSkillId || t.skillCode === input.targetSkillId));
  if (templates.length === 0) return null;

  const band = input.adaptation.difficultyBand;
  const recent = new Set(input.recentTemplateIds ?? []);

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
      rationale: `band=${band} (${masteryNote}); template=${template.id}${fresh ? "" : " (repeat: all templates recently done)"}`,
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
