/**
 * Adult oversight read model — FROZEN wire contract `adult-oversight/1`
 * (Profile Visibility & Recap pack, Oct 2026 — Prompt 1 §6; P18–P20).
 *
 * What a parent, teacher or care-team adult may see for one learner, per
 * subject, built ONLY from persisted facts: the bound objective and the
 * content actually served, the approved support requirements and what was
 * delivered, independent vs helped performance, uncertainty and freshness,
 * the prerequisite bridge / adaptation reason / next action, unresolved
 * content and access gaps (each with a real review path), and the optional
 * recap — explicitly NOT learning evidence.
 *
 * Every section travels in the existing SourceEnvelope shape
 * (@aivo/adaptive-states: `{ state: DataState, data, asOf, reason }`), with
 * `reason` drawn from the closed OVERSIGHT_OUTCOMES vocabulary so the seven
 * adult data states stay distinguishable:
 *
 *   no_data               nothing has happened yet (never rendered as 0)
 *   insufficient_evidence  something happened, too little to conclude
 *   unavailable_support    a required support could not be delivered
 *   partial                some of the facts could not be read
 *   stale                  the newest fact is older than the freshness window
 *   service_unavailable    this section's read failed — retry, it is not empty
 *   unauthorized           this audience may not see this section
 *
 * A wholly unauthorized request is the service's ordinary typed 403/404
 * refusal, never an empty 200.
 */

export const ADULT_OVERSIGHT_VERSION = "adult-oversight/1" as const;

/** Literal mirror of @aivo/adaptive-states `DataState` (this package stays dependency-free). */
export type OversightDataState =
  | "live"
  | "partial"
  | "stale"
  | "unavailable"
  | "unsupported"
  | "not-enough-evidence"
  | "not-run"
  | "degraded";

export const OVERSIGHT_OUTCOMES = [
  "ok",
  "no_data",
  "insufficient_evidence",
  "unavailable_support",
  "partial",
  "stale",
  "service_unavailable",
  "unauthorized",
] as const;
export type OversightOutcome = (typeof OVERSIGHT_OUTCOMES)[number];

/** The one mapping from outcome to the shared DataState (UI tones key off `state`). */
export const OVERSIGHT_OUTCOME_STATE: Readonly<Record<OversightOutcome, OversightDataState>> = {
  ok: "live",
  no_data: "not-run",
  insufficient_evidence: "not-enough-evidence",
  unavailable_support: "degraded",
  partial: "partial",
  stale: "stale",
  service_unavailable: "unavailable",
  unauthorized: "unavailable",
};

/** A SourceEnvelope with the oversight reason vocabulary. */
export interface OversightSection<T> {
  state: OversightDataState;
  data: T | null;
  asOf?: string;
  /** Absent when `ok`. */
  reason?: Exclude<OversightOutcome, "ok">;
  /** service_unavailable only: the section can be fetched again. */
  retry?: { retryable: true; afterSeconds: number };
}

/** Who is reading — decides trimming and which actions are permitted. */
export type OversightAudience = "family" | "teacher" | "care_team";

/** Freshness policy the server judged against (versioned; adults see the window). */
export interface OversightFreshnessPolicy {
  version: string;
  /** Newest fact older than this → `stale`. */
  staleAfterDays: number;
  /** Newest fact older than this (but within staleAfterDays) → freshness `aging`. */
  agingAfterDays: number;
  /** Fewer scored observations than this on the objective → `insufficient_evidence`. */
  minObservations: number;
}

/* ----------------------------- actions ---------------------------------- */

export const OVERSIGHT_ACTIONS = [
  "request_support_review",
  "request_profile_change",
  "view_profile",
  "review_profile_revision",
  "pin_objective",
  "assign_practice",
  "retry",
] as const;
export type OversightActionKind = (typeof OVERSIGHT_ACTIONS)[number];

/**
 * A real API the adult can call. `permitted` is decided for THIS caller;
 * an action the caller may not take is still listed (permitted: false) so
 * the UI can say who can. No oversight action amends a profile or a school
 * objective directly — changes go through the existing review owners.
 */
export interface OversightAction {
  action: OversightActionKind;
  method: "GET" | "POST";
  /** Concrete API path (learning-svc or assessment-svc), ids filled in. */
  route: string;
  /** Request body the route expects, when fixed (e.g. the gap id). */
  body?: Record<string, unknown>;
  owner: "family" | "teacher" | "school_review" | "support_team" | "content_review";
  permitted: boolean;
  /** The change waits for a reviewer before it governs anything. */
  requiresApproval: boolean;
  amendsProfile: false;
}

