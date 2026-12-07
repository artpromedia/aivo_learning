/**
 * Complete Learning Experience (E1–E5) — versioned wire contracts.
 *
 * Shared by the authoritative services (learning-svc owns E1–E4, family-svc
 * owns E5) and both clients (apps/web, apps/mobile). Zero-dependency on
 * purpose: React Native imports this entry directly.
 *
 * Every state machine below is SERVER-OWNED. A client renders the status it
 * is given and offers the actions the server lists as available; it never
 * advances a status on its own, never infers mastery, and never treats a
 * visual toggle as a security boundary. Adult/operator fields are named as
 * such and must never reach a learner surface or accessibility tree.
 *
 * Status vocabulary used across all five experiences, where they apply:
 *   saved · pending_upload · pending_validation · conflicted · expired ·
 *   revoked · completed · unavailable
 * Each experience maps them onto its own lifecycle (see the *_STATUSES
 * arrays) because they imply different user actions.
 */

export const LEARNING_EXPERIENCE_CONTRACTS = {
  coLearning: "co-learning/v1",
  coLearningCues: "co-learning-cues/v1",
  coLearningDebrief: "co-learning-debrief/v1",
  project: "learner-project/v1",
  portfolio: "learner-portfolio/v1",
  projectCapabilityMatrix: "project-capability-matrix/v1",
  classroomLive: "classroom-live/v1",
  classroomSignals: "classroom-signals/v1",
  classroomReview: "classroom-review/v1",
  offlinePackage: "offline-package/v1",
  offlineManifest: "offline-manifest/v1",
  offlineReconcile: "offline-reconcile/v1",
  learnerVoice: "learner-voice/v1",
} as const;
export type LearningExperienceContract =
  (typeof LEARNING_EXPERIENCE_CONTRACTS)[keyof typeof LEARNING_EXPERIENCE_CONTRACTS];

/** Error envelope shared by every E1–E5 route (feature-contracts.md convention). */
export interface LearningExperienceError {
  error: {
    code: string;
    message: string;
    retryable: boolean;
    /** Present on 409s: the server's current version, so the client re-reads. */
    currentVersion?: number;
    /** A recovery the client can offer verbatim (never an internal error). */
    recovery?: { action: string; [key: string]: unknown };
  };
}

/** Feature flag keys (packages/feature-flags `ENTERPRISE_FLAG_META`). */
export const LEARNING_EXPERIENCE_FLAGS = {
  coLearning: "coLearningCoach",
  projects: "learnerProjectsPortfolio",
  classroomLive: "classroomLiveSessions",
  offlinePackages: "offlineLearningPackages",
  learnerVoice: "learnerVoice",
} as const;

// ---------------------------------------------------------------------------
// E1 — Help me help my child (co-learning)
// ---------------------------------------------------------------------------

/**
 * Lifecycle of one adult joining one learner's lesson session.
 *   invited     → a code exists (child-initiated) or an adult asked to join
 *                 and the learner has not yet accepted (adult-initiated).
 *   active      → the adult is coaching; answers are supported, not independent.
 *   handed_back → the adult returned control; answers can count independently
 *                 again unless the item itself was assisted/exposed.
 *   paused      → a break (learner or adult); the lesson position is saved.
 *   ended       → debrief available.  expired → invite lapsed unused.
 *   cancelled   → withdrawn before anyone joined.
 */
export const CO_LEARNING_STATUSES = [
  "invited",
  "active",
  "handed_back",
  "paused",
  "ended",
  "expired",
  "cancelled",
] as const;
export type CoLearningStatus = (typeof CO_LEARNING_STATUSES)[number];

export const CO_LEARNING_LIVE_STATUSES: readonly CoLearningStatus[] = ["invited", "active", "handed_back", "paused"];

export const CO_LEARNING_MODES = ["paired_device", "shared_device"] as const;
export type CoLearningMode = (typeof CO_LEARNING_MODES)[number];

/** Who started the join: the child asked for help, or an adult offered. */
export const CO_LEARNING_INITIATORS = ["learner", "adult"] as const;
export type CoLearningInitiator = (typeof CO_LEARNING_INITIATORS)[number];

/** Relationships that may coach (resolved server-side, never from a body). */
export const CO_LEARNING_ADULT_RELATIONSHIPS = ["guardian", "caregiver", "teacher", "therapist"] as const;
export type CoLearningAdultRelationship = (typeof CO_LEARNING_ADULT_RELATIONSHIPS)[number];

export const CO_LEARNING_ADULT_ACTIONS = [
  "wait",
  "ask_question",
  "demonstrate_example",
  "offer_hint",
  "take_break",
  "hand_back",
  "resume_coaching",
  "request_human_support",
] as const;
export type CoLearningAdultAction = (typeof CO_LEARNING_ADULT_ACTIONS)[number];

/**
 * What the adult says they did. Low-effort, closed vocabulary. `read_aloud`
 * is ACCESS support (never counted as instructional help); `showed_answer`
 * exposes the item; `not_sure` preserves uncertainty as if exposed.
 */
export const CO_LEARNING_HELP_GIVEN = [
  "none",
  "waited",
  "read_aloud",
  "asked_question",
  "gave_hint",
  "showed_similar_example",
  "did_it_together",
  "showed_answer",
  "not_sure",
] as const;
export type CoLearningHelpGiven = (typeof CO_LEARNING_HELP_GIVEN)[number];

