/**
 * Durable mirroring of care-team relationship lifecycle transitions into the
 * transactional adaptive-event outbox (ADR 0014 Decision 4).
 *
 * family-svc owns relationships; assessment-svc owns baseline readiness and
 * must re-derive it the moment a relationship is accepted / declined /
 * expired / suspended / reactivated / revoked. The NATS realtime bus
 * (lib/relationship-events.ts) stays as the best-effort live fan-out, but a
 * best-effort bus is not allowed to be the only signal on a state-changing
 * hop — so every lifecycle transition ALSO enqueues an outbox row in the
 * same transaction as (or immediately with) the status write. The fleet-safe
 * drain loop in src/index.ts routes relationship rows to assessment-svc and
 * curriculum rows to brain-svc or learning-svc, with x-service-token auth,
 * bounded retry, and dead-letter — never fire-and-forget.
 */
import {
  enqueueAdaptiveEvent,
  type OutboxDbLike,
  type OutboxDeliveryResult,
  type OutboxDeliveryRow,
} from "@aivo/db";
import { EVENTS, type RelationshipLifecyclePayload } from "@aivo/events";
import { isUuid } from "../auth.js";
import { recordRelationshipOutboxEvent } from "./metrics.js";

export type RelationshipLifecycleKind =
  | "invited"
  | "accepted"
  | "declined"
  | "expired"
  | "suspended"
  | "reactivated"
  | "revoked";

const KIND_TO_EVENT: Record<RelationshipLifecycleKind, string> = {
  invited: EVENTS.RELATIONSHIP_INVITED,
  accepted: EVENTS.RELATIONSHIP_ACCEPTED,
  declined: EVENTS.RELATIONSHIP_DECLINED,
  expired: EVENTS.RELATIONSHIP_EXPIRED,
  suspended: EVENTS.RELATIONSHIP_SUSPENDED,
  reactivated: EVENTS.RELATIONSHIP_REACTIVATED,
  revoked: EVENTS.RELATIONSHIP_REVOKED,
};

export const RELATIONSHIP_EVENT_AUDIENCE = "assessment-svc";
export const RELATIONSHIP_EVENT_TARGET_PATH =
  "/api/assessments/baseline/internal/relationship-event";
const SOURCE_SERVICE = "family-svc";

/**
 * Map an access-grant relationship kind (caregiver | parent_invited_therapist
 * | district_therapist | …) or a collaboration role onto the readiness
 * vocabulary. Fail-safe: an unknown kind maps to caregiver-adjacent roles by
 * substring so a new grant kind still triggers a readiness recompute.
 */
export function toLifecycleRole(
  relationship: string,
): RelationshipLifecyclePayload["role"] {
  const value = (relationship || "").toLowerCase();
  if (value.includes("therapist")) return "therapist";
  if (value.includes("teacher")) return "teacher";
  if (value.includes("parent")) return "parent";
  return "caregiver";
}

export interface MirrorRelationshipArgs {
  tenantId?: string | null;
  learnerId: string;
  /** Relationship row id (learner_* tables) or access grant/invitation id. */
  relationshipId: string;
  role: RelationshipLifecyclePayload["role"];
  userId?: string | null;
  kind: RelationshipLifecycleKind;
  reason?: string;
  /**
   * Clock for the per-minute idempotency bucket (defaults to now). Callers
   * that write a transition and its mirror in one unit of work may pass the
   * write's own timestamp; tests pin it so two "same-minute" calls can never
   * straddle a wall-clock minute boundary.
   */
  at?: Date | number;
}

/**
 * Enqueue one relationship lifecycle event for assessment-svc. Call with the
 * SAME transaction handle as the status write whenever one exists (preferred),
 * or with the db immediately after the write otherwise. Idempotency key is
 * bucketed per minute so an accidental double-fire of the same transition
 * dedupes while a later re-suspend/re-accept still produces a fresh row.
 *
 * PII-safe by construction: ids + machine codes only — no emails, no names.
 */
export async function mirrorRelationshipLifecycle(
  dbLike: OutboxDbLike,
  args: MirrorRelationshipArgs,
): Promise<{ enqueued: boolean; id?: string }> {
  const payload: RelationshipLifecyclePayload & { kind: RelationshipLifecycleKind } = {
    learnerId: args.learnerId,
    relationshipId: args.relationshipId,
    role: args.role,
    userId: args.userId ?? null,
    reason: args.reason,
    kind: args.kind,
  };
  const atMs = args.at instanceof Date ? args.at.getTime() : (args.at ?? Date.now());
  const timestampBucket = Math.floor(atMs / 60_000);
  const result = await enqueueAdaptiveEvent(dbLike, {
    tenantId: isUuid(args.tenantId) ? args.tenantId : null,
    learnerId: isUuid(args.learnerId) ? args.learnerId : null,
    eventType: KIND_TO_EVENT[args.kind],
    aggregateType: "relationship",
    aggregateId: args.relationshipId,
    payload: payload as unknown as Record<string, unknown>,
    sourceService: SOURCE_SERVICE,
    audience: RELATIONSHIP_EVENT_AUDIENCE,
    targetPath: RELATIONSHIP_EVENT_TARGET_PATH,
    idempotencyKey: `rel:${args.relationshipId}:${args.kind}:${timestampBucket}`,
  });
  recordRelationshipOutboxEvent(args.kind, result.enqueued ? "enqueued" : "deduped");
  return result;
}