/* ----------------------------- sections --------------------------------- */

export interface OversightContentServed {
  lessonSessionId: string;
  sessionStatus: string | null;
  lessonTemplateId: string | null;
  lessonVersion: number | null;
  lessonTitle: string | null;
  /** authored | generated | authored_fallback | … (as stored). */
  contentSource: string | null;
  /** primary | bridge | … from the contract conformance verdict. */
  servedRole: string | null;
  /** The instruction-contract checks passed / were recorded unverified. */
  contractVerdict: "conformant" | "unverified" | "nonconformant" | "not_evaluated";
  servedAt: string | null;
}

export interface OversightObjective {
  objectiveText: string | null;
  standardCodes: string[];
  framework: string | null;
  boundSkillId: string | null;
  /** validated | bridge_only | unresolved (contract curriculum.targetStatus). */
  targetStatus: string | null;
  targetGrade: string | null;
  enrolledGrade: string | null;
  bridge: { active: boolean; skillIds: string[]; remediation: string | null };
  /** A teacher's pinned objective for this subject, when one exists. */
  teacherPin: { objectiveId: string; pinnedAt: string | null } | null;
  contentServed: OversightContentServed | null;
}

/** Plain-language provenance class of a required support (no documents, no diagnoses). */
export type OversightSupportAuthority = "school_plan" | "family" | "care_team" | "teacher" | "baseline" | "system" | "learner";

/**
 * What became of one support in the latest session:
 *   delivered_reported  the device reported presenting/using it (a client CLAIM, labelled so)
 *   delivered_verified  the server served it itself (render flag / media) — no claim needed
 *   equivalent          an approved equivalent stood in (e.g. an adult read aloud)
 *   unverified          planned; nothing confirms it was delivered
 *   unavailable         reported unavailable — an access fact, never a learner weakness
 *   not_applicable      not part of this task
 */
export type OversightSupportOutcome =
  | "delivered_verified"
  | "delivered_reported"
  | "equivalent"
  | "unverified"
  | "unavailable"
  | "not_applicable";

export interface OversightSupportItem {
  key: string;
  label: string;
  level: "required" | "recommended" | "learner_selected";
  /** null for the care-team-only classes when the audience may not see them. */
  authority: OversightSupportAuthority | null;
  outcome: OversightSupportOutcome;
  /** The device's latest report, when any (claim, not authority). */
  lastReport: { state: "presented" | "used" | "unavailable" | "restored"; cause: string | null; at: string } | null;
  equivalent: string | null;
}

export interface OversightSupports {
  profileStatus: "approved" | "none_on_file" | "authority_withdrawn" | "temporarily_unavailable";
  profileVersion: number | null;
  /** A proposed revision under review — it does NOT govern yet. */
  pendingRevision: { profileVersion: number; revisionId: string | null } | null;
  readiness: { status: string; reasonCodes: string[]; recoveryActions: string[] } | null;
  items: OversightSupportItem[];
  /** Approved required supports the catalog cannot map (a review gap, never dropped). */
  unmappedRequired: string[];
  /** Latest readiness decision at a safe boundary (prepare/resume/reconcile). */
  latestDecision: {
    boundary: "prepare" | "resume" | "reconcile";
    status: string;
    unavailableKeys: string[];
    lessonSessionId: string | null;
    at: string;
  } | null;
  /** Access barriers recorded in the window (facts, never scored). */
  accessBarriers: Array<{ kind: string; at: string; lessonSessionId: string | null }>;
}

export interface OversightSkillLine {
  skillId: string;
  standardCode: string | null;
  isBridge: boolean;
  independentItems: number;
  /** Hint / scaffold / guided / adult-helped items. */
  helpedItems: number;
  lastAt: string | null;
}

export interface OversightEvidence {
  /** Demonstrated without help on the objective. */
  independent: OversightSkillLine[];
  /** Attempted with help (hints, scaffolds, worked examples, an adult). */
  helped: OversightSkillLine[];
  counts: { independent: number; guided: number; supported: number; accessBarrier: number; unscored: number };
  confidence: "none" | "early" | "moderate" | "high";
  evidenceClass: string;
  lastEvidenceAt: string | null;
  ageDays: number | null;
  freshness: "fresh" | "aging" | "stale" | "none";
  /** Why the picture is uncertain, as stable codes. */
  uncertainty: string[];
}