/** The evidence effect of adult help on one item (most severe wins). */
export const CO_LEARNING_ITEM_EFFECTS = ["none", "access_support", "assisted", "unconfirmed", "exposed"] as const;
export type CoLearningItemEffect = (typeof CO_LEARNING_ITEM_EFFECTS)[number];

const HELP_EFFECT: Record<CoLearningHelpGiven, CoLearningItemEffect> = {
  none: "none",
  waited: "none",
  read_aloud: "access_support",
  asked_question: "assisted",
  gave_hint: "assisted",
  showed_similar_example: "assisted",
  did_it_together: "assisted",
  showed_answer: "exposed",
  not_sure: "unconfirmed",
};

const EFFECT_RANK: Record<CoLearningItemEffect, number> = {
  none: 0,
  access_support: 1,
  assisted: 2,
  unconfirmed: 3,
  exposed: 4,
};

/** Most severe effect of a set of help entries (empty → none). */
export function coLearningHelpEffect(help: readonly CoLearningHelpGiven[]): CoLearningItemEffect {
  let worst: CoLearningItemEffect = "none";
  for (const h of help) {
    const effect = HELP_EFFECT[h];
    if (effect && EFFECT_RANK[effect] > EFFECT_RANK[worst]) worst = effect;
  }
  return worst;
}

export function maxItemEffect(a: CoLearningItemEffect, b: CoLearningItemEffect): CoLearningItemEffect {
  return EFFECT_RANK[a] >= EFFECT_RANK[b] ? a : b;
}

/**
 * Whether an answer can be an independent check. Adult presence during
 * ACTIVE coaching, recorded assistance, an exposed answer or unconfirmed help
 * all make the attempt guided practice; access support (read-aloud) never
 * does. After hand-back a FRESH item can be independent again.
 */
export function coLearningPracticeFor(input: {
  status: CoLearningStatus | null;
  itemEffect: CoLearningItemEffect;
}): { independentEligible: boolean; reason: "adult_coaching_active" | "adult_assistance_recorded" | null } {
  if (input.itemEffect === "assisted" || input.itemEffect === "exposed" || input.itemEffect === "unconfirmed")
    return { independentEligible: false, reason: "adult_assistance_recorded" };
  if (input.status === "active") return { independentEligible: false, reason: "adult_coaching_active" };
  return { independentEligible: true, reason: null };
}

/** Server transition table: event → allowed from-states → resulting state. */
export const CO_LEARNING_TRANSITIONS: Record<
  "accept" | "join" | "hand_back" | "resume_coaching" | "pause" | "resume" | "end" | "expire" | "cancel",
  { from: readonly CoLearningStatus[]; to: CoLearningStatus }
> = {
  accept: { from: ["invited"], to: "active" },
  join: { from: ["invited"], to: "active" },
  hand_back: { from: ["active"], to: "handed_back" },
  resume_coaching: { from: ["handed_back"], to: "active" },
  pause: { from: ["active", "handed_back"], to: "paused" },
  resume: { from: ["paused"], to: "active" },
  end: { from: ["active", "handed_back", "paused"], to: "ended" },
  expire: { from: ["invited"], to: "expired" },
  cancel: { from: ["invited"], to: "cancelled" },
};

export function coLearningTransition(
  from: CoLearningStatus,
  event: keyof typeof CO_LEARNING_TRANSITIONS,
): CoLearningStatus | null {
  const rule = CO_LEARNING_TRANSITIONS[event];
  return rule.from.includes(from) ? rule.to : null;
}

export const CO_LEARNING_OBSERVATIONS = ["demonstrated", "partial", "not_yet", "not_observed"] as const;
export type CoLearningObservation = (typeof CO_LEARNING_OBSERVATIONS)[number];

/** Invite codes: short-lived, single use, hashed at rest. */
export const CO_LEARNING_INVITE_POLICY = { codeLength: 8, ttlSeconds: 10 * 60, maxRedeemAttemptsPerCode: 5 } as const;

/** Option the adult view offers, with server-decided availability. */
export interface CoLearningActionOption {
  action: CoLearningAdultAction;
  available: boolean;
  /** Present when unavailable: human-readable reason key the client localizes. */
  unavailableReason?: "no_reviewed_example" | "no_hint_authored" | "already_on_break" | "support_unavailable" | "not_coaching" | null;
  /** True when choosing it would reveal the answer on this item. */
  exposesAnswer: boolean;
}

/**
 * ADULT-ONLY coaching view. Answer-bearing fields are flagged; the server
 * never returns this to a learner token, and the client must render it only
 * on the authenticated adult surface (never in learner markup/announcements).
 */
export interface CoLearningCoachView {
  contract: "co-learning-cues/v1";
  sessionId: string;
  status: CoLearningStatus;
  version: number;
  lessonSessionId: string;
  lessonStateVersion: number;
  language: { instruction: string | null; ui: string | null };
  adultRole: CoLearningAdultRelationship;
  goal: { objective: string; whyItMatters: string | null; skillCode: string | null };
  currentStep: {
    stepId: string;
    kind: string;
    stage: string | null;
    prompt: string;
    isCheck: boolean;
    position: { index: number; total: number };
  } | null;
  cue: { text: string; source: "authored_hint" | "authored_another_way" | "teach_chunk" | "generic_policy"; answerBearing: boolean } | null;
  lookFor: { text: string; answerBearing: boolean } | null;
  itemEffect: CoLearningItemEffect;
  freshCheckRequired: boolean;
  /**
   * True when answer-bearing cue/lookFor were withheld: they are served only
   * while the adult is actively coaching (and serving them marks the item
   * `unconfirmed`). After hand-back or during a break the next item stays a
   * genuinely fresh independent check.
   */
  answerBearingWithheld: boolean;
  options: CoLearningActionOption[];
  /** Cue provenance: derived from the served step; reviewed-content status of the lesson. */
  cuePolicy: { version: "co-learning-cues/v1"; contentReview: "reviewed" | "draft_pending_review" | "unknown" };
}

