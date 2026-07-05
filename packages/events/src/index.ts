export * from "./learning-events.js";
export * from "./problem-session-events.js";
export * from "./scratch-pad-events.js";

export const EVENTS = {
  ASSESSMENT_COMPLETED: "assessment.completed",
  ASSESSMENT_STARTED: "assessment.started",
  BRAIN_CLONE_REQUESTED: "brain.clone.requested",
  BRAIN_CLONE_COMPLETED: "brain.clone.completed",
  BRAIN_SNAPSHOT_CREATED: "brain.snapshot.created",
  BRAIN_RECOMMENDATION_CREATED: "brain.recommendation.created",
  BRAIN_RECOMMENDATION_RESOLVED: "brain.recommendation.resolved",
  USER_REGISTERED: "user.registered",
  USER_LOGGED_IN: "user.logged_in",
  LEARNER_CREATED: "learner.created",
  LEARNER_LEVEL_CHANGED: "learner.level_changed",
  IEP_UPLOADED: "iep.uploaded",
  IEP_PARSED: "iep.parsed",
  XP_EARNED: "engagement.xp_earned",
  BADGE_AWARDED: "engagement.badge_awarded",
  STREAK_UPDATED: "engagement.streak_updated",
  TUTOR_ACTIVATED: "tutor.activated",
  TUTOR_DEACTIVATED: "tutor.deactivated",
  TUTOR_SESSION_STARTED: "tutor.session.started",
  TUTOR_SESSION_COMPLETED: "tutor.session.completed",
  LESSON_SESSION_STARTED: "learner.session.started",
  LESSON_SESSION_COMPLETED: "learner.session.completed",
  CONTENT_GENERATED: "content.generated",
  CONTENT_QUALITY_FAILED: "content.quality.failed",
  MASTERY_UPDATED: "brain.mastery.updated",
  CONSENT_GRANTED: "consent.granted",
  CONSENT_REVOKED: "consent.revoked",
  SUBSCRIPTION_CHANGED: "subscription.changed",
  SPEECH_BUDDY_SESSION_STARTED: "speech_buddy.session.started",
  SPEECH_BUDDY_SESSION_ENDED: "speech_buddy.session.ended",
  SPEECH_BUDDY_TURN_RECORDED: "speech_buddy.turn.recorded",
  SPEECH_BUDDY_SKILL_EVIDENCE: "speech_buddy.skill.evidence",
  SPEECH_BUDDY_SAFETY_FLAG_RAISED: "speech_buddy.safety.flag.raised",
  SPEECH_BUDDY_QUEST_ASSIGNED: "speech_buddy.quest.assigned",
  CAREGIVER_OBSERVATION_CREATED: "caregiver.observation.created",
  RECOMMENDATION_SUGGESTED: "recommendation.suggested",
  // PRD event chains (Wave 2/3): the canonical cross-service pipelines the spine carries
  // end-to-end. Several legacy aliases already exist above (engagement.xp_earned,
  // tutor.session.completed, learner.session.completed); these are the remaining first-class names.
  ASSESSMENT_BASELINE_COMPLETED: "assessment.baseline.completed",
  BRAIN_CLONED: "brain.cloned",
  HOMEWORK_SESSION_COMPLETED: "homework.session.completed",
  TUTOR_ADDON_ACTIVATED: "tutor.addon.activated",
  TUTOR_ADDON_DEACTIVATED: "tutor.addon.deactivated",
  SAFETY_CRISIS_DETECTED: "safety.crisis.detected",
  ANALYTICS_EGRESS_EMITTED: "analytics.egress.emitted",
} as const;

export type EventName = (typeof EVENTS)[keyof typeof EVENTS];

export interface AivoEvent<T = unknown> {
  id: string;
  type: EventName;
  tenantId: string;
  timestamp: string;
  payload: T;
  source: string;
}

export interface AssessmentCompletedPayload {
  attemptId: string;
  learnerId: string;
  type: string;
  domainScores: Record<string, number>;
}

