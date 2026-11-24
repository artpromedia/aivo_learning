/**
 * assessment.baseline.completed — published by the SERVER-SCORED baseline
 * completion path.
 *
 * The web BFF's client-scored POST /api/learners/:id/baseline is retired
 * (410 BASELINE_ROUTE_RETIRED) and it was the only publisher of this event,
 * so the discovery-baseline completion signal now comes from where a baseline
 * actually completes: assessment-svc's finalize (baseline-finalizer.ts, shared
 * by the authenticated finalize route and the reconciliation worker) and the
 * PreK observational completion (prek-observational.ts).
 *
 * Delivery reuses the service's transactional outbox. The row is enqueued
 * INSIDE the completion transaction, so it exists iff the completion
 * committed, and its idempotency key is the session id, so a retried or
 * concurrent finalize (which replays instead of re-running) can never enqueue
 * a second one. The drain publishes it on the web event spine's own subject
 * (`aivo.events.assessment.baseline.completed`, captured by the AIVO_EVENTS
 * JetStream stream) in the spine's envelope, with a JetStream PubAck and the
 * idempotency key as the broker msgID (services/durable-events.ts), so the
 * web BFF's durable consumers receive it as they received the retired
 * route's publish:
 *
 *   - assessment-baseline-readiness (services/assessment/baselineEvents.ts):
 *     audit, clone-readiness decision trace, DECISION_TRACED, buildCloneIfReady.
 *     Reads payload learnerId, baselineId, score, total, domainScores,
 *     functioningLevel.
 *   - iep-readiness-on-baseline (services/iep/readiness.ts): reads
 *     event.subjectId or payload.learnerId.
 *   - iep-reco-on-rebaseline (services/iep/recommendations.ts): reads
 *     event.subjectId or payload.learnerId.
 *
 * The payload is the unchanged AssessmentBaselineCompletedPayload contract
 * (@aivo/events). Its fields, as the server measured them:
 *   - baselineId     the adaptive baseline session id;
 *   - score / total  correct / scored answers (skips, access barriers and SEL
 *                    tasks are never scored, so they count in neither);
 *   - domainScores   correct answers per bank subject; `{ overall: score }`
 *                    when no answer carries a subject (the retired route's
 *                    shape);
 *   - functioningLevel the learner row's access-compat level (ADR 0009 §4:
 *                    never derived from the score).
 */
import { enqueueAdaptiveEvent, type OutboxDbLike } from "@aivo/db";
import {
  EVENTS,
  subjectFor,
  type AssessmentBaselineCompletedPayload,
} from "@aivo/events";

/** The web event spine's subject for this event type. */
export const BASELINE_COMPLETED_SUBJECT = subjectFor(EVENTS.ASSESSMENT_BASELINE_COMPLETED);
/** Outbox audience: a durable publish on the spine subject. */
export const BASELINE_COMPLETED_AUDIENCE = `jetstream:${BASELINE_COMPLETED_SUBJECT}`;

/** One answer of the completed run (the adaptive engine's ItemResponse slice). */
export interface CompletedAnswer {
  itemId: string;
  correct: boolean;
  skipped?: boolean;
}

/** The bank facts a scored answer needs (subject + role). */
export interface CompletedAnswerItem {
  subjectId?: string | null;
  role?: string | null;
}

export function baselineCompletedIdempotencyKey(sessionId: string): string {
  return `assessment_baseline_completed:${sessionId}`;
}

/** Build the payload from the completed run's answers. Pure. */
export function baselineCompletedPayload(input: {
  learnerId: string;
  sessionId: string;
  answers: readonly CompletedAnswer[];
  itemFor: (itemId: string) => CompletedAnswerItem | undefined;
  functioningLevel: string | null | undefined;
}): AssessmentBaselineCompletedPayload {
  let score = 0;
  let total = 0;
  const domainScores: Record<string, number> = {};
  for (const answer of input.answers) {
    // A skip (and an access barrier, which rides as a skip) is never a wrong
    // answer, and an SEL task is never scored evidence.
    if (answer.skipped) continue;
    const item = input.itemFor(answer.itemId);
    if (item?.role === "sel_task") continue;
    const domain = item?.subjectId?.trim() || "general";
    total += 1;
    domainScores[domain] = (domainScores[domain] ?? 0) + (answer.correct ? 1 : 0);
    if (answer.correct) score += 1;
  }
  if (Object.keys(domainScores).length === 0) domainScores.overall = score;
  return {
    learnerId: input.learnerId,
    baselineId: input.sessionId,
    score,
    total,
    domainScores,
    functioningLevel: input.functioningLevel || "STANDARD",
  };
}

/**
 * Enqueue the completion event. Call with the SAME transaction handle as the
 * completion it announces. Idempotent on the session id.
 */
export async function enqueueBaselineCompleted(
  tx: OutboxDbLike,
  input: {
    tenantId: string | null;
    payload: AssessmentBaselineCompletedPayload;
  },
): Promise<{ enqueued: boolean; id?: string }> {
  return enqueueAdaptiveEvent(tx, {
    tenantId: input.tenantId,
    learnerId: input.payload.learnerId,
    eventType: EVENTS.ASSESSMENT_BASELINE_COMPLETED,
    aggregateType: "adaptive_baseline_session",
    aggregateId: input.payload.baselineId,
    payload: input.payload as unknown as Record<string, unknown>,
    sourceService: "assessment-svc",
    audience: BASELINE_COMPLETED_AUDIENCE,
    idempotencyKey: baselineCompletedIdempotencyKey(input.payload.baselineId),
  });
}
