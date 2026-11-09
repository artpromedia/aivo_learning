/**
 * The ONE journey status grammar (design_handoff_family_journey — hub "System
 * decisions §2", handoff/01-TOKEN-MAP.md "Status grammar",
 * handoff/02-COMPONENT-INVENTORY.md #2 StatusChip).
 *
 * Ten states, one meaning each, on every station and both platforms:
 *
 *   ✓ complete · ● progress · ◔ waiting · ◈ decision · required · optional
 *   🔒 blocked · ✕ failure · — waived · ◷ expired
 *
 * Two hard rules encoded here rather than left to each screen:
 *
 *   1. RED IS ONLY FOR TRUE FAILURES. Waiting, blocked, expired and
 *      unavailable are calm slate/amber. `failure` is reserved for delivery
 *      failure, an unsafe document, and an apply/sync failure — never for a
 *      person who simply has not answered yet.
 *   2. STATUS IS NEVER COLOUR ALONE. Every state carries a glyph AND a word;
 *      the glyph is decorative (aria-hidden) and the word is the accessible
 *      name. `STATUS_GLYPH` exists so no surface invents its own icon.
 *
 * PURE functions over the CANONICAL server enums (assessment-svc
 * `baseline-readiness-2.0` entries and the `adaptive-onboarding-1.0`
 * projection). Nothing here may invent completion: every mapping reads a
 * server field. Shared verbatim with apps/mobile through the `@/` alias.
 */

export const JOURNEY_STATUSES = [
  "complete",
  "progress",
  "waiting",
  "decision",
  "required",
  "optional",
  "blocked",
  "failure",
  "waived",
  "expired",
] as const;
export type JourneyStatus = (typeof JOURNEY_STATUSES)[number];

/** Decorative glyph per state. `required`/`optional` are word-only chips. */
export const STATUS_GLYPH: Record<JourneyStatus, string> = {
  complete: "✓",
  progress: "●",
  waiting: "◔",
  decision: "◈",
  required: "",
  optional: "",
  blocked: "🔒",
  failure: "✕",
  waived: "—",
  expired: "◷",
};

/** Tailwind trio per state, bound to the --journey-status-* properties. */
export const STATUS_CHIP_CLASS: Record<JourneyStatus, string> = {
  complete: "bg-journey-status-complete-bg text-journey-status-complete-fg border-journey-status-complete-border",
  progress: "bg-journey-status-progress-bg text-journey-status-progress-fg border-journey-status-progress-border",
  waiting: "bg-journey-status-waiting-bg text-journey-status-waiting-fg border-journey-status-waiting-border",
  decision: "bg-journey-status-decision-bg text-journey-status-decision-fg border-journey-status-decision-border",
  required: "bg-journey-status-required-bg text-journey-status-required-fg border-journey-status-required-border",
  optional: "bg-journey-status-optional-bg text-journey-status-optional-fg border-journey-status-optional-border border-dashed",
  blocked: "bg-journey-status-blocked-bg text-journey-status-blocked-fg border-journey-status-blocked-border",
  failure: "bg-journey-status-failure-bg text-journey-status-failure-fg border-journey-status-failure-border",
  waived: "bg-journey-status-waived-bg text-journey-status-waived-fg border-journey-status-waived-border border-dashed",
  expired: "bg-journey-status-expired-bg text-journey-status-expired-fg border-journey-status-expired-border",
};

/**
 * The two states that must be announced assertively rather than politely:
 * a real failure and a decision the family owns. Everything else is a polite
 * `role="status"` update (Station 1/2/3 accessibility specs).
 */
export function liveRegionFor(status: JourneyStatus): "alert" | "status" {
  return status === "failure" ? "alert" : "status";
}

// ---------------------------------------------------------------------------
// Server enums → grammar
// ---------------------------------------------------------------------------

/**
 * The subset of a readiness entry this module reads. Declared structurally so
 * BOTH twins satisfy it: `BaselineReadinessEntry` (lib/api) and
 * `OnboardingReadinessEntry` (lib/api/onboarding-projection).
 */
export interface ReadinessEntryLike {
  assessmentStatus: string;
  syncStatus: "canonical_complete" | "canonical_pending" | "none";
  completionStatus: "completed" | "pending" | "waived" | "invalid";
  source?: string;
  waiverAllowed?: boolean;
  relationshipStatus?: string | null;
}

/** Requirement sources the FAMILY cannot clear on its own (org policy rows). */
const ORG_SOURCES = new Set(["district", "school", "programme"]);

/**
 * Grammar state for one requirement row.
 *
 * Precedence is deliberate and matches the truth ladder in
 * docs/04-truth-conditions.md: canonical completion beats everything, a waiver
 * beats a pending answer, a real failure beats a wait, and an org-policy row
 * the family cannot act on reads as `blocked` (with the policy owner named)
 * rather than as an actionable wait.
 */