export interface BrainCloneRequestedPayload {
  learnerId: string;
  assessmentId: string;
  functioningLevel: string;
  parentAssessmentId?: string;
  iepProfileId?: string;
}

export interface BrainCloneCompletedPayload {
  learnerId: string;
  brainStateId: string;
  snapshotId: string;
  version: number;
}

export interface LearnerLevelChangedPayload {
  learnerId: string;
  previousLevel: string;
  newLevel: string;
  reason: string;
}

export interface TutorSessionCompletedPayload {
  sessionId: string;
  learnerId: string;
  tutorSku: string;
  tutorName: string;
  skillsFocused: string[];
  masteryUpdates: Record<string, number>;
  durationSeconds: number;
  completionQuality: number;
  xpEarned: number;
}

export interface LessonSessionCompletedPayload {
  sessionId: string;
  learnerId: string;
  subject: string;
  contentType: string;
  masteryBefore: Record<string, number>;
  masteryAfter: Record<string, number>;
  xpEarned: number;
  durationSeconds: number;
}

export interface ContentGeneratedPayload {
  sessionId: string;
  learnerId: string;
  subject: string;
  model: string;
  promptTokens: number;
  completionTokens: number;
  qualityScore: number;
}

export interface MasteryUpdatedPayload {
  learnerId: string;
  subject: string;
  skill: string;
  previousScore: number;
  newScore: number;
  source: string;
}

/**
 * Care-team roles that can contribute observations/insights about a learner.
 * Parents retain approval authority; teachers/therapists/caregivers propose.
 */
export type ContributorRole = "parent" | "teacher" | "therapist" | "caregiver";

/**
 * Emitted by family-svc when a caregiver/teacher/therapist records an
 * observation. recommendation-svc consumes it to derive learner signals
 * (see observation-signal-transformer) that become parent-approval
 * recommendations citing the contributing source.
 */
export interface CaregiverObservationCreatedPayload {
  observationId: string;
  learnerId: string;
  contributorUserId: string;
  contributorRole: ContributorRole;
  category: string;
  notes: string;
  mood?: string | null;
  observedAt: string;
}

/**
 * Emitted when a teacher/caregiver proposes an adjustment. It becomes a
 * PENDING recommendation routed to the parent for approval — it never
 * mutates brain state directly.
 */
export interface RecommendationSuggestedPayload {
  recommendationId: string;
  learnerId: string;
  suggestedByUserId: string;
  suggestedByRole: ContributorRole;
  recommendationType: string;
  title: string;
  rationale: string;
}

/* ----------------------------------------------------------------------------
 * PRD event-chain payloads
 *
 * The 10 canonical PRD chains the spine must carry end-to-end. Shapes mirror the
 * runtime publish sites in apps/web/src/server/events/types.ts so producers and
 * consumers across services agree on a single contract. Adding/changing a field
 * here is a contract change — update both ends in lockstep.
 * ----------------------------------------------------------------------------
 */

/** assessment.baseline.completed — discovery baseline finished; drives clone readiness + seeding. */
export interface AssessmentBaselineCompletedPayload {
  learnerId: string;
  baselineId: string;
  score: number;
  total: number;
  domainScores: Record<string, number>;
  functioningLevel: string;
}

/** brain.cloned — a per-learner Brain was instantiated (pre-review); drives learning-path seeding. */
export interface BrainClonedPayload {
  learnerId: string;
  brainStateId: string;
  snapshotId: string;
  version: number;
  functioningLevel: string;
  approvalStatus: string;
}

/** homework.session.completed — Socratic homework session closed; drives mastery write-back + XP. */
export interface HomeworkSessionCompletedPayload {
  sessionId: string;
  learnerId: string;
  subject: string;
  problemsAttempted: number;
  problemsCorrect: number;
  masteryUpdates: Record<string, number>;
  completionQuality: number;
  xpEarned: number;
  durationSeconds: number;
}

