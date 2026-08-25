/**
 * Family learning-profile view-model — PURE honest-label mapping over the
 * family-view wire (lib/api/family-learning-profile). Shared web/native
 * through the `@/` alias, exactly like lib/onboarding/projection-model.ts.
 *
 * HONEST-LABEL INVARIANTS (hard product rules, unit-tested):
 *   1. A band-calibrated placement renders its BAND LABEL and nothing finer —
 *      a band like "3-5" is NEVER printed as an exact grade, and
 *      exactGradeEquivalent is ignored entirely unless calibration==="point".
 *   2. No sourceMode on the wire ⇒ NO source chip at all (assessmentMethod
 *      alone never fabricates one).
 *   3. "reviewed_bank" is neutral "Reviewed item bank" copy; nothing is ever
 *      labeled AI-personalized unless sourceMode explicitly says
 *      llm_personalized.
 *   4. The measured placement is display-only for guardians — this module
 *      exposes no mutation shape, and the acknowledge wire carries no levels.
 */
import type { FamilyAcademicPlacement } from "@/lib/api/family-learning-profile";

// ---------------------------------------------------------------------------
// Placement level display (invariant 1)
// ---------------------------------------------------------------------------

export type PlacementLevelDisplay =
  /** Band calibration: show the band label, explicitly marked as a range. */
  | { kind: "band"; label: string }
  /** Point calibration with a real exact equivalent. */
  | { kind: "point"; label: string }
  /** Nothing displayable — the tile says "not yet measured", never a guess. */
  | { kind: "unknown" };

export function placementLevelDisplay(
  p: Pick<FamilyAcademicPlacement, "calibration" | "bandLabel" | "exactGradeEquivalent" | "currentIndependentLevel">,
): PlacementLevelDisplay {
  if (p.calibration === "point") {
    const label = p.exactGradeEquivalent ?? p.currentIndependentLevel;
    return label ? { kind: "point", label } : { kind: "unknown" };
  }
  // Band calibration: the band label is the ONLY legal display. A missing
  // band label may NOT fall back to exactGradeEquivalent (which the server
  // nulls for bands anyway) or to a level that would read as an exact grade.
  return p.bandLabel ? { kind: "band", label: p.bandLabel } : { kind: "unknown" };
}

// ---------------------------------------------------------------------------
// Assessment-method / source chip (invariants 2 + 3)
// ---------------------------------------------------------------------------

export type SourceChip =
  /** Neutral copy for the reviewed, human-curated item bank. */
  | { kind: "reviewed_bank" }
  /** Explicit llm_personalized* modes only. */
  | { kind: "ai_personalized" }
  /** Unknown mode: neutral humanized text, no AI claim. */
  | { kind: "other"; label: string };

export function sourceChipFor(sourceMode: string | null | undefined): SourceChip | null {
  if (!sourceMode) return null; // absent ⇒ no chip at all
  if (sourceMode === "reviewed_bank" || sourceMode === "reviewed_bank_fallback") {
    return { kind: "reviewed_bank" };
  }
  if (sourceMode === "llm_personalized" || sourceMode.startsWith("llm_personalized_")) {
    return { kind: "ai_personalized" };
  }
  return { kind: "other", label: sourceMode.replaceAll("_", " ") };
}

// ---------------------------------------------------------------------------
// Review-status leaves (guardian ack + professional review stay separate)
// ---------------------------------------------------------------------------

/** i18n leaf under parent.learningProfile.guardianStatus.* */
export function guardianStatusKey(
  status: "pending" | "acknowledged" | "changes_requested" | string,
): "pending" | "acknowledged" | "changesRequested" {
  if (status === "acknowledged") return "acknowledged";
  if (status === "changes_requested") return "changesRequested";
  return "pending";
}

/** i18n leaf under parent.learningProfile.professionalStatus.* */
export function professionalStatusKey(
  status: string | null | undefined,
): "notRequired" | "pending" | "approved" | "rejected" | "superseded" {
  switch (status) {
    case "pending":
      return "pending";
    case "approved":
      return "approved";
    case "rejected":
      return "rejected";
    case "superseded":
      return "superseded";
    default:
      return "notRequired";
  }
}

/** Subject key → i18n leaf under parent.learningProfile.subjects.* when
 *  known; null keeps the humanized machine key (never a wrong translation).
 *  snake_case never interpolates into catalog keys. */
const SUBJECT_LEAF: Record<string, string> = {
  math: "math",
  ela: "ela",
  reading: "reading",
  writing: "writing",
  science: "science",
  social_studies: "socialStudies",
};
export function subjectLeaf(subjectKey: string): string | null {
  return SUBJECT_LEAF[subjectKey] ?? null;
}
