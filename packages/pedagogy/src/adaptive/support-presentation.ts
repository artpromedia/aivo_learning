/**
 * CC5 (LM1, LM2, D1): the one place pedagogy, Lesson Shell and learning-svc
 * ask "how is this learner's material presented in this subject, and what is
 * it taught toward?".
 *
 * The rules themselves are `presentationFor` and `academicTargetFor` in
 * `@aivo/aivo-intelligence-contracts` (Phase 0, with a Python mirror pinned by
 * `learner-support-parity.json`). This module does not restate them: it reads
 * the stored support profile when there is one and turns the two results into
 * the few decisions the planners need. A copy of the rules here would drift
 * from the Python side.
 *
 * Old rows. A learner written before DB-03 has no `support_profile`, only the
 * legacy `functioning_level`. That label is read for those rows only, and it
 * decides nothing about choices, reading load, pacing or mastery (the same
 * removal CX1 made in brain-svc). What it still says:
 *   - LOW_VERBAL, NON_VERBAL and PRE_SYMBOLIC mean the learner may not be
 *     asked to speak;
 *   - PRE_SYMBOLIC alone means the observational placement assessment-svc
 *     records for that pathway (J4), so text-recall items are not gradable.
 * LOW_VERBAL and NON_VERBAL are communication modes, never a placement: those
 * learners keep every gradable check their placement supports.
 */
import {
  academicTargetFor,
  presentationFor,
  type AcademicTarget,
  type AdultPresentationChoices,
  type LearnerPresentation,
  type LearnerSupportProfile,
} from "@aivo/aivo-intelligence-contracts";

export { academicTargetFor, presentationFor };
export type { AcademicTarget, AdultPresentationChoices, LearnerPresentation, LearnerSupportProfile };

/** Legacy labels that mean the learner may not be required to speak. */
const LEGACY_SPEECH_OPTIONAL = new Set(["LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC"]);

/**
 * Primary communication modes that lean on pictures: the learner gets visuals
 * first (a presentation support, never a reduction).
 */

/** The presentation a learner gets when nothing reduces it. */
export const UNREDUCED_PRESENTATION: Readonly<LearnerPresentation> = Object.freeze({
  choiceLoad: 6,
  readingLoad: "grade",
  responseModes: ["touch", "typing", "speech", "aac"],
  speechRequired: true,
  pacing: "standard",
  stimulation: "standard",
  cviPresentation: false,
  captionsRequired: false,
  audioRequired: false,
  confirmBeforeSubmit: false,
} satisfies LearnerPresentation);

export interface SupportPresentationInput {
  /** `learners.support_profile`, already validated; null for rows written before DB-03. */
  supportProfile?: LearnerSupportProfile | null;
  /** Canonical subject key, the key `profile.academic` uses. */
  subject: string;
  /** Accommodations from an activated plan or a teacher's setting. */
  adult?: AdultPresentationChoices;
  /** Legacy `functioning_level`. Read only when there is no support profile. */
  legacyFunctioningLevel?: string | null;
}

export type SupportAcademicTargetKind = AcademicTarget["kind"] | "unknown";

export interface SupportPresentation {
  /** Where the answer came from. */
  source: "support_profile" | "legacy_level" | "default";
  presentation: LearnerPresentation;
  /** The subject's academic target kind; "unknown" when no profile records it. */
  academicTarget: SupportAcademicTargetKind;
  /**
   * Server-keyed text-recall checks can be served and graded. True unless the
   * subject's target is the early learning graph (an assessed early stage, or
   * the legacy observational placement). Communication and access never
   * remove them.
   */
  recallGradable: boolean;
  /**
   * Teach narration is kept short. Set by the reading load (an early stage or
   * an adult's simplified-language choice) or an early learning target, never
   * by a communication mode on its own.
   */
  shortText: boolean;
  /** Visuals lead each step. Presentation only. */
  visualsFirst: boolean;
  /** Instructions arrive in small steps. Presentation only: time and layout, never difficulty. */
  chunked: boolean;
}

/** Pure; never throws. */
export function supportPresentationFor(input: SupportPresentationInput): SupportPresentation {
  const profile = input.supportProfile ?? null;
  if (profile) {
    const presentation = presentationFor(profile, input.subject, input.adult);
    const academicTarget = academicTargetFor(profile, input.subject).kind;
    const shortText = presentation.readingLoad !== "grade" || academicTarget === "early_learning";
    return {
      source: "support_profile",
      presentation,
      academicTarget,
      recallGradable: academicTarget !== "early_learning",
      shortText,
      // Picture-first and smaller steps follow evidence of need (an assessed
      // early stage with no placement, CVI, a receptive need) or an adult's
      // choice of short text. A communication mode or access route infers
      // neither, and extended pacing is time, not smaller steps (brain-svc
      // support_profile_accommodations draws the same line).
      visualsFirst:
        presentation.readingLoad === "none" ||
        presentation.readingLoad === "symbols" ||
        presentation.cviPresentation ||
        profile.communication?.receptive === "needs_visual_support",
      chunked: shortText,
    };
  }
  const legacy = typeof input.legacyFunctioningLevel === "string" ? input.legacyFunctioningLevel.trim().toUpperCase() : "";
  if (!legacy || legacy === "STANDARD") {
    return {
      source: "default",
      presentation: { ...UNREDUCED_PRESENTATION, responseModes: [...UNREDUCED_PRESENTATION.responseModes] },
      academicTarget: "unknown",
      recallGradable: true,
      shortText: false,
      visualsFirst: false,
      chunked: false,
    };
  }
  const earlyLearning = legacy === "PRE_SYMBOLIC";
  return {
    source: "legacy_level",
    presentation: {
      ...UNREDUCED_PRESENTATION,
      responseModes: [...UNREDUCED_PRESENTATION.responseModes],
      speechRequired: !LEGACY_SPEECH_OPTIONAL.has(legacy),
    },
    academicTarget: earlyLearning ? "early_learning" : "unknown",
    recallGradable: !earlyLearning,
    shortText: earlyLearning,
    // SUPPORTED, LOW_VERBAL and NON_VERBAL name support or a communication
    // mode, not a presentation need, so they infer neither picture-first nor
    // smaller steps (brain-svc sets no flags for any legacy level since CX1).
    // PRE_SYMBOLIC is read as the early stage the profile path would assess.
    visualsFirst: earlyLearning,
    chunked: earlyLearning,
  };
}