/** Bounded kind label for a delivery row (payload.kind is the mirror's own field). */
function kindOf(row: OutboxDeliveryRow): string | null {
  const kind = (row.payload as { kind?: unknown } | null | undefined)?.kind;
  return typeof kind === "string" ? kind : null;
}

/**
 * Deliver one family-svc outbox row (invoked by the drain loop in index.ts).
 * Only audiences "assessment-svc", "brain-svc", and "learning-svc" are
 * produced here — anything else is a producer bug and dead-letters for
 * inspection. The outbox backoff owns retry policy; nothing is dropped or
 * faked.
 */
export async function deliverFamilyOutboxRow(
  row: OutboxDeliveryRow,
): Promise<OutboxDeliveryResult> {
  const result = await deliverFamilyOutboxRowInner(row);
  // Phase 12 observability: count every delivery ATTEMPT's outcome (the
  // outbox backoff/dead-letter still owns retry policy — this only observes).
  recordRelationshipOutboxEvent(kindOf(row), result.ok ? "delivered" : "failed");
  return result;
}

/** Generic authenticated HTTP delivery for audience-routed outbox rows.
 *  4xx = the payload can never succeed (dead-letters); 5xx/429 retry. */
async function deliverToService(
  row: OutboxDeliveryRow,
  baseUrl: string,
  unsetError: string,
): Promise<OutboxDeliveryResult> {
  if (!baseUrl) return { ok: false, error: unsetError, retryable: true };
  if (!row.targetPath) return { ok: false, error: "missing_target_path", retryable: false };
  const token = process.env.INTERNAL_SERVICE_TOKEN;
  if (!token) return { ok: false, error: "internal_service_token_unset", retryable: true };
  let res: Response;
  try {
    res = await fetch(`${baseUrl.replace(/\/$/, "")}${row.targetPath}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-service-token": token,
        "x-internal-service": SOURCE_SERVICE,
        "x-idempotency-key": row.idempotencyKey,
        ...(row.correlationId ? { "x-correlation-id": row.correlationId } : {}),
      },
      body: JSON.stringify({ eventType: row.eventType, payload: row.payload }),
    });
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
      retryable: true,
    };
  }
  if (!res.ok) {
    return {
      ok: false,
      error: `${row.audience} answered ${res.status}`,
      retryable: res.status >= 500 || res.status === 429,
    };
  }
  return { ok: true };
}

async function deliverFamilyOutboxRowInner(
  row: OutboxDeliveryRow,
): Promise<OutboxDeliveryResult> {
  // Curriculum publication events target brain-svc or learning-svc;
  // everything else on this drain is the relationship rail.
  if (row.audience === "brain-svc") {
    return deliverToService(row, (process.env.BRAIN_SVC_URL || "").trim(), "brain_svc_url_unset");
  }
  if (row.audience === "learning-svc") {
    return deliverToService(
      row,
      (process.env.LEARNING_SVC_URL || "").trim(),
      "learning_svc_url_unset",
    );
  }
  if (row.audience !== RELATIONSHIP_EVENT_AUDIENCE) {
    return { ok: false, error: `unroutable_audience:${row.audience}`, retryable: false };
  }
  const baseUrl = (process.env.ASSESSMENT_SVC_URL || "").trim();
  if (!baseUrl) {
    // Deployment without assessment-svc wiring: keep the row durably pending
    // (the drain loop itself only starts when the URL is set; this guards
    // direct/test invocations).
    return { ok: false, error: "assessment_svc_url_unset", retryable: true };
  }
  if (!row.targetPath) {
    return { ok: false, error: "missing_target_path", retryable: false };
  }
  const token = process.env.INTERNAL_SERVICE_TOKEN;
  if (!token) {
    return { ok: false, error: "internal_service_token_unset", retryable: true };
  }

  let res: Response;
  try {
    res = await fetch(`${baseUrl.replace(/\/$/, "")}${row.targetPath}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-service-token": token,
        "x-internal-service": SOURCE_SERVICE,
        "x-idempotency-key": row.idempotencyKey,
        ...(row.correlationId ? { "x-correlation-id": row.correlationId } : {}),
      },
      // assessment-svc's internal relationship-event route takes the payload
      // shape directly: {learnerId, relationshipId, role, kind, reason}.
      body: JSON.stringify(row.payload),
    });
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
      retryable: true,
    };
  }
  if (!res.ok) {
    return { ok: false, error: `http_${res.status}`, retryable: true };
  }
  return { ok: true };
}