/** Learner-safe view: who is helping and how to continue. Never cues. */
export interface CoLearningLearnerView {
  contract: "co-learning/v1";
  sessionId: string;
  status: CoLearningStatus;
  version: number;
  mode: CoLearningMode;
  adultPresent: boolean;
  adultDisplayName: string | null;
  /** Child-initiated invites carry the code for the adult to type. */
  invite: { code: string; expiresAt: string } | null;
  /** The usable next step when nobody can join / the adult left. */
  nextActions: Array<"keep_going_with_tutor" | "take_a_break" | "try_again_later" | "accept_adult" | "decline_adult">;
}

export interface CoLearningDebrief {
  contract: "co-learning-debrief/v1";
  sessionId: string;
  objective: string;
  demonstrated: Array<{ stepId: string; independent: boolean }>;
  neededSupport: Array<{ stepId: string; effect: CoLearningItemEffect; help: CoLearningHelpGiven[] }>;
  adultObservations: Array<{ stepId: string | null; observation: CoLearningObservation }>;
  followUp: CoLearningFollowUp | null;
  nextCheck: { kind: "fresh_item_in_lesson" | "scheduled_review" | "none_planned"; at: string | null; note: string };
  /** Honest framing: adult observations are not validated evidence. */
  evidenceNote: "observations_are_not_validated_evidence";
}

export const CO_LEARNING_FOLLOWUP_STATUSES = ["suggested", "accepted", "done", "skipped", "expired"] as const;
export type CoLearningFollowUpStatus = (typeof CO_LEARNING_FOLLOWUP_STATUSES)[number];

export interface CoLearningFollowUp {
  id: string;
  templateKey: string;
  title: string;
  steps: string[];
  materials: string[];
  minutes: number;
  optional: true;
  status: CoLearningFollowUpStatus;
  objectiveRef: string | null;
  reviewStatus: "reviewed" | "draft_pending_review";
  observation: CoLearningObservation | null;
  /** Adult follow-up observations are supported evidence at most. */
  evidenceStatus: "not_recorded" | "recorded_supported_observation";
}

export const CO_LEARNING_ERROR_CODES = [
  "feature_disabled",
  "co_learning_not_found",
  "invite_expired",
  "invite_invalid",
  "invite_attempts_exhausted",
  "adult_relationship_required",
  "adult_not_invited",
  "learner_acceptance_required",
  "lesson_session_not_live",
  "co_learning_already_live",
  "illegal_transition",
  "stale_version",
  "idempotency_key_conflict",
  "adult_token_required",
] as const;

// ---------------------------------------------------------------------------
// E2 — Project workspace and learner portfolio
// ---------------------------------------------------------------------------

export const PROJECT_STATUSES = ["draft", "active", "paused", "completed", "archived"] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];
export const PROJECT_TRANSITIONS: Record<ProjectStatus, readonly ProjectStatus[]> = {
  draft: ["active", "archived"],
  active: ["paused", "completed", "archived"],
  paused: ["active", "archived"],
  completed: ["active", "archived"],
  archived: [],
};

export const MILESTONE_STATUSES = ["planned", "in_progress", "done", "skipped"] as const;
export type MilestoneStatus = (typeof MILESTONE_STATUSES)[number];

export const ARTIFACT_KINDS = ["writing", "drawing", "diagram", "audio", "photo", "mixed"] as const;
export type ArtifactKind = (typeof ARTIFACT_KINDS)[number];

/** conflicted: two heads exist and the learner has not reconciled them. */
export const ARTIFACT_STATUSES = ["active", "conflicted", "archived"] as const;
export type ArtifactStatus = (typeof ARTIFACT_STATUSES)[number];

/** saved → a head; conflicted → a preserved competing branch; merged/superseded → history. */
export const REVISION_STATUSES = ["saved", "conflicted", "superseded", "merged"] as const;
export type RevisionStatus = (typeof REVISION_STATUSES)[number];

/** Revision authors. Tutors never author a revision; they only suggest. */
export const REVISION_AUTHOR_KINDS = ["learner", "adult"] as const;
export type RevisionAuthorKind = (typeof REVISION_AUTHOR_KINDS)[number];

export const CONTRIBUTION_KINDS = [
  "learner_authored",
  "ai_suggestion_accepted",
  "adult_suggestion_accepted",
  "adult_entered_for_learner",
  "adult_scribed_learner_words",
  "access_support",
] as const;
export type ContributionKind = (typeof CONTRIBUTION_KINDS)[number];

/** Per-revision authorship record. Never inferred; written by the server. */
export interface RevisionProvenance {
  contributions: Array<{ kind: ContributionKind; blockIds: string[]; byUserId?: string | null; suggestionId?: string | null; tutorSlug?: string | null }>;
  accessSupports: string[];
}

export const MEDIA_STATUSES = ["pending_upload", "pending_validation", "ready", "rejected", "deleted"] as const;
export type MediaStatus = (typeof MEDIA_STATUSES)[number];
export const MEDIA_KINDS = ["photo", "audio", "drawing", "file"] as const;
export type MediaKind = (typeof MEDIA_KINDS)[number];

