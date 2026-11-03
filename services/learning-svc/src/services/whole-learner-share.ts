/**
 * BH-04 — P8 whole-learner share consent → adult delivery.
 *
 * A learner's "share with an adult" tick (HAR-CHECK, VIG-FEEL, HAR-GOAL,
 * MUSE-CRIT) is INTENT, never delivery. The answer route records ONE durable
 * request per attempt key (whole_learner_share_requests, deduplicated on
 * replay) and the outbox row that delivers it, in the attempt's own
 * transaction. The drain worker then:
 *
 *   1. resolves the adults authorized for the learner with the SAME
 *      learner-read authority the platform uses everywhere
 *      (resolveLearnerAccess → an active guardian: learners.parent_id, an
 *      ACCEPTED/ACTIVE co-parent seat, an ACCEPTED guardian grant) — never a
 *      bare parent_id read, never a pending or revoked seat;
 *   2. posts the in-app notice to comms-svc's idempotent
 *      /api/comms/internal/in-app-notify through the x-internal-key envelope
 *      learning-svc's comms deliveries already use (B04), one eventKey per
 *      (request, adult) so a redelivery never creates a second notice;
 *   3. moves the request pending → retrying/failed → delivered, audited.
 *
 * Nothing learner-visible claims the share before `delivered`; nothing is
 * adult-visible at all when the learner did not tick the box (mandatory
 * safeguarding, BH-03, is a separate path). The notice names the learner
 * and links to their page — it never carries the learner's words; the
 * adult reads the same safety-redacted copy the attempt persisted.
 *
 * Health and SEL content stays OFF; this enables nothing.
 */
import { and, eq, inArray } from "drizzle-orm";
import {
  appendAudit,
  auditEvents,
  enqueueAdaptiveEvent,
  learnerAccessGrants,
  learnerParents,
  learners,
  resolveLearnerAccess,
  users,
  wholeLearnerShareRequests,
  type OutboxDeliveryResult,
  type OutboxDeliveryRow,
  type WholeLearnerShareState,
} from "@aivo/db";
import { deliverLearningOutboxRow } from "./mastery-signal-emitter.js";

export const WHOLE_LEARNER_SHARE_EVENT_TYPE = "learning.whole_learner.share_requested";
export const WHOLE_LEARNER_SHARE_AUDIENCE = "comms-svc";
export const WHOLE_LEARNER_SHARE_TARGET_PATH = "/api/comms/internal/in-app-notify";
export const WHOLE_LEARNER_SHARE_CATEGORY = "learner_sharing";
export const WHOLE_LEARNER_SHARE_TEMPLATE = "whole_learner_reflection_shared";
/** Mirrors the outbox row's maxAttempts so `failed` lands exactly when the outbox dead-letters. */
export const WHOLE_LEARNER_SHARE_MAX_ATTEMPTS = 8;

export const wholeLearnerShareIdempotencyKey = (requestId: string): string => `wl-share:${requestId}`;
export const wholeLearnerShareEventKey = (requestId: string, adultUserId: string): string => `wl-share:${requestId}:${adultUserId}`;

export interface WholeLearnerShareReceipt {
  requestId: string;
  state: WholeLearnerShareState;
  /** False when the attempt key already held a request (a replay). */
  created: boolean;
}

/**
 * Record the share request + its delivery outbox row inside the answer
 * transaction. Idempotent on (session, step, attempt key): a replay returns
 * the existing request and enqueues nothing.
 */
