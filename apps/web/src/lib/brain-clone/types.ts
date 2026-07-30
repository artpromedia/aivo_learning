/**
 * Brain Clone — shared domain types.
 *
 * This module is intentionally self-contained (no external imports) so it can be type-checked and
 * unit-tested in isolation, and imported by both server and client surfaces. It encodes the parts
 * of the Brain Clone experience that MUST be truthful and auditable:
 *
 *   • the durable job state machine (CloneStatus),
 *   • evidence provenance + confidence + conflicts,
 *   • the explanatory stage storyboard (live vs. replay), and
 *   • the readiness policy.
 *
 * Design rule enforced throughout: there is NO model-computation percentage anywhere in these types.
 * Progress is only ever expressed as "completed explanatory stages out of total" — never a fabricated
 * processing percentage. See `storyboard.ts` and `docs/brain-clone-experience.md`.
 */

/** Durable, server-authoritative Brain Clone job states (see docs/brain-clone-state-machine.md). */
export const CLONE_STATUSES = [
  "awaiting_required_inputs",
  "ready_to_build",
  "queued",
  "collecting_evidence",
  "validating_evidence",
  "resolving_conflicts",
  "identifying_strengths",
  "estimating_starting_points",
  "selecting_supports",
  "configuring_tutors",
  "generating_profile",
  "review_required",
  "approved",
  "amended",
  "failed",
  "superseded",
] as const;
export type CloneStatus = (typeof CLONE_STATUSES)[number];

/** Statuses for which a profile revision exists and the parent may review it. */
export const REVIEWABLE_STATUSES: readonly CloneStatus[] = [
  "review_required",
  "approved",
  "amended",
  "superseded",
];

/** Statuses for which the build is still actively running on the backend (live mode is honest). */
export const IN_FLIGHT_STATUSES: readonly CloneStatus[] = [
  "queued",
  "collecting_evidence",
  "validating_evidence",
  "resolving_conflicts",
  "identifying_strengths",
  "estimating_starting_points",
  "selecting_supports",
  "configuring_tutors",
  "generating_profile",
];

/** Only an approved or parent-amended profile may configure lessons/tutors. */
export const TEACH_READY_STATUSES: readonly CloneStatus[] = ["approved", "amended"];

/**
 * Provenance source types (prompt §8). An AIVO inference (`system_inference`) must NEVER be displayed
 * as though it came from a human or a direct observation — `provenance.ts` enforces this.
 */
export const SOURCE_TYPES = [
  "parent_report",
  "caregiver_report",
  "teacher_report",
  "therapist_report",
  "learner_baseline",
  "lesson_observation",
  "iep_document",
  "support_plan",
  "accessibility_preference",
  "curriculum_context",
  "system_inference",
] as const;
export type SourceType = (typeof SOURCE_TYPES)[number];

/** Source types that represent a human or direct observation (i.e. NOT an AIVO inference). */
export const HUMAN_OR_OBSERVED_SOURCES: readonly SourceType[] = [
  "parent_report",
  "caregiver_report",
  "teacher_report",
  "therapist_report",
  "learner_baseline",
  "lesson_observation",
  "iep_document",
  "support_plan",
  "accessibility_preference",
];

/** Confidence in a single conclusion. "needs_more_evidence" is surfaced, never hidden. */
export type ConfidenceLevel = "high" | "medium" | "low" | "needs_more_evidence";

/** A single piece of evidence backing a conclusion, retaining its source (prompt §8). */
export interface EvidenceRef {
  source: SourceType;
  /** Human chip label, e.g. "Observed during baseline". Derived via provenance.chipFor(). */
  label: string;
  /** Optional short specific detail, e.g. "stronger comprehension with audio support". */
  detail?: string;
}

/** Provenance attached to every conclusion shown to the parent. */
export interface Provenance {
  sources: EvidenceRef[];
  confidence: ConfidenceLevel;
  /** True when this conclusion is an AIVO inference rather than a human/observed source. */
  isInference: boolean;
  /** True when AIVO needs more evidence before it is confident. */
  needsMoreEvidence: boolean;
}

/** How a conflict between sources was handled (prompt §9). */
export type ConflictResolution = "safer_option" | "needs_followup" | "lowered_confidence";

/** A recorded disagreement between sources. Conflicts are surfaced, never silently resolved. */
export interface Conflict {
  id: string;
  category: ProfileCategory;
  description: string;
  sources: EvidenceRef[];
  resolution: ConflictResolution;
  /** Plain-language, supportive parent copy explaining the chosen handling. */
  parentCopy: string;
}

/**
 * Profile transfer categories (prompt §5). Each category corresponds to a real region of the
 * learner brain that illuminates as its evidence transfers. No category may be shown without
 * supporting evidence merely for visual effect.
 */