/** Declared limits; the server validates magic bytes, not just the claimed type. */
export const PROJECT_MEDIA_LIMITS: Record<MediaKind, { mimes: readonly string[]; maxBytes: number }> = {
  photo: { mimes: ["image/jpeg", "image/png", "image/webp"], maxBytes: 8 * 1024 * 1024 },
  audio: { mimes: ["audio/mp4", "audio/mpeg", "audio/webm", "audio/ogg", "audio/wav"], maxBytes: 10 * 1024 * 1024 },
  drawing: { mimes: ["image/svg+xml", "application/json", "image/png"], maxBytes: 4 * 1024 * 1024 },
  file: { mimes: ["application/pdf"], maxBytes: 8 * 1024 * 1024 },
};

export const SUGGESTION_STATUSES = ["proposed", "accepted", "rejected", "stale", "withdrawn"] as const;
export type SuggestionStatus = (typeof SUGGESTION_STATUSES)[number];
export const SUGGESTION_SOURCES = ["tutor_ai", "adult"] as const;
export type SuggestionSource = (typeof SUGGESTION_SOURCES)[number];

export const FEEDBACK_AUTHOR_KINDS = ["adult", "tutor_ai"] as const;
export type FeedbackAuthorKind = (typeof FEEDBACK_AUTHOR_KINDS)[number];

/** Feedback is about the revision it evaluated; a later head makes it stale. */
export function feedbackCurrency(feedbackRevisionId: string, headRevisionId: string | null): "current" | "stale" {
  return headRevisionId !== null && feedbackRevisionId === headRevisionId ? "current" : "stale";
}

/**
 * Revision write decision: the client sends the revision it edited from. A
 * different head means another device/contributor wrote first — BOTH are
 * preserved and the artifact becomes conflicted until the learner reconciles.
 */
export function resolveRevisionWrite(input: {
  headRevisionId: string | null;
  baseRevisionId: string | null;
  artifactStatus: ArtifactStatus;
}): "fast_forward" | "conflict" | "refused_archived" {
  if (input.artifactStatus === "archived") return "refused_archived";
  if (input.headRevisionId === null) return input.baseRevisionId === null ? "fast_forward" : "conflict";
  return input.baseRevisionId === input.headRevisionId && input.artifactStatus !== "conflicted"
    ? "fast_forward"
    : "conflict";
}

export const RUBRIC_REVIEW_LEVELS = ["not_yet", "developing", "secure", "extending"] as const;
export type RubricReviewLevel = (typeof RUBRIC_REVIEW_LEVELS)[number];

export type ArtifactEvidenceClass = "independent" | "supported" | "not_eligible";

/**
 * Evidence qualification for an artifact revision reviewed against ONE
 * reviewed rubric criterion. Completion, polish or adult approval alone never
 * confer mastery: there must be a reviewed rubric criterion, a reviewer with
 * authority, and learner authorship for independence.
 */
export function qualifyArtifactEvidence(input: {
  rubricReviewStatus: "reviewed" | "draft_pending_review";
  criterionSubjectKey: string | null;
  objectiveRef: string | null;
  provenance: RevisionProvenance;
  reviewerRelationship: string | null;
}): { evidenceClass: ArtifactEvidenceClass; reasons: string[] } {
  const reasons: string[] = [];
  if (input.rubricReviewStatus !== "reviewed") reasons.push("rubric_not_reviewed");
  if (!input.criterionSubjectKey) reasons.push("criterion_without_subject");
  if (!input.objectiveRef) reasons.push("criterion_without_objective");
  if (!input.reviewerRelationship || !["teacher", "therapist", "school_admin", "sped_lead"].includes(input.reviewerRelationship))
    reasons.push("reviewer_not_qualified");
  if (reasons.length) return { evidenceClass: "not_eligible", reasons };
  const kinds = new Set(input.provenance.contributions.map((c) => c.kind));
  if (kinds.has("adult_entered_for_learner")) return { evidenceClass: "not_eligible", reasons: ["adult_completed_work"] };
  if (kinds.has("ai_suggestion_accepted") || kinds.has("adult_suggestion_accepted"))
    return { evidenceClass: "supported", reasons: ["contains_accepted_suggestions"] };
  if (!kinds.has("learner_authored") && !kinds.has("adult_scribed_learner_words"))
    return { evidenceClass: "not_eligible", reasons: ["no_learner_authorship_recorded"] };
  // Scribing preserves the learner's words: an access support, not help.
  return { evidenceClass: "independent", reasons: [] };
}

export const PORTFOLIO_ENTRY_STATUSES = ["private", "shared", "removed"] as const;
export type PortfolioEntryStatus = (typeof PORTFOLIO_ENTRY_STATUSES)[number];
export const PORTFOLIO_SHARE_AUDIENCES = ["guardians", "teachers", "care_team", "specific_adult"] as const;
export type PortfolioShareAudience = (typeof PORTFOLIO_SHARE_AUDIENCES)[number];
export const SHARE_STATUSES = ["active", "revoked", "expired"] as const;
export type ShareStatus = (typeof SHARE_STATUSES)[number];

/** Temporary media links: bearer-free HMAC tokens bound to share + viewer. */
export const PORTFOLIO_MEDIA_LINK_TTL_SECONDS = 300;

export const PROJECT_RESPONSE_METHODS = ["writing", "drawing", "diagram", "audio", "photo_of_physical_work", "selection", "aac", "scribed"] as const;
export type ProjectResponseMethod = (typeof PROJECT_RESPONSE_METHODS)[number];