export function statusForReadinessEntry(entry: ReadinessEntryLike): JourneyStatus {
  if (entry.completionStatus === "completed") return "complete";
  if (entry.completionStatus === "waived") return "waived";

  // A relationship that was switched off is a decision, not a wait: the family
  // must either restore access, replace the person, or drop the requirement.
  if (entry.relationshipStatus === "suspended" || entry.relationshipStatus === "revoked") return "decision";

  switch (entry.assessmentStatus) {
    case "submitted_sync_failed":
      return "failure";
    case "expired":
      return "expired";
    case "declined":
    case "revoked":
    case "suspended":
      return "decision";
    case "in_progress":
      return "progress";
    case "submitted_sync_pending":
      return "waiting";
    default:
      break;
  }

  // `invalid` completion means a canonical row exists but does not satisfy the
  // requirement (wrong respondent role, partial instrument). That is always a
  // decision for the family — never a silent ✓ and never a bare wait.
  if (entry.completionStatus === "invalid") return "decision";

  if (entry.source && ORG_SOURCES.has(entry.source)) return "blocked";
  return "waiting";
}

/**
 * Row icon for a checklist row (inventory #8 ChecklistRow, 36px icon tile).
 *
 * The design draws a SIXTH tile glyph — ○ "not started" — that is not a chip
 * state: it distinguishes "nobody has begun this yet" from "we are waiting on
 * a named person who has begun". Keeping it out of `JourneyStatus` is what
 * stops the chip grammar drifting to eleven states; it lives here, on the
 * row tile only.
 */
export type ChecklistRowIcon = JourneyStatus | "not_started";

export const ROW_ICON_GLYPH: Record<ChecklistRowIcon, string> = {
  ...STATUS_GLYPH,
  required: "◔",
  optional: "○",
  not_started: "○",
};

/**
 * Row tile icon. `awaitingSelf` marks a task the signed-in adult owns: their
 * own untouched task reads ○ "not started" (an invitation to act) while an
 * untouched task belonging to somebody else reads ◔ "waiting on them".
 */
export function rowIconFor(entry: ReadinessEntryLike, opts?: { awaitingSelf?: boolean }): ChecklistRowIcon {
  const status = statusForReadinessEntry(entry);
  if (status !== "waiting") return status;
  if (entry.assessmentStatus === "submitted_sync_pending") return "waiting";
  const untouched = entry.assessmentStatus === "not_invited" || entry.assessmentStatus === "accepted";
  if (untouched && opts?.awaitingSelf) return "not_started";
  return "waiting";
}

// ---------------------------------------------------------------------------
// Onboarding stage → grammar
// ---------------------------------------------------------------------------

/** Structural twin of `OnboardingStage` (lib/api/onboarding-projection). */
export interface OnboardingStageLike {
  id: string;
  status: "complete" | "active" | "blocked" | "pending" | "optional";
  blockers: string[];
}

/**
 * Stepper/stage chip state. The projection's five stage statuses map onto the
 * grammar without loss; `active` is `progress` and `pending` is `waiting`
 * because a future stage is not "optional" — the family simply has not
 * reached it.
 */
export function statusForStage(stage: OnboardingStageLike): JourneyStatus {
  switch (stage.status) {
    case "complete":
      return "complete";
    case "active":
      return "progress";
    case "blocked":
      return "blocked";
    case "optional":
      return "optional";
    default:
      return "waiting";
  }
}

// ---------------------------------------------------------------------------
// Effort (never a countdown)
// ---------------------------------------------------------------------------

/**
 * Effort is a task SIZE, never minutes and never a countdown (hub §2, Station
 * 1 pin 2). The threshold is question count, which the instrument contract
 * already carries; `null` means we do not know the size yet and the chip is
 * simply not rendered rather than guessed.
 */
export type TaskSize = "short" | "longer";

export function taskSizeFor(questionCount: number | null | undefined): TaskSize | null {
  if (questionCount == null || !Number.isFinite(questionCount) || questionCount <= 0) return null;
  return questionCount <= 12 ? "short" : "longer";
}

// ---------------------------------------------------------------------------
// Confidence (words, never bare numbers)
// ---------------------------------------------------------------------------

/**
 * Confidence renders as WORDS on every adult surface (inventory #5,
 * 03-API-MAPPING "Provenance & confidence"). A 0..1 confidence from the
 * profile/claim contracts becomes one of three labels; `check_wording` is the
 * extraction-specific fourth used by claim cards, and is passed explicitly by
 * the caller rather than derived from a number.
 */
export type ConfidenceWord = "high" | "early_signal" | "needs_more_evidence" | "check_wording";

export function confidenceWordFor(confidence: number | null | undefined): ConfidenceWord | null {
  if (confidence == null || !Number.isFinite(confidence)) return null;
  if (confidence >= 0.75) return "high";
  if (confidence >= 0.5) return "early_signal";
  return "needs_more_evidence";
}
