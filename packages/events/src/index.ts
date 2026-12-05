export * from "./envelope.js";
export * from "./learning-events.js";
export * from "./problem-session-events.js";
export * from "./scratch-pad-events.js";
export * from "./language-events.js";
export * from "./support-events.js";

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
  // Care-Team Baseline Readiness (ADR 0014): relationship lifecycle,
  // canonical assessment evidence, requirement policy and readiness gates.
  // family-svc publishes relationship.*; assessment-svc publishes
  // assessment.* / baseline.*; brain-svc + BFFs consume.
  RELATIONSHIP_INVITED: "relationship.invited",
  RELATIONSHIP_ACCEPTED: "relationship.accepted",
  RELATIONSHIP_DECLINED: "relationship.declined",
  RELATIONSHIP_EXPIRED: "relationship.expired",
  RELATIONSHIP_SUSPENDED: "relationship.suspended",
  RELATIONSHIP_REACTIVATED: "relationship.reactivated",
  RELATIONSHIP_REVOKED: "relationship.revoked",
  ASSESSMENT_DRAFT_SAVED: "assessment.draft_saved",
  ASSESSMENT_SUBMITTED: "assessment.submitted",
  ASSESSMENT_SYNC_PENDING: "assessment.sync_pending",
  ASSESSMENT_SYNC_FAILED: "assessment.sync_failed",
  ASSESSMENT_CANONICAL_COMPLETED: "assessment.canonical_completed",
  ASSESSMENT_INVALIDATED: "assessment.invalidated",
  BASELINE_REQUIREMENTS_CHANGED: "baseline.requirements_changed",
  BASELINE_READINESS_CHANGED: "baseline.readiness_changed",
  BASELINE_STARTED: "baseline.started",
  BASELINE_FINALIZED: "baseline.finalized",
  // Honest content-source labels (ADR 0014): EVERY assessment-item and
  // lesson-script serve emits its source mode — fallbacks are evented with
  // reasons, never silent.
  ASSESSMENT_ITEM_SOURCE_SERVED: "assessment.item.source_served",
  LESSON_SOURCE_SERVED: "lesson.source_served",
  // B04 (frontend audit F06): a (learner, tutor, objective) cell's readiness
  // moved to `ready` — learning-svc produces it when a preparation record is
  // fulfilled; comms-svc matches it against lesson_readiness_subscriptions.
  LESSON_READINESS_AVAILABLE: "lesson.readiness_available",
  // AIVO Focus add-on + Focus Mode. billing-svc publishes focus.addon.* after
  // a real rail event (Stripe webhook / Apple ASN / Play RTDN); the web BFF
  // device domain publishes focus.session.* / focus.device.* /
  // focus.release.*. Names mirror @aivo/focus-contract FOCUS_DOMAIN_EVENTS.
  FOCUS_ADDON_ACTIVATED: "focus.addon.activated",
  FOCUS_ADDON_DEACTIVATED: "focus.addon.deactivated",
  FOCUS_ADDON_LIFECYCLE_CHANGED: "focus.addon.lifecycle_changed",
  FOCUS_SESSION_STARTED: "focus.session.started",
  FOCUS_SESSION_SETTLED: "focus.session.settled",
  FOCUS_DEVICE_LINKED: "focus.device.linked",
  FOCUS_DEVICE_REMOVED: "focus.device.removed",
  FOCUS_RELEASE_REQUESTED: "focus.release.requested",
  FOCUS_RELEASE_VERIFIED: "focus.release.verified",
  // Classroom Sync & Instructional Continuity (ADR 0044). integration-svc
  // emits these AFTER committed upserts via its transactional outbox;
  // consumers must be replay-safe (dedupe on idempotencyKeyFor).
  EXTERNAL_COURSE_DISCOVERED: "external.course.discovered",
  EXTERNAL_COURSE_MAPPED: "external.course.mapped",
  EXTERNAL_CLASSWORK_UPSERTED: "external.classwork.upserted",
  EXTERNAL_CLASSWORK_DELETED: "external.classwork.deleted",
  EXTERNAL_SUBMISSION_UPDATED: "external.submission.updated",
  EXTERNAL_ALIGNMENT_REVIEWED: "external.alignment.reviewed",
  LEARNER_INSTRUCTIONAL_QUEUE_REBUILT: "learner.instructional_queue.rebuilt",
  INTEGRATION_REAUTH_REQUIRED: "integration.reauth_required",
  INTEGRATION_SYNC_DEGRADED: "integration.sync_degraded",
  // Decision-plane events (GL-X-3 — the adaptive intelligence engine's own
  // vocabulary; producers land as the corresponding workstreams wire them).
  NEXT_ACTION_DECIDED: "learning.next_action.decided",
  POLICY_OUTCOME_RECORDED: "learning.policy_outcome.recorded",
  ACCESS_BARRIER_RECORDED: "assessment.access_barrier.recorded",
  BRAIN_REBUILT_NEW_EVIDENCE: "brain.rebuilt.new_evidence",
  MODEL_DEPLOYMENT_ACTIVATED: "model.deployment.activated",
  TUTOR_CAPABILITY_PACK_PUBLISHED: "tutor.capability_pack.published",
  CURRICULUM_VERSION_PUBLISHED: "curriculum.version.published",
  // Curriculum publication → pacing orchestration (syllabus-sync WS9).
  // Emitted from INSIDE the atomic publication transaction via the
  // adaptive outbox; the pacing worker consumes them idempotently to
  // create/rebase learner pacing plans. Payload = ids + dates only.
  CURRICULUM_ASSIGNMENT_PUBLISHED: "curriculum.assignment.published",
  CURRICULUM_ASSIGNMENT_SCHEDULED: "curriculum.assignment.scheduled",
  CURRICULUM_ASSIGNMENT_SUPERSEDED: "curriculum.assignment.superseded",
  CURRICULUM_ASSIGNMENT_ENDED: "curriculum.assignment.ended",
  ACADEMIC_CALENDAR_PUBLISHED: "academic_calendar.published",
  ACADEMIC_CALENDAR_CHANGED: "academic_calendar.changed",
  EXTERNAL_COURSE_CURRICULUM_CHANGED: "external_course.curriculum_changed",
  // Holiday-learning domain (syllabus-sync WS10).
  HOLIDAY_PLAN_APPROVED: "holiday.plan.approved",
  HOLIDAY_PLAN_ACTIVATED: "holiday.plan.activated",
  HOLIDAY_PLAN_REPLANNED: "holiday.plan.replanned",
  HOLIDAY_ITEM_COMPLETED: "holiday.item.completed",
  // Canonical IEP platform (iep-svc — the SOLE writer of the IEP legal
  // record; docs/iep-platform/CANONICAL_OWNERSHIP.md). iep-svc publishes
  // these AFTER committed writes via its transactional outbox
  // (sped_outbox); consumers must be replay-safe (dedupe on event id via
  // sped_event_consumers). The legacy iep.uploaded/iep.parsed names above
  // remain for the web Living IEP ingestion flow during migration.
  IEP_PLAN_CREATED: "iep.plan.created",
  IEP_LIFECYCLE_TRANSITIONED: "iep.lifecycle.transitioned",
  IEP_VERSION_CREATED: "iep.version.created",
  IEP_VERSION_ACTIVATED: "iep.version.activated",
  IEP_VERSION_SUPERSEDED: "iep.version.superseded",
  IEP_EVIDENCE_SNAPSHOT_CREATED: "iep.evidence_snapshot.created",
  IEP_GOAL_OBSERVATION_RECORDED: "iep.goal_observation.recorded",
  IEP_GOAL_OBSERVATION_CORRECTED: "iep.goal_observation.corrected",
  IEP_GOAL_PROGRESS_COMPUTED: "iep.goal_progress.computed",
  IEP_PROGRESS_REPORT_RELEASED: "iep.progress_report.released",
  IEP_RECOMMENDATION_CREATED: "iep.recommendation.created",
  IEP_RECOMMENDATION_DECIDED: "iep.recommendation.decided",
  IEP_RECOMMENDATION_EXPIRED: "iep.recommendation.expired",
  IEP_AMENDMENT_APPLIED: "iep.amendment.applied",
  IEP_MEETING_SCHEDULED: "iep.meeting.scheduled",
  IEP_MEETING_HELD: "iep.meeting.held",
  IEP_NOTICE_ISSUED: "iep.notice.issued",
  IEP_PWN_ISSUED: "iep.pwn.issued",
  IEP_CONSENT_DECIDED: "iep.consent.decided",
  IEP_SIGNATURE_CAPTURED: "iep.signature.captured",
  IEP_SIGNATURE_INVALIDATED: "iep.signature.invalidated",
  IEP_SERVICE_SESSION_LOGGED: "iep.service_session.logged",
  IEP_SERVICE_SESSION_MISSED: "iep.service_session.missed",
  IEP_IMPLEMENTATION_ACKNOWLEDGED: "iep.implementation.acknowledged",
  IEP_TASK_CREATED: "iep.task.created",
  IEP_TIMELINE_DEADLINE_AT_RISK: "iep.timeline.deadline_at_risk",
  IEP_COMPLIANCE_PACK_ACTIVATED: "iep.compliance_pack.activated",
  IEP_MIGRATION_RUN_COMPLETED: "iep.migration_run.completed",
  IEP_AGENT_TURN_COMPLETED: "iep.agent_turn.completed",
  IEP_AGENT_REFUSAL_RECORDED: "iep.agent_refusal.recorded",
  // Language preference authority (WS1). identity-svc publishes the user and
  // organization events after a committed write; family-svc publishes the learner
  // event once per learner a cascade or a per-learner write actually changed.
  // Payloads carry ids, scope names and BCP-47 base codes ONLY — never a learner's
  // name, a message body, or any other free text (see LanguagePreferencesUpdated).
  USER_LANGUAGE_PREFERENCES_UPDATED: "user.language_preferences.updated",
  LEARNER_LANGUAGE_CONTEXT_UPDATED: "learner.language_context.updated",
  ORGANIZATION_LANGUAGE_POLICY_UPDATED: "organization.language_policy.updated",
  // Day-One adaptive intelligence contracts (V1.4 — Workstreams 1/3/4/8).
  // Payloads are the @aivo/aivo-intelligence-contracts V1.4 shapes
  // (LearnerInteractionEventV2, LearnerSkillMemoryState,
  // LearnerMisconceptionHypothesis, GroundingReceipt); producers land as the
  // corresponding workstreams wire them (same discipline as the
  // decision-plane names above). Emission is post-commit via each producer's
  // transactional outbox; consumers dedupe on idempotencyKeyFor.
  LEARNER_INTERACTION_RECORDED: "learning.interaction.recorded",
  SKILL_MEMORY_STATE_UPDATED: "learning.skill_memory.updated",
  REVIEW_SCHEDULED: "learning.review.scheduled",
  REVIEW_COMPLETED: "learning.review.completed",
  MISCONCEPTION_HYPOTHESIS_UPDATED: "learning.misconception_hypothesis.updated",
  GROUNDING_RECEIPT_RECORDED: "content.grounding_receipt.recorded",
  // Learner support (special-needs fix, Phase 0). Payloads are in
  // ./support-events.ts and carry ids, closed codes and timestamps ONLY:
  // never a name, a diagnosis, IEP text or a child's own words. Producers
  // land as their tasks wire them (assessment-svc, iep-svc, family-svc,
  // comms-svc, learning-svc); emission is post-commit via each producer's
  // transactional outbox, and consumers dedupe on idempotencyKeyFor.
  LEARNER_SUPPORT_PROFILE_UPDATED: "learner.support_profile.updated",
  IEP_PLAN_ACCOMMODATIONS_CHANGED: "iep.plan.accommodations_changed",
  LEARNER_ADULT_ALERT_RAISED: "learner.adult_alert.raised",
  LEARNER_TRIAL_RECORDED: "learner.trial.recorded",
  LEARNER_CONTENT_EXCLUSION_CHANGED: "learner.content_exclusion.changed",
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

