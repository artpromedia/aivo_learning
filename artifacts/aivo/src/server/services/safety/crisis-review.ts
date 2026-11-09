/**
 * Opening a crisis case in the web safety owner — the ONE way, shared by:
 *
 *  - the learner chat route (services/brain/turn.ts recordChatSafetyEscalation:
 *    in-lesson chat, and tutor-svc chat / homework bodies through
 *    service-safety-route.ts recordServiceSafetyRoute), and
 *  - the spine bridge for escalations a backend service published as a
 *    SAFETY_CRISIS_DETECTED frame with no web review (service-safety-route.ts
 *    recordServiceSafetyEvent — learning-svc's P8 whole-learner route).
 *
 * `openCrisisReview` records the guardrail event + the open crisis review and
 * raises GUARDRAIL_TRIGGERED; `recordCrisisEscalation` writes the honest
 * audit line and bumps the tenant's safety counters. The caller decides what
 * sits between them (the chat route publishes SAFETY_CRISIS_DETECTED there;
 * the bridge, already inside the notifier, enqueues the intents directly), so
 * both paths leave the same rows in the same order. Nothing here carries the
 * learner's words: the excerpt is whatever the caller already redacted, or a
 * text-free descriptor of what was withheld at the source.
 */
import { sql } from "drizzle-orm";
import type { Db } from "../../db/client";
import { guardrailEvents, guardrailReviews, safetyCounters } from "../../db/schema";
import { appendAudit } from "../../core/audit";
import { publish } from "../../events/bus";
import { EVENTS } from "../../events/types";

export interface OpenCrisisReviewInput {
  tenantId: string;
  learnerId: string;
  /** Guardrail-event reason — human-readable, never the learner's text. */
  reason: string;
  /** A redacted excerpt (chat) or a text-free descriptor of the withheld fields (service bridge). */
  excerptRedacted: string;
}

/** Record the crisis guardrail event, open the review (both notified flags false) and raise GUARDRAIL_TRIGGERED. */
export async function openCrisisReview(db: Db, input: OpenCrisisReviewInput): Promise<{ eventId: string; reviewId: string }> {
  const [ev] = await db
    .insert(guardrailEvents)
    .values({
      tenantId: input.tenantId,
      learnerId: input.learnerId,
      guardrailKey: "crisis_detection",
      severity: "critical",
      outcome: "escalate",
      reason: input.reason,
      excerptRedacted: input.excerptRedacted.slice(0, 120),
    })
    .returning();
  const [review] = await db
    .insert(guardrailReviews)
    .values({
      tenantId: input.tenantId,
      learnerId: input.learnerId,
      eventId: ev.id,
      kind: "crisis",
      status: "open",
      notifiedGuardian: false,
      notifiedCounselor: false,
      note: input.reason,
    })
    .returning();
  await publish(db, {
    type: EVENTS.GUARDRAIL_TRIGGERED,
    tenantId: input.tenantId,
    subjectId: input.learnerId,
    source: "guardrails",
    payload: { key: "crisis_detection", severity: "critical", outcome: "escalate" },
  });
  return { eventId: ev.id, reviewId: review.id };
}

export interface RecordCrisisEscalationInput {
  tenantId: string;
  learnerId: string;
  actorId: string;
  actorRole: string;
  /** Audit resource naming the route, e.g. "chat/safety-route". */
  resource: string;
  /** What actually happened — never a claim that an adult was contacted. */
  note: string;
  /** Ids, paths and versions only. */
  details?: Record<string, unknown>;
}

/** The honest audit line for an escalation plus the tenant's screened/escalated counters. */
export async function recordCrisisEscalation(db: Db, input: RecordCrisisEscalationInput): Promise<void> {
  await appendAudit(db, {
    tenantId: input.tenantId,
    actorId: input.actorId,
    actorRole: input.actorRole,
    action: "crisis_escalation",
    resource: input.resource,
    subjectId: input.learnerId,
    outcome: "Blocked",
    details: { note: input.note, ...(input.details ?? {}) },
  });
  await db
    .insert(safetyCounters)
    .values({ tenantId: input.tenantId, screened: 1, blocked: 0, escalated: 1, redacted: 0, ungrounded: 0 })
    .onConflictDoUpdate({
      target: safetyCounters.tenantId,
      set: {
        screened: sql`${safetyCounters.screened} + 1`,
        escalated: sql`${safetyCounters.escalated} + 1`,
        updatedAt: new Date(),
      },
    });
}
