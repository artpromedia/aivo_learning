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
  // ── ADR 0010 — automated IEP lifecycle ────────────────────────────────────
  // Every lifecycle transition (the timeline spine; payload carries from/to/actor/reason).
  IEP_LIFECYCLE_TRANSITIONED: "iep.lifecycle.transitioned",
  // Readiness completed for an evidence-set version — the durable trigger the
  // generation orchestrator consumes. Exactly one per (learner, evidenceSetVersion).
  IEP_EVIDENCE_READY: "iep.evidence.ready",
  // Generation attempt lifecycle (observability + failure-intervention tasks).
  IEP_GENERATION_STARTED: "iep.generation.started",
  IEP_GENERATION_SUCCEEDED: "iep.generation.succeeded",
  IEP_GENERATION_FAILED: "iep.generation.failed",
  // An AI draft version was persisted and entered team review.
  IEP_DRAFT_CREATED: "iep.draft.created",
  // Review workflow signals.
  IEP_CHANGES_REQUESTED: "iep.review.changes_requested",
  IEP_APPROVAL_RECORDED: "iep.approval.recorded",
  IEP_CONSENT_RECORDED: "iep.consent.recorded",
  // Activation (policy-gated) + supersession.
  IEP_ACTIVATED: "iep.activated",
  // Main Brain recommendation lifecycle — proposals only, never auto-apply.
  IEP_RECOMMENDATION_CREATED: "iep.recommendation.created",
  IEP_RECOMMENDATION_DECIDED: "iep.recommendation.decided",
  IEP_RECOMMENDATION_APPLIED: "iep.recommendation.applied",
  IEP_RECOMMENDATION_EXPIRED: "iep.recommendation.expired",
  // Amendment versions (from approved recommendations or team-initiated changes).
  IEP_AMENDMENT_PROPOSED: "iep.amendment.proposed",
  IEP_AMENDMENT_APPLIED: "iep.amendment.applied",
  // Learning-profile + access-plan updates driven by the apply saga.
  IEP_ACCESS_PLAN_REBUILT: "iep.access_plan.rebuilt",
  // Task + notification fan-out (consumed by the outbox delivery worker).
  IEP_TASK_CREATED: "iep.task.created",
  // COPPA consent lifecycle (compliance/consent.ts). Durable consumer forwards
  // the change to data-governance-svc's canonical consent ledger — the table
  // brain-svc's clone-job worker enforces its COPPA gate against (ADR 0014 D7).
  CONSENT_RECORDED: "compliance.consent.recorded",
  CONSENT_REVOKED: "compliance.consent.revoked",
  // ── AIVO Focus add-on + Focus Mode (docs/focus/implementation-log.md) ─────
  // Per-learner Focus add-on entitlement lifecycle. Activation/deactivation is
  // confirmed by a real rail event (Stripe webhook / Apple ASN / Play RTDN)
  // before it is published; the durable consumer projects
  // focus_addon_entitlements. Names mirror @aivo/focus-contract
  // FOCUS_DOMAIN_EVENTS — keep both in lockstep.
  FOCUS_ADDON_ACTIVATED: "focus.addon.activated",
  FOCUS_ADDON_DEACTIVATED: "focus.addon.deactivated",
  FOCUS_ADDON_LIFECYCLE_CHANGED: "focus.addon.lifecycle_changed",
  // Focus session spine (server truth for parent history + Focus Ops).
  FOCUS_SESSION_STARTED: "focus.session.started",
  FOCUS_SESSION_SETTLED: "focus.session.settled",
  // Learner-device linking lifecycle (pairing confirm / removal).
  FOCUS_DEVICE_LINKED: "focus.device.linked",
  FOCUS_DEVICE_REMOVED: "focus.device.removed",
  // Adult release rail — verified only after device ack + native verification.
  FOCUS_RELEASE_REQUESTED: "focus.release.requested",
  FOCUS_RELEASE_VERIFIED: "focus.release.verified",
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
  /** Set only when the learning activity is linked to this specific IEP goal. */
  goalId?: string;
  learnerId: string; subject: string; skill: string; before: number; after: number;
  /**
   * C03 independence channel (lesson-shell source only; absent on older events
   * and other sources): how much of the graded work behind `after` was the
   * learner's OWN. `guidedSteps` (answer narrated beforehand) and
   * `supportedSteps` (solve-together) are never independent evidence.
   */
  independentGraded?: number; independentCorrect?: number; guidedSteps?: number; supportedSteps?: number;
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

/** compliance.consent.{recorded,revoked} — a guardian consent changed locally
 * and must be mirrored to data-governance-svc's canonical ledger. */
export interface ConsentChangedPayload {
  learnerId: string;
  guardianId: string;
  granted: boolean;
  method: string;
  scope: string;
  actorId: string;
  actorRole: string;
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
  evidenceAuthority?: "participation_only" | "practice_only" | "verified_independent";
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
/** iep.evidence.ready — the readiness evaluator found the required evidence set complete. */
export interface IepEvidenceReadyPayload {
  learnerId: string;
  profileId: string;
  evidenceSetVersion: number;
  evidenceSnapshotId: string;
  snapshotHash: string;
  policyId: string;
  policyVersion: number;
  correlationId: string;
  [key: string]: unknown;
}

/** iep.lifecycle.transitioned — canonical state-machine move (ADR 0010). */
export interface IepLifecycleTransitionedPayload {
  profileId: string;
  learnerId: string;
  from: string;
  to: string;
  actorId: string;
  reason: string;
  versionId: string;
  evidenceSnapshotId: string;
  correlationId: string;
  transitionId: string;
  [key: string]: unknown;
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

/** focus.addon.{activated,deactivated,lifecycle_changed} — per-learner Focus
 *  add-on lifecycle, published ONLY after a real rail confirmation (Stripe
 *  webhook / Apple ASN / Play RTDN / enterprise contract provisioning).
 *  Consumed by the durable "focus-addon-provisioner" which maintains the
 *  focus_addon_entitlements projection. PII-safe: opaque ids only — never
 *  receipts, purchase tokens, or Stripe secrets. */
export interface FocusAddonLifecyclePayload {
  learnerId: string;
  addOnId: string;
  /** AddOnSubscriptionStatus (@aivo/focus-contract). */
  status: string;
  /** stripe | apple | google | contract (device_included never projects). */
  origin: string;
  /** Rail-unique subscription reference (replay protection key). */
  externalRef: string;
  currentPeriodEnd: string | null;
  graceExpiresAt: string | null;
  cancelAtPeriodEnd: boolean;
  catalogVersion: string;
  effectiveAt: string;
}

/** focus.session.{started,settled} — server truth for parent history + Focus
 *  Ops. Opaque refs only; never lesson content or app identities. */
export interface FocusSessionEventPayload {
  sessionId: string;
  clientOperationId: string;
  deviceId: string;
  learnerId: string;
  sessionType: string;
  verifiedCapability: string | null;
  entitlementSource: string;
  /** Present on settled: completed | released | expired | overridden. */
  outcome?: string;
  releaseReason?: string | null;
}

/** focus.device.{linked,removed} — learner-device link lifecycle. */
export interface FocusDeviceLinkPayload {
  deviceId: string;
  learnerId: string;
  actorId: string;
  /** For linked: whether this link REASSIGNED the device from another learner. */
  reassignedFromLearnerId?: string | null;
}

/** focus.release.{requested,verified} — adult release rail. `verified` fires
 *  only after device acknowledgement + platform release verification. */
export interface FocusReleaseEventPayload {
  commandId: string;
  deviceId: string;
  sessionId: string | null;
  requestedRole: string;
  state: string;
}