export type CapabilitySupport = "supported" | "supported_with_adult" | "unsupported";
export interface ProjectCapabilityCell {
  subjectKey: string;
  responseMethod: ProjectResponseMethod;
  support: CapabilitySupport;
  /** Explained BEFORE the learner invests work when not fully supported. */
  explanation: string | null;
  tutorFeedback: "available" | "unavailable";
}

export const PROJECT_ERROR_CODES = [
  "feature_disabled",
  "project_not_found",
  "artifact_not_found",
  "revision_not_found",
  "illegal_transition",
  "stale_version",
  "revision_conflict",
  "artifact_archived",
  "idempotency_key_conflict",
  "capability_unsupported",
  "media_type_not_allowed",
  "media_too_large",
  "media_content_mismatch",
  "media_digest_mismatch",
  "media_not_ready",
  "suggestion_stale",
  "share_audience_unauthorized",
  "share_not_found",
  "share_revoked",
  "media_link_expired",
  "rubric_not_reviewed",
] as const;

// ---------------------------------------------------------------------------
// E3 — Teacher prepare, teach and review
// ---------------------------------------------------------------------------

export const CLASSROOM_SESSION_STATUSES = ["live", "ended"] as const;
export type ClassroomSessionStatus = (typeof CLASSROOM_SESSION_STATUSES)[number];
export const CLASSROOM_MODES = ["individual", "class_paused", "group_instruction"] as const;
export type ClassroomMode = (typeof CLASSROOM_MODES)[number];

/** Attendance/join is NOT understanding; kept apart on purpose. */
export const CLASSROOM_JOIN_STATUSES = ["expected", "joined", "left", "absent", "removed"] as const;
export type ClassroomJoinStatus = (typeof CLASSROOM_JOIN_STATUSES)[number];

/** The learner's own state; a class resume never overrides break/access. */
export const CLASSROOM_PERSONAL_STATES = ["working", "personal_break", "stopped", "access_hold"] as const;
export type ClassroomPersonalState = (typeof CLASSROOM_PERSONAL_STATES)[number];

export const CLASSROOM_COMMAND_KINDS = [
  "pause_class",
  "resume_class",
  "start_group_instruction",
  "end_group_instruction",
  "stop_learner",
  "resume_learner",
  "end_session",
] as const;
export type ClassroomCommandKind = (typeof CLASSROOM_COMMAND_KINDS)[number];

export const CLASSROOM_COMMAND_DISPOSITIONS = ["applied", "expired", "refused", "stale_session"] as const;
export type ClassroomCommandDisposition = (typeof CLASSROOM_COMMAND_DISPOSITIONS)[number];

/** Commands expire: a delayed pause can never reach a later lesson. */
export const CLASSROOM_COMMAND_TTL_SECONDS = 120;
/** A live session with no explicit end auto-ends (no orphan pause). */
export const CLASSROOM_SESSION_MAX_MINUTES = 180;

export type EffectiveClassroomState =
  | "working"
  | "class_paused"
  | "group_instruction"
  | "personal_break"
  | "stopped"
  | "access_hold"
  | "not_joined"
  | "ended";

/**
 * What a learner's device should show. Precedence: session ended → the
 * learner's own break/access hold → teacher stop → class pause / group
 * instruction (only if the learner is in the targeted group) → working.
 * Essential access controls stay available in every paused state (client).
 */
export function effectiveClassroomState(input: {
  sessionStatus: ClassroomSessionStatus;
  classMode: ClassroomMode;
  groupInstructionGroupId: string | null;
  learnerGroupIds: readonly string[];
  joinStatus: ClassroomJoinStatus;
  personalState: ClassroomPersonalState;
}): EffectiveClassroomState {
  if (input.sessionStatus === "ended") return "ended";
  if (input.joinStatus !== "joined") return "not_joined";
  if (input.personalState === "access_hold") return "access_hold";
  if (input.personalState === "personal_break") return "personal_break";
  if (input.personalState === "stopped") return "stopped";
  if (input.classMode === "class_paused") return "class_paused";
  if (
    input.classMode === "group_instruction" &&
    input.groupInstructionGroupId &&
    input.learnerGroupIds.includes(input.groupInstructionGroupId)
  )
    return "group_instruction";
  return "working";
}

/** Server-side: whether a command delivered now may still take effect. */
export function classroomCommandDisposition(input: {
  commandSessionId: string;
  currentSessionId: string;
  sessionStatus: ClassroomSessionStatus;
  expiresAt: Date;
  now: Date;
}): ClassroomCommandDisposition {
  if (input.commandSessionId !== input.currentSessionId) return "stale_session";
  if (input.sessionStatus === "ended") return "stale_session";
  if (input.now.getTime() > input.expiresAt.getTime()) return "expired";
  return "applied";
}

export const CLASSROOM_HELP_KINDS = ["help", "check_in", "access_issue"] as const;
export type ClassroomHelpKind = (typeof CLASSROOM_HELP_KINDS)[number];
export const CLASSROOM_HELP_STATUSES = ["open", "acknowledged", "resolved", "cancelled", "expired"] as const;
export type ClassroomHelpStatus = (typeof CLASSROOM_HELP_STATUSES)[number];

/**
 * Teaching signals. Each is distinct: a slow response, inactivity or a lost
 * connection is never labelled confusion or misconduct.
 */
export const CLASSROOM_SIGNAL_KINDS = [
  "help_requested",
  "access_issue",
  "needs_check_in_evidence",
  "insufficient_evidence",
  "connection_stale",
  "not_joined",
  "on_personal_break",
  "progressing",
] as const;
export type ClassroomSignalKind = (typeof CLASSROOM_SIGNAL_KINDS)[number];
export type SignalFreshness = "fresh" | "aging" | "stale" | "unavailable";

