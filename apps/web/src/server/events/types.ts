/**
 * Domain event contract (ports legacy packages/events: names + payloads). The transport
 * (events/bus.ts) is a real in-process pub/sub persisting to event_log — the spine of the
 * living IEP engine, decision traces, and analytics egress. Publish + subscribe, never poll.
 */
export const EVENTS = {
  // existing legacy signals
  MASTERY_UPDATED: "brain.mastery.updated",
  LESSON_SESSION_COMPLETED: "learner.session.completed",
  TUTOR_SESSION_COMPLETED: "tutor.session.completed",
  XP_EARNED: "engagement.xp_earned",
  LEARNER_LEVEL_CHANGED: "learner.level_changed",
  CAREGIVER_OBSERVATION_CREATED: "caregiver.observation.created",
  // added for Phase 2
  PROBE_RECORDED: "probe.recorded",
  DECISION_TRACED: "decision.traced",
  // Brain-Clone review gate (PROMPT 3): regenerate returns the clone to review (teach gate closes),
  // approve makes it teach-ready. The loop's human-gated stage-7 ("clone.updated").
  CLONE_REGENERATED: "brain.clone.regenerated",
  CLONE_APPROVED: "brain.clone.approved",
  IEP_INGESTED: "iep.ingested",
  IEP_PROPOSAL_CREATED: "iep.proposal.created",
  IEP_PROPOSAL_AGREED: "iep.proposal.agreed",
  IEP_PROPOSAL_APPLIED: "iep.proposal.applied",
  IEP_SIGNATURE_REQUESTED: "iep.signature.requested",
  IEP_SIGNATURE_SIGNED: "iep.signature.signed",
  GUARDRAIL_TRIGGERED: "guardrail.triggered",
  SAFETY_CRISIS_DETECTED: "safety.crisis.detected",
  ANALYTICS_EMITTED: "analytics.egress.emitted",
  LESSON_PUBLISHED: "lesson.published",
  SURFACE_SUBMITTED: "learner.surface.submitted",
  // PRD event chains (Wave 2/3): the canonical pipelines the spine must carry end-to-end.
  ASSESSMENT_BASELINE_COMPLETED: "assessment.baseline.completed",
  // ADR 0009 §3 — an assessor explicitly submitted their assessment (atomic
  // submitted=true + outbox enqueue). Distinct from section autosaves.
  ASSESSMENT_SUBMITTED: "assessment.submitted",
  BRAIN_CLONED: "brain.cloned",
  HOMEWORK_SESSION_COMPLETED: "homework.session.completed",
  TUTOR_ADDON_ACTIVATED: "tutor.addon.activated",
  TUTOR_ADDON_DEACTIVATED: "tutor.addon.deactivated",
  // Base consumer plan (pro/premium) purchased via the BFF checkout fallback and
  // confirmed by a real Stripe webhook. Entitlement services consume this to
  // grant the learner's plan (learner_plan_assignments); durable on the spine so
  // the grant is never a silent post-payment drop.
  BILLING_PLAN_ACTIVATED: "billing.plan.activated",
  BILLING_PLAN_DEACTIVATED: "billing.plan.deactivated",
  // Emitted when model-generated content fails the deterministic quality gate (gap C). The unsafe
  // content is NEVER served — generation falls back to grounded/canned content; this records why.
  CONTENT_QUALITY_FAILED: "content.quality.failed",
} as const;

export type EventName = (typeof EVENTS)[keyof typeof EVENTS];

export interface AivoEvent<T = Record<string, unknown>> {
  id: string;
  type: EventName;
  tenantId: string;
  subjectId: string; // learnerId when learner-scoped
  source: string;
  payload: T;
  occurredAt: Date;
}

// Representative payload shapes
export interface MasteryUpdatedPayload {
  learnerId: string; subject: string; skill: string; before: number; after: number;
}
export interface ProbeRecordedPayload {
  learnerId: string; seriesId: string; subject: string; score: number; week: number;
}
export interface DecisionTracedPayload { learnerId: string; traceId: string; subject: string; }
export interface CloneReviewedPayload { learnerId: string; approvalStatus: string; version: number; }

/** assessment.baseline.completed — discovery baseline finished; drives clone readiness + seeding. */
/** assessment.submitted — explicit final submission of a role-tagged assessment. */
export interface AssessmentSubmittedPayload {
  learnerId: string;
  assessmentId: string;
  respondentId: string;
  respondentRole: string;
  respondentRelationship: string | null;
  submissionVersion: number;
  instrumentVersion: string | null;
  [key: string]: unknown;
}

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
/** tutor.addon.activated / deactivated — add-on tutor subscription lifecycle (provision/deprovision). */
export interface TutorAddonLifecyclePayload {
  learnerId: string;
  tutorSku: string;
  tutorName: string;
  subscriptionId: string;
  tier: string;
  effectiveAt: string;
  gracePeriodEndsAt?: string | null;
}
/** billing.plan.activated / deactivated — base consumer plan (pro/premium) lifecycle from the
 *  BFF checkout fallback's webhook. Consumed by the durable "learner-plan-provisioner"
 *  (services/billing/learnerPlans.ts) which persists learner_plan_assignments. */
export interface BillingPlanLifecyclePayload {
  planId: string;
  intentId: string;
  gatewayRef: string;
  /** Learner the plan was purchased for (also mirrored on the event's subjectId). */
  learnerId?: string;
  /** Pro additional-subject selections captured at checkout (billing subject ids). */
  selectedSubjects?: string[];
  source?: string;
}
/** content.quality.failed — model output rejected by the quality gate; never includes the text/PII. */
export interface ContentQualityFailedPayload {
  learnerId?: string;
  /** Where the content came from (e.g. "tutor_turn"). */
  source: string;
  /** 0..1 quality score that fell below threshold. */
  score: number;
  /** The failing dimensions (e.g. "pii", "placeholder", "readability") — no raw text. */
  dimensions: string[];
}
