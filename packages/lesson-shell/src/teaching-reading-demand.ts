/**
 * A teaching studio must not lift a lesson above the learner's reading
 * demand.
 *
 * A lesson is served under an instruction contract whose `reading_demand`
 * check compares the served lesson's measured reading grade with the grade
 * this learner can read at. The measurement covers the whole composed
 * lesson, and composition attaches a teaching studio to the teach step. The
 * studio's captions and prompts are written once per kind, not per reader,
 * and some read well above the lesson they join: Chrono's timeline model
 * took "Life long ago and today" from grade 3.3 to 5.8. Under enforcement
 * that is a refused lesson for a third grader, who was served the same
 * lesson without a studio before the studio existed (coverage matrix,
 * enforce chrono×3, chrono×4 and cadence×2).
 *
 * The rule: when the studio is the difference between a lesson inside the
 * tolerance and one outside it, the studio is withheld and the outcome says
 * why. The lesson is the reviewed content; the studio is an addition, and an
 * addition this learner cannot read does not help them.
 *
 * It applies only to a studio that composition attached by itself (a
 * `segment` from a generator). An authored step model is part of the
 * reviewed lesson and is measured with it. A lesson that is over the line
 * with or without the studio is left alone: withholding would not bring it
 * inside, and that case is the reading-demand check's to report.
 *
 * Before the studio is withheld, its words are tried in plainer form
 * (`resolveStudioReadingDemand`). Withholding costs the learner the
 * interactive model, which is the part of the lesson that does not depend on
 * reading. When the studio has a lower-reading-load copy variant
 * (teaching-reading-variants.ts), the variant is laid over the generated
 * studio, checked, and the WHOLE composed lesson is measured again. The
 * studio stays only when all of this holds:
 *   - nothing but copy differs: the diagram, its text equivalent, the
 *     evidence, the choices and other controls, and every id are identical;
 *   - each replacement keeps its original's numbers, dates, quoted evidence,
 *     required terms, time-order words and polarity;
 *   - the result is still a valid, owned teaching segment and shows no
 *     scored answer the generator's words did not;
 *   - the lesson measures inside the same tolerance, both by the contract's
 *     own measurement and by a fuller one that also counts the studio copy
 *     the contract's prose walk does not read (the path line, the claim and
 *     the feedback after a choice).
 * Otherwise the studio is withheld exactly as before, and the decision says
 * why the plainer copy was not used.
 *
 * Two things this never does. It does not move the line: the tolerance and
 * the measurement are the contract check's own. And it does not count a way
 * of hearing the words as a way of reading them: a read-aloud or audio
 * control on the step changes nothing here, because the reading demand is
 * about text this learner is asked to decode alone.
 */
import type { Lesson, Step } from "./types.js";
import type { TeachingAttachmentOutcome } from "./teaching/domains/types.js";
import { scoredAnswerValues } from "./scored-answers.js";
import { teachingShowsAnswer } from "./teaching-isolation.js";
import { teachingSegmentSchema } from "./teaching-segment.js";
import {
  applyStudioCopyVariant, checkStudioCopy, studioCopyVariantFor, studioCopyVariantRef, studioFeedbackCopy,
  type StudioCopyRejectionReason, type StudioCopyVariant,
} from "./teaching-reading-variants.js";

export interface ReadingDemandStudioDecision {
  /** Whether the studio was withheld. */
  withheld: boolean;
  lesson: Lesson;
  outcome: TeachingAttachmentOutcome;
  /** Measured grade with the studio, and without it when that was measured. */
  measuredWithStudio: number | null;
  measuredWithoutStudio: number | null;
}