export const CLASSROOM_SIGNAL_FRESHNESS = { freshSeconds: 60, agingSeconds: 180 } as const;

export function signalFreshness(observedAt: Date | null, now: Date): SignalFreshness {
  if (!observedAt) return "unavailable";
  const age = (now.getTime() - observedAt.getTime()) / 1000;
  if (age <= CLASSROOM_SIGNAL_FRESHNESS.freshSeconds) return "fresh";
  if (age <= CLASSROOM_SIGNAL_FRESHNESS.agingSeconds) return "aging";
  return "stale";
}

export interface ClassroomLearnerSignal {
  learnerId: string;
  displayName: string;
  joinStatus: ClassroomJoinStatus;
  effectiveState: EffectiveClassroomState;
  signals: Array<{ kind: ClassroomSignalKind; observedAt: string | null; freshness: SignalFreshness; detail?: string }>;
  /** Attendance vs understanding, never merged into one label. */
  evidence: { attempted: number; correct: number; supported: number; lastEvidenceAt: string | null };
}

/** Group names learners can see: neutral, never support/learning labels. */
export const GROUP_NAME_BLOCKLIST = [
  "iep", "504", "sped", "special", "struggl", "low", "behind", "remedial", "slow", "deficit",
  "disab", "adhd", "autis", "dyslex", "support group", "intervention", "below", "weak",
] as const;

export function groupNameIsNeutral(name: string): boolean {
  const lower = name.toLowerCase();
  return name.trim().length > 0 && name.length <= 40 && !GROUP_NAME_BLOCKLIST.some((term) => lower.includes(term));
}

export const CLASSROOM_ERROR_CODES = [
  "feature_disabled",
  "classroom_not_found",
  "not_class_teacher",
  "assignment_not_in_class",
  "session_not_found",
  "session_ended",
  "session_already_live",
  "learner_not_enrolled",
  "group_name_not_neutral",
  "group_not_found",
  "command_expired",
  "stale_session",
  "stale_version",
  "idempotency_key_conflict",
] as const;

// ---------------------------------------------------------------------------
// E4 — Download for later (offline packages)
// ---------------------------------------------------------------------------

/**
 * Catalog lifecycle. A package is `approved` only when every declared
 * requirement is satisfied (see evaluatePackageReadiness); `incomplete`
 * lists what is missing; `recalled` ends offline validity on next contact.
 */
export const OFFLINE_PACKAGE_STATUSES = ["draft", "incomplete", "approved", "recalled", "retired"] as const;
export type OfflinePackageStatus = (typeof OFFLINE_PACKAGE_STATUSES)[number];

/** Device grant lifecycle (one learner account, one device, one package version). */
export const OFFLINE_GRANT_STATUSES = ["issued", "ready", "expired", "revoked", "recalled", "update_required", "removed"] as const;
export type OfflineGrantStatus = (typeof OFFLINE_GRANT_STATUSES)[number];

export const OFFLINE_ASSET_KINDS = ["lesson_json", "image", "audio", "transcript", "font", "explainer"] as const;
export type OfflineAssetKind = (typeof OFFLINE_ASSET_KINDS)[number];

export interface OfflineAsset {
  assetId: string;
  kind: OfflineAssetKind;
  mime: string;
  bytes: number;
  sha256: string;
  required: boolean;
  /** Access modes this asset satisfies (e.g. "read_aloud" for narration audio). */
  servesAccessModes: string[];
  language: string | null;
}

/** Interactions the device can run without a network. Others are honestly unavailable. */
export const OFFLINE_SUPPORTED_INTERACTIONS = ["choice", "tap", "sequence", "free_text_saved", "drawing_saved", "read_aloud_prerecorded"] as const;
export const OFFLINE_UNAVAILABLE_INTERACTIONS = ["open_ended_generation", "live_speech_scoring", "live_tutor_chat", "uncached_media"] as const;

export interface OfflineValidityPolicy {
  /** Wall-clock window after issue during which the package may be used offline. */
  validDays: number;
  /** Maximum CONTINUOUS offline use measured on the device's monotonic clock. */
  maxOfflineHours: number;
  /** A device clock earlier than the last server time seen is treated as rollback. */
  rollbackToleranceSeconds: number;
}

export const DEFAULT_OFFLINE_VALIDITY_POLICY: OfflineValidityPolicy = { validDays: 14, maxOfflineHours: 72, rollbackToleranceSeconds: 300 };

/** Signed manifest a device stores. Holds no answer keys and no bearer tokens. */
export interface OfflineManifest {
  contract: "offline-manifest/v1";
  grantId: string;
  packageId: string;
  packageKey: string;
  packageVersion: number;
  learnerId: string;
  accountUserId: string;
  deviceIdHash: string;
  lessonSessionId: string;
  contentVersion: string;
  objectives: Array<{ ref: string; label: string }>;
  languages: string[];
  accessModes: string[];
  supportedInteractions: string[];
  unavailableInteractions: string[];
  localFeedback: "practice_only" | "none";
  assets: OfflineAsset[];
  totalBytes: number;
  issuedAt: string;
  notAfter: string;
  serverTime: string;
  policy: OfflineValidityPolicy;
  /**
   * `ed25519:<keyId>:<base64>` over canonical JSON (sorted keys, no `signature`,
   * UTF-8). Verify on the device with `publicKeyRaw` from
   * GET /api/learning/offline/manifest-keys; test vector:
   * services/learning-svc/tests/fixtures/offline-manifest-signature-vector.json.
   */
  signature: string;
}

