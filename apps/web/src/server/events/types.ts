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