export function withholdStudioAboveReadingDemand(input: {
  lesson: Lesson;
  attachment: TeachingAttachmentOutcome;
  /** The learner's reading demand as a grade number; null when unknown. */
  demandGrade: number | null;
  /** Grades above the demand that still pass (the contract check's own tolerance). */
  toleranceGrades: number;
  /** Measures a lesson's reading grade (the same measurement the contract check reads). */
  measure: (lesson: Lesson) => number;
}): ReadingDemandStudioDecision {
  const { lesson, attachment, demandGrade, toleranceGrades, measure } = input;
  const unchanged: ReadingDemandStudioDecision = { withheld: false, lesson, outcome: attachment, measuredWithStudio: null, measuredWithoutStudio: null };
  if (attachment.status !== "attached" || attachment.path !== "segment" || attachment.modelSource === "authored") return unchanged;
  if (demandGrade === null || !Number.isFinite(demandGrade)) return unchanged;
  const stepId = attachment.stepId;
  if (!stepId || !lesson.steps.some((step) => step.id === stepId && step.teaching)) return unchanged;

  const limit = demandGrade + toleranceGrades;
  const measuredWithStudio = measure(lesson);
  if (!Number.isFinite(measuredWithStudio) || measuredWithStudio <= limit) return { ...unchanged, measuredWithStudio };

  const without: Lesson = {
    ...lesson,
    steps: lesson.steps.map((step) => (step.id === stepId ? (({ teaching: _studio, ...rest }) => rest)(step) : step)),
  };
  const measuredWithoutStudio = measure(without);
  if (!Number.isFinite(measuredWithoutStudio) || measuredWithoutStudio > limit) {
    return { ...unchanged, measuredWithStudio, measuredWithoutStudio };
  }
  return {
    withheld: true,
    lesson: without,
    outcome: {
      ...attachment,
      status: "not_attached",
      reason: "reading_demand_exceeded",
      path: null,
      stepId: null,
      domain: null,
      kind: null,
      modelSkillId: null,
      modelSource: null,
    },
    measuredWithStudio,
    measuredWithoutStudio,
  };
}

/** What happened to the studio's plainer copy on this serve. */
export interface StudioAlternateCopyRecord {
  /**
   *   - `not_tried`: the studio was not about to be withheld;
   *   - `applied`: the copy variant is on the served studio;
   *   - `none_available`: this studio has no copy variant;
   *   - `rejected`: it has one, and it was not used (see `reason`).
   */
  status: "not_tried" | "applied" | "none_available" | "rejected";
  variantId: string | null;
  version: number | null;
  digest: string | null;
  /** Why the variant was not used; null when it was applied or not tried. */
  reason: StudioCopyRejectionReason | null;
  /** Which guard refused it (a check name, never learner or lesson text). */
  check: string | null;
  /** The lesson with the variant, by the contract's own measurement. */
  measuredWithVariant: number | null;
  /** The same, also counting the studio copy the contract's prose walk does not read. */
  measuredWithVariantFullCopy: number | null;
}

export interface ReadingDemandStudioResolution extends ReadingDemandStudioDecision {
  /**
   *   - `not_applicable`: no generated studio, no reading demand, or no measurement;
   *   - `within_tolerance`: the lesson with its studio already fits;
   *   - `above_with_or_without`: the lesson is over the line either way and is left alone;
   *   - `alternate_copy`: the studio stays, with its lower-reading-load copy;
   *   - `withheld`: the studio is removed and the outcome says `reading_demand_exceeded`.
   */
  resolution: "not_applicable" | "within_tolerance" | "above_with_or_without" | "alternate_copy" | "withheld";
  alternateCopy: StudioAlternateCopyRecord;
}

const NOT_TRIED: StudioAlternateCopyRecord = {
  status: "not_tried", variantId: null, version: null, digest: null, reason: null, check: null, measuredWithVariant: null, measuredWithVariantFullCopy: null,
};

/**
 * Keep a studio that would be withheld for its reading load, when a checked
 * lower-reading-load copy of it brings the whole lesson inside the
 * tolerance. Falls back to `withholdStudioAboveReadingDemand`'s outcome in
 * every other case, so a caller can replace that call with this one.
 */