/**
 * tutor.addon.activated / tutor.addon.deactivated — add-on tutor subscription
 * lifecycle (provision/deprovision). Both names share one payload shape.
 */
export interface TutorAddonLifecyclePayload {
  learnerId: string;
  tutorSku: string;
  tutorName: string;
  subscriptionId: string;
  tier: string;
  effectiveAt: string;
  gracePeriodEndsAt?: string | null;
}

/**
 * engagement.xp_earned — XP awarded to a learner from any source (lesson, tutor,
 * homework, quest). Aggregated by engagement-svc into streaks/badges/levels.
 */
export interface XpEarnedPayload {
  learnerId: string;
  amount: number;
  /** Originating activity, e.g. "learner.session.completed" or "homework.session.completed". */
  source: string;
  /** Correlating session/attempt id, when the award came from a session. */
  sessionId?: string;
  /** New running XP total after this award, when known. */
  totalXp?: number;
}

/**
 * safety.crisis.detected — a crisis signal was screened/escalated for a learner.
 * Consumed by the durable safety notifier to fan out counselor/guardian alerts.
 * Never carries raw transcript text — only a redacted reason and routing ids.
 */
export interface SafetyCrisisDetectedPayload {
  learnerId: string;
  /** Redacted reason/category that tripped the screen. Audit-safe, no PII. */
  reason: string;
  /** Review-queue id when the crisis was escalated from the HITL queue. */
  reviewId?: string;
  /** Kind/category of the originating review, when escalated from the queue. */
  kind?: string;
}

/**
 * analytics.egress.emitted — a batch of learning-analytics statements (Caliper
 * 1.2 / xAPI) was emitted from the event spine to an LRS/warehouse. Tenant-scoped
 * + audited; consumed by downstream egress/observability tooling.
 */
export interface AnalyticsEgressEmittedPayload {
  /** Statement format of the emitted batch. */
  format: "caliper" | "xapi";
  /** Number of statements (1 per domain event) in the batch. */
  count: number;
}

/* ----------------------------------------------------------------------------
 * Idempotency
 * ----------------------------------------------------------------------------
 */

/**
 * Derive a stable, collision-resistant idempotency key for a domain event.
 *
 * AT-LEAST-ONCE SEMANTICS: the spine guarantees at-least-once delivery, so a
 * durable consumer can see the SAME event more than once (redelivery after a
 * crash, retry, or replay). Consumers MUST dedupe their side effects on this
 * key — process it once, record the key, and treat any later arrival of the
 * same key as a no-op. The key is derived ONLY from immutable identity fields
 * ({type, id}, scoped by tenantId), never from mutable payload contents or the
 * delivery timestamp, so the same logical event always yields the same key
 * regardless of how many times it is delivered.
 *
 * `id` is the event's unique identity (the producer's dedupe id). When two
 * distinct events differ only by type or tenant, those fields keep their keys
 * apart, so distinct events never collide.
 */
export function idempotencyKeyFor(event: Pick<AivoEvent, "type" | "id"> & { tenantId?: string }): string {
  // Stable order: tenant scope, then type, then the unique event id. ":" cannot
  // appear inside these slug-like identifiers, so the join is unambiguous.
  const tenant = event.tenantId ?? "_";
  return `${tenant}:${event.type}:${event.id}`;
}

/* ----------------------------------------------------------------------------
 * Speech Buddy shared types
 *
 * These are the stable surface that ai-svc, tutor-svc, engagement-svc, and the
 * web/mobile clients all import from. Adding a new SkillTag, AgeBand, or
 * SafetyFlagCategory must be done here first, then in the docs at
 * docs/products/speech-buddy/.
 * ----------------------------------------------------------------------------
 */

/** Age bands for Speech Buddy. Captured at consent time, never inferred. */
export const AGE_BANDS = ["3-5", "6-9", "10-12", "13-15"] as const;
export type AgeBand = (typeof AGE_BANDS)[number];