export async function requestWholeLearnerShare(
  tx: any,
  input: {
    tenantId: string;
    learnerId: string;
    sessionId: string;
    stepId: string;
    attemptKey: string;
    schema: string;
    responseId: string | null;
    /** The learner-chosen content exactly as persisted (already safety-redacted). */
    summary: Record<string, unknown>;
    redactedPaths: readonly string[];
  },
): Promise<WholeLearnerShareReceipt> {
  const inserted = await tx
    .insert(wholeLearnerShareRequests)
    .values({
      tenantId: input.tenantId,
      learnerId: input.learnerId,
      lessonSessionId: input.sessionId,
      stepId: input.stepId,
      attemptKey: input.attemptKey,
      schema: input.schema,
      responseId: input.responseId,
      state: "pending",
      summary: input.summary,
      redactedPaths: [...input.redactedPaths],
    })
    .onConflictDoNothing({
      target: [wholeLearnerShareRequests.lessonSessionId, wholeLearnerShareRequests.stepId, wholeLearnerShareRequests.attemptKey],
    })
    .returning({ id: wholeLearnerShareRequests.id, state: wholeLearnerShareRequests.state });
  let row = inserted[0] as { id: string; state: string } | undefined;
  let created = true;
  if (!row) {
    created = false;
    [row] = await tx
      .select({ id: wholeLearnerShareRequests.id, state: wholeLearnerShareRequests.state })
      .from(wholeLearnerShareRequests)
      .where(and(
        eq(wholeLearnerShareRequests.lessonSessionId, input.sessionId),
        eq(wholeLearnerShareRequests.stepId, input.stepId),
        eq(wholeLearnerShareRequests.attemptKey, input.attemptKey),
      ))
      .limit(1);
    if (!row) throw new Error("whole_learner_share_request_missing");
  }
  if (created) {
    await enqueueAdaptiveEvent(tx, {
      tenantId: input.tenantId,
      learnerId: input.learnerId,
      eventType: WHOLE_LEARNER_SHARE_EVENT_TYPE,
      aggregateType: "whole_learner_share_request",
      aggregateId: row.id,
      // Identity only — the content stays on the request row.
      payload: { requestId: row.id, learnerId: input.learnerId, sessionId: input.sessionId, stepId: input.stepId, schema: input.schema },
      sourceService: "learning-svc",
      audience: WHOLE_LEARNER_SHARE_AUDIENCE,
      targetPath: WHOLE_LEARNER_SHARE_TARGET_PATH,
      idempotencyKey: wholeLearnerShareIdempotencyKey(row.id),
      maxAttempts: WHOLE_LEARNER_SHARE_MAX_ATTEMPTS,
    });
  }
  return { requestId: row.id, state: row.state as WholeLearnerShareState, created };
}

/**
 * The adults a share may reach: every candidate guardian relationship,
 * confirmed one by one through the shared learner-access resolver (the same
 * decision requireLearnerAccess makes on an adult's own read). Sorted for a
 * deterministic delivery order.
 */
export async function resolveAuthorizedAdults(db: any, input: { learnerId: string }): Promise<string[]> {
  const [learner] = await db
    .select({ parentId: learners.parentId, tenantId: learners.tenantId })
    .from(learners)
    .where(eq(learners.id, input.learnerId))
    .limit(1);
  if (!learner) return [];
  const candidates = new Set<string>();
  if (learner.parentId) candidates.add(learner.parentId);
  const seats = await db
    .select({ userId: learnerParents.userId })
    .from(learnerParents)
    .where(and(eq(learnerParents.learnerId, input.learnerId), inArray(learnerParents.status, ["ACCEPTED", "ACTIVE"])));
  for (const seat of seats as Array<{ userId: string | null }>) if (seat.userId) candidates.add(seat.userId);
  const grants = await db
    .select({ userId: learnerAccessGrants.userId })
    .from(learnerAccessGrants)
    .where(and(
      eq(learnerAccessGrants.learnerId, input.learnerId),
      eq(learnerAccessGrants.relationship, "guardian"),
      eq(learnerAccessGrants.status, "ACCEPTED"),
    ));
  for (const grant of grants as Array<{ userId: string }>) candidates.add(grant.userId);

  if (candidates.size === 0) return [];
  // Each candidate is judged as the resolver would judge their OWN request:
  // with their own tenant (a parent_id pointing outside the learner's tenant
  // is cross_tenant_denied, exactly as their read would be).
  const accounts = await db
    .select({ id: users.id, tenantId: users.tenantId })
    .from(users)
    .where(inArray(users.id, [...candidates]));
  const adults: string[] = [];
  for (const account of accounts as Array<{ id: string; tenantId: string | null }>) {
    const decision = await resolveLearnerAccess(db as never, {
      actorId: account.id,
      actorRole: "parent",
      actorTenantId: account.tenantId ?? undefined,
      learnerId: input.learnerId,
    });
    if (decision.allow && decision.relationships.includes("guardian")) adults.push(account.id);
  }
  return adults.sort();
}

async function auditShare(
  db: any,
  request: { id: string; tenantId: string; learnerId: string; lessonSessionId: string; stepId: string; schema: string },
  eventType: "WHOLE_LEARNER_SHARE_DELIVERED" | "WHOLE_LEARNER_SHARE_FAILED",
  details: Record<string, unknown>,
): Promise<void> {
  try {
    await appendAudit(db, "audit_events", auditEvents, {
      tenantId: request.tenantId,
      userId: null,
      onBehalfOfId: null,
      eventType,
      resourceType: "whole_learner_share_request",
      resourceId: request.id,
      details: { learnerId: request.learnerId, sessionId: request.lessonSessionId, stepId: request.stepId, schema: request.schema, ...details },
      ipAddress: null,
      userAgent: null,
    });
  } catch {
    /* the request row carries the state; audit is best-effort here, as in emitLessonAudit */
  }
}