export const PROFILE_CATEGORIES = [
  "strengths",
  "interests",
  "academic_starting_points",
  "communication",
  "accessibility",
  "sensory_support",
  "attention_pacing",
  "motivation",
  "accommodations",
  "curriculum_context",
  "tutor_strategies",
] as const;
export type ProfileCategory = (typeof PROFILE_CATEGORIES)[number];

/** A single conclusion AIVO reached, with full provenance and the concrete learning effect. */
export interface Decision {
  id: string;
  category: ProfileCategory;
  /** Short strengths-first title, e.g. "Reading support added". */
  title: string;
  /** One or two sentences of supportive explanation. */
  summary: string;
  provenance: Provenance;
  /** Concrete, parent-facing list of how this changes learning ("AIVO will…"). */
  whatChanges: string[];
  /** Conflicts that affected this decision, if any. */
  conflicts?: Conflict[];
}

/** The seven explanatory stages of the experience (prompt §6). */
export const STAGE_IDS = [
  "gathering_input",
  "checking_evidence",
  "finding_strengths",
  "adding_supports",
  "calibrating_tutors",
  "creating_brain",
  "review_approval",
] as const;
export type StageId = (typeof STAGE_IDS)[number];

/** Live (backend still processing) vs. explanatory replay (profile already built). */
export type WatchMode = "live" | "replay";

/** A readiness input/source row shown in the "Built from N sources" panel (prompt §3). */
export interface ReadinessSource {
  type: SourceType;
  label: string;
  required: boolean;
  status: "complete" | "awaiting_review" | "pending" | "excluded" | "not_submitted";
  /** Why evidence was excluded (unauthorized / expired / invalid). */
  excludedReason?: "unauthorized" | "expired" | "invalid";
}

/** The authoritative readiness decision for a learner (prompt §3). */
export interface ReadinessReport {
  learnerId: string;
  /** True when the required minimum (parent assessment + baseline + consent) is met. */
  eligible: boolean;
  /** Where the durable job currently stands (or the pre-build readiness status). */
  status: CloneStatus;
  requiredComplete: boolean;
  consentPresent: boolean;
  sources: ReadinessSource[];
  /** Plain-language reasons the build cannot start yet (empty when eligible). */
  blockers: string[];
  /** Optional contributors invited but not yet responded — never block the build. */
  optionalPending: ReadinessSource[];
  policyVersion: string;
}

/** One explanatory stage assembled from real profile data. */
export interface StoryboardStage {
  id: StageId;
  /** 1-based index for "Step N of M" narration. */
  index: number;
  title: string;
  caption: string;
  /** Screen-reader narration line for this stage. */
  narration: string;
  /** Decisions revealed during this stage (with provenance). */
  decisions: Decision[];
  /** Learner-brain regions that illuminate during this stage. */
  regionsIlluminated: ProfileCategory[];
  /**
   * True when this is the active LIVE stage and exact progress is unknown — the UI shows an
   * indeterminate state, never a fabricated percentage.
   */
  indeterminate: boolean;
  /** True once the backend has actually reached/passed this stage (live) or always (replay). */
  reached: boolean;
}

/** The learner's individual visual signature (prompt §5, §10). */
export interface VisualSignature {
  /** Primary hue (0–360) that tints the learner brain. */
  primaryHue: number;
  /** Up to three accent hues that make the brain visibly distinct from the source brain. */
  accentHues: number[];
  /** Pulse period in ms — the learner brain's individual pulse. */
  pulseMs: number;
}

/** Optional live-build context derived from the durable job (honest progress only). */
export interface LiveContext {
  status: CloneStatus;
  /** The stage the backend is currently working, if known. */
  activeStageId?: StageId;
  /** True when the backend reported a retryable failure. */
  failed: boolean;
  failureCode?: string;
  jobId?: string;
}

/** The fully-assembled, truthful storyboard handed to the visual layer. */
export interface Storyboard {
  mode: WatchMode;
  learnerFirstName: string;
  stages: StoryboardStage[];
  visualSignature: VisualSignature;
  /** The near-the-start disclosure: "This is an AIVO learning profile—not a medical model…". */
  disclosure: string;
  /** Count of explanatory stages reached — the ONLY progress measure. Not a percentage. */
  completedStageCount: number;
  totalStages: number;
  /**
   * Compile-time/runtime proof that no surface claims a model-computation percentage. Always false.
   * Tests assert this and that no numeric percent field exists on the storyboard.
   */
  readonly isModelComputationPercent: false;
  /** Present only when mode === "live"; reflects real backend state. */
  live?: LiveContext;
}