/**
 * SEL micro-skill identifiers. Stable strings — must match the SEL skill map
 * table in docs/products/speech-buddy/README.md.
 */
export const SKILL_TAGS = [
  "name_a_feeling",
  "notice_body_signal",
  "pause_before_reacting",
  "use_calm_strategy",
  "read_a_facial_cue",
  "take_others_perspective",
  "ask_open_question",
  "give_a_compliment",
  "repair_a_rupture",
  "weigh_two_options",
  "consider_consequences",
] as const;
export type SkillTag = (typeof SKILL_TAGS)[number];

/** Categories enforced by the safety filter. See safety.md. */
export const SAFETY_FLAG_CATEGORIES = [
  "self_harm",
  "abuse_disclosure",
  "romantic_sexual",
  "violence",
  "medical_advice",
  "pii",
  "jailbreak",
] as const;
export type SafetyFlagCategory = (typeof SAFETY_FLAG_CATEGORIES)[number];

export type SafetyFlagSeverity = "soft" | "hard";

export interface SafetyFlag {
  /** Correlation id for the turn this flag was raised on. */
  correlationId: string;
  category: SafetyFlagCategory;
  severity: SafetyFlagSeverity;
  /** Which side raised the flag — child input or buddy output. */
  source: "child_input" | "buddy_output";
  /**
   * Which layer of the filter fired (regex blocklist, classifier, LLM judge).
   * Logged for auditability; never includes transcript text.
   */
  layer: "regex" | "classifier" | "llm_judge";
  raisedAt: string;
}

/** Speech Buddy session state machine vertices. */
export type SpeechBuddyState =
  | "greet"
  | "pickScenario"
  | "roleplayTurn"
  | "reflect"
  | "assignQuest"
  | "farewell";

export interface SpeechBuddySession {
  id: string;
  tenantId: string;
  /** Hashed learner id when used in events; never the raw learner id in logs. */
  learnerId: string;
  ageBand: AgeBand;
  /** Per-session nickname token. The child's real name is never in prompts. */
  nicknameToken: string;
  /** Locale of the session (BCP-47). Must be a shipped locale. */
  locale: string;
  state: SpeechBuddyState;
  startedAt: string;
  endedAt?: string;
  /** Skill tags the planner is targeting this session. */
  targetedSkills: SkillTag[];
  consentRecordId: string;
}

export interface TurnEvent {
  sessionId: string;
  turnIndex: number;
  /** Who spoke this turn. */
  speaker: "child" | "buddy";
  /** Stable correlation id used by safety logs and audit trail. */
  correlationId: string;
  /** Skill evidence produced by `scoreTurn` for this turn. */
  skillEvidence: Array<{ skill: SkillTag; weight: number }>;
  /** Any safety flags raised on this turn (empty array if clean). */
  safetyFlags: SafetyFlag[];
  recordedAt: string;
}

export interface SpeechBuddySessionStartedPayload {
  sessionId: string;
  ageBand: AgeBand;
  locale: string;
  targetedSkills: SkillTag[];
}

export interface SpeechBuddySessionEndedPayload {
  sessionId: string;
  durationSeconds: number;
  turnCount: number;
  skillEvidenceTotals: Partial<Record<SkillTag, number>>;
  questAssigned?: string;
  endedReason: "completed" | "child_paused" | "child_called_grownup" | "safety_hard_flag";
}

export interface SpeechBuddySafetyFlagPayload {
  sessionId: string;
  correlationId: string;
  category: SafetyFlagCategory;
  severity: SafetyFlagSeverity;
  ageBand: AgeBand;
}

export interface SpeechBuddySkillEvidencePayload {
  sessionId: string;
  /** Hashed learner id. */
  learnerId: string;
  ageBand: AgeBand;
  skill: SkillTag;
  /** Rubric-weighted evidence value. */
  weight: number;
}

export interface SpeechBuddyQuestAssignedPayload {
  sessionId: string;
  /** Short imperative quest string, already localised. */
  quest: string;
  skill: SkillTag;
}