/**
 * Drain-worker delivery of one share request. Every outcome moves the
 * request row: a transient comms failure → `retrying` (the outbox retries
 * with backoff; `failed` when the outbox's attempts are exhausted), no adult
 * with read authority → `failed` (dead letter, never retried), every notice
 * accepted → `delivered`. A redelivery after `delivered` is a no-op.
 */
export async function deliverWholeLearnerShareRow(db: any, row: OutboxDeliveryRow): Promise<OutboxDeliveryResult> {
  const requestId = typeof row.payload.requestId === "string" ? row.payload.requestId : null;
  if (!requestId) return { ok: false, error: "share_request_id_missing", retryable: false };
  const [request] = await db
    .select()
    .from(wholeLearnerShareRequests)
    .where(eq(wholeLearnerShareRequests.id, requestId))
    .limit(1);
  if (!request) return { ok: false, error: "share_request_missing", retryable: false };
  if (request.state === "delivered") return { ok: true };

  const now = new Date();
  const attempts = request.attempts + 1;
  const mark = async (patch: Record<string, unknown>) => {
    await db
      .update(wholeLearnerShareRequests)
      .set({ ...patch, attempts, lastAttemptAt: now, updatedAt: now })
      .where(eq(wholeLearnerShareRequests.id, request.id));
  };

  const adults = await resolveAuthorizedAdults(db, { learnerId: request.learnerId });
  if (adults.length === 0) {
    await mark({ state: "failed", lastError: "no_authorized_adult" });
    await auditShare(db, request, "WHOLE_LEARNER_SHARE_FAILED", { reason: "no_authorized_adult", attempts });
    return { ok: false, error: "no_authorized_adult", retryable: false };
  }

  const commsUrl = process.env.COMMS_SVC_URL;
  const key = process.env.INTERNAL_SERVICE_KEY ?? process.env.INTERNAL_SERVICE_TOKEN;
  const exhausted = row.attempts + 1 >= WHOLE_LEARNER_SHARE_MAX_ATTEMPTS;
  const retryLater = async (error: string, deliveredTo: string[]): Promise<OutboxDeliveryResult> => {
    await mark({ state: exhausted ? "failed" : "retrying", lastError: error, deliveredTo });
    if (exhausted) await auditShare(db, request, "WHOLE_LEARNER_SHARE_FAILED", { reason: error, attempts });
    return { ok: false, error, retryable: true };
  };
  if (!commsUrl) return retryLater("comms_svc_url_unset", request.deliveredTo);
  if (!key) return retryLater("internal_service_key_unset", request.deliveredTo);

  const delivered = new Set<string>(request.deliveredTo);
  for (const adultId of adults) {
    if (delivered.has(adultId)) continue;
    try {
      const res = await fetch(`${commsUrl}${WHOLE_LEARNER_SHARE_TARGET_PATH}`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-internal-key": key },
        body: JSON.stringify({
          parentId: adultId,
          learnerId: request.learnerId,
          category: WHOLE_LEARNER_SHARE_CATEGORY,
          template: WHOLE_LEARNER_SHARE_TEMPLATE,
          title: "Your learner shared a reflection with you",
          body: "They chose to share it from their lesson. Open their page to read it together.",
          link: `/parent/learners/${request.learnerId}#reflections`,
          eventKey: wholeLearnerShareEventKey(request.id, adultId),
        }),
      });
      if (!res.ok) return retryLater(`comms_http_${res.status}`, [...delivered]);
      delivered.add(adultId);
    } catch (err) {
      return retryLater(err instanceof Error ? err.message : String(err), [...delivered]);
    }
  }
  await mark({ state: "delivered", lastError: null, deliveredTo: [...delivered], deliveredAt: now });
  await auditShare(db, request, "WHOLE_LEARNER_SHARE_DELIVERED", { deliveredTo: [...delivered], attempts });
  return { ok: true };
}

/**
 * The learning-svc outbox deliverer: share requests need the database (the
 * adults are resolved at delivery time, the request row moves state); every
 * other row keeps the existing HTTP / JetStream delivery.
 */
export function learningOutboxDeliverer(db: any): (row: OutboxDeliveryRow) => Promise<OutboxDeliveryResult> {
  return (row) => (row.eventType === WHOLE_LEARNER_SHARE_EVENT_TYPE ? deliverWholeLearnerShareRow(db, row) : deliverLearningOutboxRow(row));
}