export function evaluatePackageReadiness(input: {
  accessModes: readonly string[];
  languages: readonly string[];
  assets: readonly OfflineAsset[];
  contentVersion: string | null;
  objectives: readonly unknown[];
}): { ready: boolean; missing: string[] } {
  const missing: string[] = [];
  if (!input.contentVersion || !/^cv1:[0-9a-f]{64}$/.test(input.contentVersion)) missing.push("content_version");
  if (!input.objectives.length) missing.push("objectives");
  if (!input.languages.length) missing.push("languages");
  if (!input.assets.some((a) => a.kind === "lesson_json" && a.required)) missing.push("asset:lesson_json");
  for (const a of input.assets) {
    if (!/^[0-9a-f]{64}$/.test(a.sha256)) missing.push(`asset_checksum:${a.assetId}`);
    if (!Number.isInteger(a.bytes) || a.bytes <= 0) missing.push(`asset_size:${a.assetId}`);
  }
  // Every declared access mode needs a required asset that serves it, in every language.
  for (const mode of input.accessModes) {
    if (mode === "standard") continue;
    for (const lang of input.languages) {
      const ok = input.assets.some(
        (a) => a.required && a.servesAccessModes.includes(mode) && (a.language === null || a.language === lang),
      );
      if (!ok) missing.push(`access_asset:${mode}:${lang}`);
    }
  }
  return { ready: missing.length === 0, missing };
}

/** Device readiness: Ready only when every required asset verified against the manifest. */
export function evaluateDeviceReadiness(input: {
  manifestAssets: readonly OfflineAsset[];
  verified: ReadonlyArray<{ assetId: string; sha256: string; bytes: number }>;
  freeBytes: number | null;
}): { ready: boolean; missing: string[]; mismatched: string[]; storage: "ok" | "insufficient" | "unknown" } {
  const byId = new Map(input.verified.map((v) => [v.assetId, v]));
  const missing: string[] = [];
  const mismatched: string[] = [];
  let bytesStillNeeded = 0;
  for (const a of input.manifestAssets) {
    if (!a.required) continue;
    const v = byId.get(a.assetId);
    if (!v) {
      missing.push(a.assetId);
      bytesStillNeeded += a.bytes;
    } else if (v.sha256 !== a.sha256 || v.bytes !== a.bytes) {
      mismatched.push(a.assetId);
      bytesStillNeeded += a.bytes;
    }
  }
  const storage: "ok" | "insufficient" | "unknown" =
    input.freeBytes === null ? "unknown" : input.freeBytes < bytesStillNeeded ? "insufficient" : "ok";
  return { ready: missing.length === 0 && mismatched.length === 0 && storage !== "insufficient", missing, mismatched, storage };
}

export type OfflineValidity =
  | { valid: true; expiresAt: string }
  | { valid: false; reason: "expired" | "offline_window_exceeded" | "clock_rollback" | "revoked" | "recalled" | "update_required" | "unknown_grant" };

/**
 * Device-side validity (the server applies the same rule on contact). Wall
 * clocks are untrusted: a device time earlier than the last server time it
 * saw is rollback; continuous offline use is bounded by MONOTONIC elapsed
 * time, which survives clock edits but not reboots — a reboot therefore
 * counts conservatively from the last recorded monotonic checkpoint.
 */
export function evaluateOfflineValidity(input: {
  grantStatus: OfflineGrantStatus;
  notAfter: Date;
  lastServerTime: Date;
  deviceNow: Date;
  monotonicElapsedSinceContactMs: number;
  policy: OfflineValidityPolicy;
}): OfflineValidity {
  if (input.grantStatus === "revoked" || input.grantStatus === "removed") return { valid: false, reason: "revoked" };
  if (input.grantStatus === "recalled") return { valid: false, reason: "recalled" };
  if (input.grantStatus === "update_required") return { valid: false, reason: "update_required" };
  if (input.grantStatus === "expired") return { valid: false, reason: "expired" };
  if (input.deviceNow.getTime() + input.policy.rollbackToleranceSeconds * 1000 < input.lastServerTime.getTime())
    return { valid: false, reason: "clock_rollback" };
  if (input.monotonicElapsedSinceContactMs > input.policy.maxOfflineHours * 3_600_000)
    return { valid: false, reason: "offline_window_exceeded" };
  const effectiveNow = Math.max(
    input.deviceNow.getTime(),
    input.lastServerTime.getTime() + Math.max(0, input.monotonicElapsedSinceContactMs),
  );
  if (effectiveNow > input.notAfter.getTime()) return { valid: false, reason: "expired" };
  return { valid: true, expiresAt: input.notAfter.toISOString() };
}

export const OFFLINE_OP_KINDS = ["progress", "artifact_revision", "reflection", "practice_feedback_viewed", "completion_ready"] as const;
export type OfflineOpKind = (typeof OFFLINE_OP_KINDS)[number];

/**
 * Per-operation outcome on reconnection. A child's work is never erased
 * because one score could not be accepted: `preserved_unscored` keeps the
 * work, `conflict` keeps both versions.
 */
export const OFFLINE_OP_DISPOSITIONS = [
  "accepted",
  "duplicate",
  "conflict",
  "preserved_unscored",
  "rejected_revoked",
  "rejected_recalled",
  "rejected_ineligible",
  "invalid",
] as const;
export type OfflineOpDisposition = (typeof OFFLINE_OP_DISPOSITIONS)[number];