export interface OversightAdaptation {
  /** Why Aivo adapted (audience-specific stored summary, newest first). */
  reasons: Array<{ decision: string; summary: string; at: string | null; lessonSessionId: string | null }>;
  nextAction: {
    kind: "start_learning" | "continue_objective" | "bridge_prerequisite" | "retention_check" | "transfer_check" | "entry_check" | "resolve_support" | "await_review";
    /** Stable i18n key; the UI owns the words. */
    labelKey: string;
    dueAt: string | null;
    owner: "learner" | "family" | "teacher" | "review";
  };
  nextChecks: Array<{ kind: string; skillId: string | null; dueAt: string | null; scheduled: false }>;
}

export const OVERSIGHT_GAP_KINDS = [
  "support_unavailable",
  "access_barrier",
  "unmapped_required_support",
  "support_conflict",
  "content_gap",
  "contract_unverified",
  "profile_pending_review",
  "profile_unavailable",
] as const;
export type OversightGapKind = (typeof OVERSIGHT_GAP_KINDS)[number];

export interface OversightGap {
  /** Stable id (`<kind>:<detail>`), the body of a review request. */
  id: string;
  kind: OversightGapKind;
  since: string | null;
  /** Machine facts only (support keys, reason codes, session id). */
  detail: Record<string, unknown>;
  reviewPath: OversightAction;
}

export interface OversightRecapItem {
  kind: "quick_preview" | "expanded_preview" | "recap" | "reteach";
  format: "quick" | "expanded" | "targeted";
  /** offered | not_applicable (honest: too little reviewed material) | unavailable. */
  status: "offered" | "not_applicable" | "unavailable";
  reasonCode: string | null;
  playback: { state: string; progressMs: number | null; completedAt: string | null; skippedAt: string | null };
  /** Narration/caption language actually produced. */
  language: string | null;
  lessonSessionId: string;
  at: string | null;
}

export interface OversightRecap {
  /** Invariant: watching, skipping or finishing a recap is engagement, never evidence. */
  countsAsLearningEvidence: false;
  items: OversightRecapItem[];
}

export interface SubjectOversight {
  version: typeof ADULT_OVERSIGHT_VERSION;
  learnerId: string;
  tutorSlug: string;
  subject: string;
  /** Canonical subject policy rows this tutor serves (subject-access-policy/1). */
  subjectKeys: string[];
  audience: OversightAudience;
  /** Roll-up of the sections (worst meaningful outcome). */
  state: OversightDataState;
  reason?: Exclude<OversightOutcome, "ok">;
  objective: OversightSection<OversightObjective>;
  supports: OversightSection<OversightSupports>;
  evidence: OversightSection<OversightEvidence>;
  adaptation: OversightSection<OversightAdaptation>;
  gaps: OversightSection<OversightGap[]>;
  recap: OversightSection<OversightRecap>;
  actions: OversightAction[];
  freshnessPolicy: OversightFreshnessPolicy;
  generatedAt: string;
}

export interface OversightSubjectCard {
  tutorSlug: string;
  subject: string;
  state: OversightDataState;
  reason?: Exclude<OversightOutcome, "ok">;
  objectiveText: string | null;
  lastActivityAt: string | null;
  openGaps: number;
  supportsStatus: string | null;
  nextActionKind: OversightAdaptation["nextAction"]["kind"] | null;
}

export interface OversightCorrection {
  incidentId: string;
  /** pending: a correction is in progress for evidence that touched this learner; applied: closed. */
  status: "pending" | "applied";
  adultExplanation: string | null;
  at: string | null;
}

export interface LearnerOversight {
  version: typeof ADULT_OVERSIGHT_VERSION;
  learnerId: string;
  audience: OversightAudience;
  subjects: OversightSection<OversightSubjectCard[]>;
  corrections: OversightSection<OversightCorrection[]>;
  freshnessPolicy: OversightFreshnessPolicy;
  generatedAt: string;
}

export interface OversightReviewRequestResponse {
  version: typeof ADULT_OVERSIGHT_VERSION;
  gapId: string;
  /** opened/merged: the human support owner accepted it; unavailable: nothing was claimed. */
  status: "opened" | "merged" | "unavailable";
  caseId: string | null;
  reason: string | null;
}

export interface ClassOversightExceptions {
  version: typeof ADULT_OVERSIGHT_VERSION;
  classroomId: string;
  /** Learners in roster order (display name) — never ranked by need or disability. */
  ordering: "display_name";
  learners: Array<{
    learnerId: string;
    displayName: string;
    exceptions: Array<{ kind: OversightGapKind | "evidence_stale"; tutorSlug: string; since: string | null }>;
  }>;
  /** Learners whose facts could not be read (never shown as "no exceptions"). */
  unavailable: Array<{ learnerId: string; reason: "service_unavailable" }>;
  generatedAt: string;
}