/**
 * Explicit goal/skill-graph linkage an evidence producer may attach to a
 * canonical evidence event (IMPLEMENTATION_REPORT.md follow-up #5). Additive
 * and OPTIONAL on every payload it appears on: a producer with no explicit
 * skill identity omits the field entirely (never guesses one), and iep-svc's
 * evidence consumer treats an absent `goalLinks` exactly as it does today —
 * the event lands as unlinked evidence with a human-assignable task, never a
 * silently-dropped signal. `skillRefs` mirrors `@aivo/iep-contracts`'
 * `IepGoal.skillRefs` shape (`{ skillGraphId, skillId }`) so a populated
 * value resolves against the SAME skill graph identity the canonical IEP
 * goal itself carries — substring/name matching on subject or domain text is
 * NEVER an acceptable source for this field (rule B,
 * `scripts/check-iep-canonical-plane.mjs`).
 */
export interface GoalSkillLinks {
  /** Canonical `sped_goals.id` when the producing context is bound to one exact goal. */
  goalId?: string;
  /** Explicit skill-graph identities the evidence was produced against. */
  skillRefs?: { skillGraphId: string; skillId: string }[];
}

export interface MasteryUpdatedPayload {
  learnerId: string;
  subject: string;
  skill: string;
  previousScore: number;
  newScore: number;
  source: string;
  /** Explicit goal/skill-graph linkage — see {@link GoalSkillLinks}. Absent when unknown. */
  goalLinks?: GoalSkillLinks;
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
  /**
   * BH05 / HW-04 evidence boundary:
   * - "participation_only": legacy/self-reported homework completion (never mutates mastery)
   * - "practice_only": server-checked guided/assisted original homework (never mutates mastery)
   * - "verified_independent": fresh server-verified independent target check
   */
  evidenceAuthority?: "participation_only" | "practice_only" | "verified_independent";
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

// ── Care-Team Baseline Readiness payloads (ADR 0014) ───────────────────────

/** relationship.* lifecycle payload — PII-safe (ids only, no emails/names). */
export interface RelationshipLifecyclePayload {
  learnerId: string;
  /** Relationship row id in learner_parents/teachers/caregivers/therapists. */
  relationshipId: string;
  role: "parent" | "caregiver" | "teacher" | "therapist";
  /** Adult user id when bound to an account. */
  userId?: string | null;
  /** parent_suspended | parent_removed | plan_downgrade | invite_expired | … */
  reason?: string;
}

/** assessment.* canonical-evidence payload. */
export interface AssessmentEvidencePayload {
  learnerId: string;
  /** parent_assessments | teacher_assessments | therapist_assessments */
  canonicalSourceType: string;
  canonicalSourceId: string;
  respondentUserId?: string | null;
  respondentRole: "parent" | "caregiver" | "teacher" | "therapist";
  relationshipId?: string | null;
  instrumentVersion?: string | null;
  /** Whether the submission met the requirement-grade completeness contract. */
  requirementGrade: boolean;
  /** Explicit goal/skill-graph linkage — see {@link GoalSkillLinks}. Absent when unknown. */
  goalLinks?: GoalSkillLinks;
}

/**
 * Machine blocker codes carried in `baseline.readiness_changed`'s
 * `blockerCodes` (PII-safe; the full vocabulary the UI localises). This is
 * THE producer contract: assessment-svc's readiness resolver emits exactly
 * these values, and consumers (comms-svc notification routing, BFF
 * projections) match against this export — never a hand-maintained copy.
 */
export const BASELINE_READINESS_BLOCKER_CODES = {
  notInvited: "required_member_not_invited",
  invitePending: "required_invite_pending",
  assessmentIncomplete: "required_assessment_incomplete",
  declined: "required_member_declined",
  inviteExpired: "required_invite_expired",
  suspended: "required_relationship_suspended",
  revoked: "required_relationship_revoked",
  documentMissing: "required_document_missing",
  /** COPPA: no active guardian consent for the learner (BD-1 item 2). */
  guardianConsent: "required_guardian_consent",
} as const;

export type BaselineReadinessBlockerCode =
  (typeof BASELINE_READINESS_BLOCKER_CODES)[keyof typeof BASELINE_READINESS_BLOCKER_CODES];

/**
 * The blocker-code family that means the PARENT has a decision to make
 * (replace / re-invite / waive a member) — comms turns these into the
 * "needs your decision" notification. Exact codes, matched by equality.
 */
export const BASELINE_READINESS_DECISION_CODES: readonly BaselineReadinessBlockerCode[] = [
  BASELINE_READINESS_BLOCKER_CODES.declined,
  BASELINE_READINESS_BLOCKER_CODES.inviteExpired,
  BASELINE_READINESS_BLOCKER_CODES.suspended,
  BASELINE_READINESS_BLOCKER_CODES.revoked,
];

/** baseline.requirements_changed / baseline.readiness_changed payload. */
export interface BaselineReadinessChangedPayload {
  learnerId: string;
  requirementSetId: string;
  requirementSetVersion: number;
  policyHash: string;
  canStart: boolean;
  canFinalize: boolean;
  /** Structured blocker codes only — never narratives or member names. */
  blockerCodes: string[];
  readinessSnapshotId?: string | null;
}

/** B04: lesson.readiness_available payload — ids and codes only, no PII. */
export interface LessonReadinessAvailablePayload {
  learnerId: string;
  tutorSlug: string;
  objectiveId: string | null;
  grade: string | null;
  locale: string | null;
  /** The readiness etag the transition produced (client cache invalidation). */
  readinessEtag: string | null;
}

/** baseline.started / baseline.finalized payload. */
export interface BaselineLifecyclePayload {
  learnerId: string;
  sessionId: string;
  requirementSetId?: string | null;
  requirementSetVersion?: number | null;
  policyHash?: string | null;
  readinessSnapshotId?: string | null;
}

/**
 * assessment.item.source_served / lesson.source_served payload — the honest
 * content-source event every serve MUST emit (no silent fallback).
 */
/**
 * Curriculum publication lifecycle (syllabus-sync WS9). Ids + dates only —
 * never unit/objective text. One event per affected assignment row, written
 * in the SAME transaction as the assignment mutation (adaptive outbox), so
 * the pacing worker can never observe a published state without its event.
 */
export interface CurriculumAssignmentEventPayload {
  assignmentId: string;
  curriculumVersionId: string;
  tenantId: string | null;
  scopeType: "DISTRICT" | "SCHOOL" | "CLASSROOM" | "LEARNER";
  scopeId: string;
  subject: string;
  gradeLevel?: string | null;
  effectiveFrom: string;
  effectiveTo?: string | null;
  /** teacher | district | platform — explicit authority identity. */
  authorityLevel: string;
  /** For superseded/ended events: the assignment that replaced this one. */
  supersededByAssignmentId?: string | null;
  endedReason?: string | null;
}

export interface AcademicCalendarEventPayload {
  calendarId: string;
  tenantId: string | null;
  scopeType: "DISTRICT" | "SCHOOL" | "CLASSROOM" | "LEARNER";
  scopeId: string;
  timezone: string;
  academicYear?: string | null;
  /** Version of the calendar row that changed (append-only lineage). */
  calendarVersion?: number | null;
}

export interface ExternalCourseCurriculumChangedPayload {
  connectionId: string;
  externalCourseId: string;
  tenantId: string | null;
  /** The NEEDS_REVIEW canonical draft version produced by convergence. */
  draftVersionId?: string | null;
  syncRunId?: string | null;
}

export interface HolidayPlanEventPayload {
  planId: string;
  learnerId: string;
  tenantId: string | null;
  planVersion: number;
  breakId?: string | null;
  itemId?: string | null;
}

export interface ContentSourceServedPayload {
  learnerId: string;
  sessionId: string;
  /** llm_generated | reviewed_bank | reviewed_bank_fallback | observational
   *  (items) · generated | generated_reviewed | authored | authored_fallback
   *  (lessons). */
  sourceMode: string;
  /** Set iff a fallback served — the reason is mandatory, never silent. */
  fallbackReason?: string | null;
  model?: string | null;
  promptVersion?: string | null;
  contentHash?: string | null;
}