export function resolveStudioReadingDemand(input: {
  lesson: Lesson;
  attachment: TeachingAttachmentOutcome;
  /** The learner's reading demand as a grade number; null when unknown. */
  demandGrade: number | null;
  /** Grades above the demand that still pass (the contract check's own tolerance). */
  toleranceGrades: number;
  /** Measures a lesson's reading grade (the same measurement the contract check reads). */
  measure: (lesson: Lesson) => number;
  /** The same measurement over the lesson's prose plus further copy the prose walk does not read. */
  measureWithCopy: (lesson: Lesson, extraCopy: readonly string[]) => number;
  /** Terms the objective requires, beyond the variant's own list. */
  requiredTerms?: readonly string[];
  /** The copy variant for an attached studio. Defaults to the registered ones. */
  variantFor?: (attachment: TeachingAttachmentOutcome) => StudioCopyVariant | null;
}): ReadingDemandStudioResolution {
  const { lesson, attachment, demandGrade, toleranceGrades, measure } = input;
  const base = withholdStudioAboveReadingDemand({ lesson, attachment, demandGrade, toleranceGrades, measure });
  if (!base.withheld) {
    const resolution = base.measuredWithStudio === null || !Number.isFinite(base.measuredWithStudio)
      ? "not_applicable"
      : base.measuredWithoutStudio === null
        ? "within_tolerance"
        : Number.isFinite(base.measuredWithoutStudio) ? "above_with_or_without" : "not_applicable";
    return { ...base, resolution, alternateCopy: NOT_TRIED };
  }

  // From here the studio is the difference between a lesson inside the
  // tolerance and one outside it, and `base` is the lesson without it.
  const limit = (demandGrade as number) + toleranceGrades;
  const withheld = (alternateCopy: StudioAlternateCopyRecord): ReadingDemandStudioResolution => ({ ...base, resolution: "withheld", alternateCopy });
  const variant = (input.variantFor ?? studioCopyVariantFor)(attachment);
  if (!variant) return withheld({ ...NOT_TRIED, status: "none_available", reason: "no_variant" });
  const ref = studioCopyVariantRef(variant);
  const rejected = (reason: StudioCopyRejectionReason, check: string, measured: { contract?: number; full?: number } = {}): ReadingDemandStudioResolution =>
    withheld({ status: "rejected", ...ref, reason, check, measuredWithVariant: measured.contract ?? null, measuredWithVariantFullCopy: measured.full ?? null });

  const stepId = attachment.stepId as string;
  const original = lesson.steps.find((step) => step.id === stepId)!.teaching;
  const applied = applyStudioCopyVariant(original, variant);
  if (!applied.ok) return rejected(applied.reason, "source_wording");
  const requiredTerms = [...new Set([...variant.requiredTerms, ...(input.requiredTerms ?? [])])];
  const check = checkStudioCopy(original, applied.segment, requiredTerms);
  if (!check.ok) return rejected(check.reason, check.check);
  const parsed = teachingSegmentSchema.safeParse(applied.segment);
  if (!parsed.success) return rejected("invalid_segment", "segment_schema");
  // The parsed segment is what is served; it must still be the checked copy.
  const recheck = checkStudioCopy(original, parsed.data, requiredTerms);
  if (!recheck.ok) return rejected(recheck.reason, recheck.check);

  const withVariant: Lesson = {
    ...lesson,
    steps: lesson.steps.map((step) => (step.id === stepId ? { ...step, teaching: parsed.data as Step["teaching"] } : step)),
  };
  for (const answer of new Set(scoredAnswerValues(lesson))) {
    if (teachingShowsAnswer(withVariant, [answer]) && !teachingShowsAnswer(lesson, [answer])) return rejected("answer_shown", "scored_answer");
  }

  const contract = measure(withVariant);
  if (!Number.isFinite(contract)) return rejected("unmeasurable", "contract_measure");
  const full = input.measureWithCopy(withVariant, studioFeedbackCopy(parsed.data));
  if (!Number.isFinite(full)) return rejected("unmeasurable", "full_copy_measure", { contract });
  if (contract > limit) return rejected("still_above_demand", "contract_measure", { contract, full });
  if (full > limit) return rejected("still_above_demand", "full_copy_measure", { contract, full });

  return {
    withheld: false,
    lesson: withVariant,
    outcome: { ...attachment, copyVariant: ref },
    measuredWithStudio: base.measuredWithStudio,
    measuredWithoutStudio: base.measuredWithoutStudio,
    resolution: "alternate_copy",
    alternateCopy: { status: "applied", ...ref, reason: null, check: null, measuredWithVariant: contract, measuredWithVariantFullCopy: full },
  };
}