/** Assessment evidence stays here until the canonical completion validator accepts it. */
export const OFFLINE_EVIDENCE_STATES = ["pending_validation", "validated", "saved_not_scored", "refused"] as const;
export type OfflineEvidenceState = (typeof OFFLINE_EVIDENCE_STATES)[number];

export const OFFLINE_ERROR_CODES = [
  "feature_disabled",
  "package_not_found",
  "package_not_approved",
  "package_incomplete",
  "package_recalled",
  "learner_not_authorized_for_package",
  "grant_not_found",
  "grant_revoked",
  "grant_expired",
  "device_mismatch",
  "account_mismatch",
  "manifest_signature_invalid",
  "too_many_operations",
  "storage_insufficient",
] as const;

// ---------------------------------------------------------------------------
// E5 — My learning, my voice
// ---------------------------------------------------------------------------

export const LEARNER_EXPRESSION_MODES = ["text", "speech_transcript", "picture", "selection", "aac_symbols", "adult_scribed"] as const;
export type LearnerExpressionMode = (typeof LEARNER_EXPRESSION_MODES)[number];

/** Who produced the words: the learner, or an authorized adult helping them. */
export const VOICE_CONTRIBUTOR_KINDS = ["learner", "adult_assisted"] as const;
export type VoiceContributorKind = (typeof VOICE_CONTRIBUTOR_KINDS)[number];

export const LEARNER_GOAL_STATUSES = ["active", "paused", "done", "withdrawn"] as const;
export type LearnerGoalStatus = (typeof LEARNER_GOAL_STATUSES)[number];

export const REFLECTION_PROMPTS = ["tried", "helped", "try_next", "help_wanted"] as const;
export type ReflectionPrompt = (typeof REFLECTION_PROMPTS)[number];

export interface LearnerExpression {
  mode: LearnerExpressionMode;
  /** Text (≤280), transcript, or the selected option key. */
  value: string | null;
  /** AAC symbol / picture references from the learner's own vocabulary. */
  symbolRefs: string[];
}

export const SUPPORT_CARD_SECTIONS = ["strengths", "preferences", "useful_supports", "requests"] as const;
export type SupportCardSection = (typeof SUPPORT_CARD_SECTIONS)[number];

/** Closed starter vocabulary the learner picks from (plus short own words). */
export const SUPPORT_REQUEST_KEYS = [
  "more_time",
  "read_aloud",
  "show_me_first",
  "break_it_down",
  "quiet_space",
  "movement_break",
  "check_in_with_me",
  "fewer_items",
  "use_pictures",
  "use_aac",
  "type_instead_of_write",
  "talk_instead_of_write",
  "work_with_partner",
  "work_alone",
  "less_reading_aloud_in_class",
  "no_timer",
  "own_words",
] as const;
export type SupportRequestKey = (typeof SUPPORT_REQUEST_KEYS)[number];

export const VOICE_SHARE_AUDIENCES = ["guardians", "teachers", "care_team"] as const;
export type VoiceShareAudience = (typeof VOICE_SHARE_AUDIENCES)[number];

export const VOICE_SHARE_STATUSES = ["active", "revoked"] as const;
export const VOICE_ACK_STATUSES = ["pending", "acknowledged", "routed_for_review"] as const;
export type VoiceAckStatus = (typeof VOICE_ACK_STATUSES)[number];

/**
 * Policy conflicts a learner request can raise. Never silently resolved:
 * each creates a real adult review task through the existing owners.
 */
export const VOICE_CONFLICT_KINDS = [
  "would_remove_required_accommodation",
  "conflicts_with_curriculum_authority",
  "exceeds_workload_capacity",
  "policy_requires_adult_involvement",
] as const;
export type VoiceConflictKind = (typeof VOICE_CONFLICT_KINDS)[number];

export const VOICE_REVIEW_STATUSES = ["open", "resolved", "declined"] as const;

/** Requests that ask to stop/reduce a support; conflicts if the support is required. */
const REQUEST_REDUCES: Partial<Record<SupportRequestKey, string>> = {
  no_timer: "extended_time",
  less_reading_aloud_in_class: "read_aloud",
  work_alone: "partner_support",
  fewer_items: "full_item_set",
};

export function detectSupportRequestConflicts(input: {
  requests: readonly SupportRequestKey[];
  requiredAccommodations: readonly string[];
  requiresAdultInvolvement: boolean;
}): Array<{ requestKey: SupportRequestKey | null; kind: VoiceConflictKind; detail: string }> {
  const out: Array<{ requestKey: SupportRequestKey | null; kind: VoiceConflictKind; detail: string }> = [];
  const required = new Set(input.requiredAccommodations);
  for (const r of input.requests) {
    const reduces = REQUEST_REDUCES[r];
    if (reduces && required.has(reduces))
      out.push({ requestKey: r, kind: "would_remove_required_accommodation", detail: reduces });
  }
  if (input.requiresAdultInvolvement)
    out.push({ requestKey: null, kind: "policy_requires_adult_involvement", detail: "age_policy" });
  return out;
}

export const LEARNER_VOICE_ERROR_CODES = [
  "feature_disabled",
  "learner_token_required",
  "goal_not_found",
  "support_card_not_found",
  "share_not_found",
  "audience_unavailable",
  "stale_version",
  "illegal_transition",
  "idempotency_key_conflict",
  "objective_not_authorized",
  "workload_conflict",
  "reference_not_found",
  "review_item_not_found",
  "decided_by_owner",
  "relationship_required",
  "invalid_shape",
  "learner_not_found",
] as const;
