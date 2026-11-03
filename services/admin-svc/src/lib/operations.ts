/**
 * admin-svc glue for the durable administrative mutation lifecycle
 * (@aivo/db runAdminOperation; admin-estate Prompt 4).
 *
 * Every significant enterprise mutation in this service goes through
 * `runAdminOperation`, which commits the state change, the hash-chained
 * audit row, the operation receipt and any outbox deliveries in ONE
 * transaction — an audit failure rolls the mutation back instead of being
 * swallowed. This module centralizes the service-specific plumbing:
 * actor/impersonator extraction from the verified scope claims, the
 * Idempotency-Key request header, the structured 409 conflict reply, and
 * the outbox drain handler the boot-time worker runs.
 */
import type { FastifyReply, FastifyRequest } from "fastify";
import {
  LEAD_HANDOFF_EVENT_TYPE,
  OperationConflictError,
  writeAdminAudit,
  type AdminAuditEventInput,
  type OutboxDeliveryRow,
  type OutboxDeliveryResult,
} from "@aivo/db";
import type { AdminOperationActor, AdminOperationSummary } from "@aivo/admin-contracts";
import type { Logger } from "@aivo/observability";
import type { SchoolScopeActorClaims } from "./school-scope.js";
import { deliverLeadHandoff, type LeadHandoffDeps } from "./lead-handoff.js";
import {
  SALES_FULFILLMENT_EVENT,
  deliverSalesFulfillmentStep,
  type SalesFulfillmentDeps,
} from "./sales/fulfillment.js";

/** Outbox source_service for every row admin-svc enqueues and drains. */
export const ADMIN_SVC_SOURCE = "admin-svc";

/** Durable fallback event for audit appends that could not be written in
 *  the moment (background phases, sensitive-read audits): the drain worker
 *  replays the payload into admin_audit_log until it lands. */
export const AUDIT_APPEND_EVENT = "admin.audit.append";

/**
 * Both principals from the verified claims. The subject (`actor`) is who
 * the action ran AS; under audited impersonation the platform operator
 * rides along as `impersonator` and is NEVER collapsed into the subject.
 */
export function operationActors(payload: SchoolScopeActorClaims): {
  actor: AdminOperationActor;
  impersonator: AdminOperationActor | null;
} {
  return {
    actor: {
      id: payload.sub,
      role: payload.role,
      name: payload.name ?? null,
      email: payload.email ?? null,
    },
    impersonator: payload.impersonatedBy
      ? // Only platform operators can mint impersonation tokens
        // (identity-svc enforces it), so the attribution role is fixed.
        { id: payload.impersonatedBy, role: "PLATFORM_ADMIN" }
      : null,
  };
}

/** The client's Idempotency-Key header, bounded to the column width. */
export function idempotencyKeyFrom(req: FastifyRequest): string | null {
  const raw = req.headers["idempotency-key"];
  const key = Array.isArray(raw) ? raw[0] : raw;
  if (!key || typeof key !== "string") return null;
  const trimmed = key.trim();
  return trimmed.length > 0 && trimmed.length <= 255 ? trimmed : null;
}

/**
 * Structured 409 for a refused concurrent edit. The transaction rolled back
 * wholesale, so there is deliberately NO operation summary — nothing was
 * persisted, and saying otherwise would be the exact lie this lifecycle
 * exists to remove.
 */
export function sendConflict(reply: FastifyReply, err: OperationConflictError) {
  return reply.code(409).send({
    error: "conflict",
    message: err.message,
    ...err.details,
  });
}

/**
 * Durable receipt address for PLATFORM-scoped operations (tenant_id NULL):
 * the customer read `/admin/receipts/:id` is tenant-pinned and closed to
 * platform roles, so platform receipts are re-read here instead.
 */
export const platformReceiptPath = (operationId: string): string =>
  `/api/admin-svc/platform/receipts/${operationId}`;

/** The typed fail-closed reply: a dependency (database, audit) was unavailable. */
export function sendTemporarilyUnavailable(
  reply: FastifyReply,
  extra: Record<string, unknown> = {},
) {
  return reply.code(503).send({
    error: "temporarily_unavailable",
    code: "temporarily_unavailable",
    retryable: true,
    ...extra,
  });
}

/**
 * Typed step-up refusal. Keeps the `{error:"step_up_required", scope}` body
 * the platform console already keys on (401 = "elevate, then retry") and
 * adds `code` plus the HIGH_RISK_OPERATIONS key to exchange for the grant.
 * Refusal happens BEFORE any write, so it never consumes an Idempotency-Key.
 */
export function sendStepUpRequired(reply: FastifyReply, scope: string, operation: string) {
  return reply.code(401).send({
    error: "step_up_required",
    code: "step_up_required",
    scope,
    operation,
  });
}

/**
 * Replayed idempotent responses get their summary marked so clients can
 * tell "created just now" from "you already did this".
 */
export function withReplayFlag(body: unknown): unknown {
  if (!body || typeof body !== "object") return body;
  const b = body as Record<string, unknown>;
  const operation = b.operation;
  if (!operation || typeof operation !== "object") return body;
  return {
    ...b,
    operation: { ...(operation as AdminOperationSummary), replayed: true },
  };
}

/**
 * Deliver one outbox row for admin-svc. Handlers must be IDEMPOTENT — the
 * outbox is at-least-once (a worker crash after the side-effect but before
 * the outcome write redelivers on restart).
 *
 * Unknown event types dead-letter immediately (retryable: false) — a typo'd
 * producer should surface in the dead-letter metrics, not spin the retry
 * loop for hours.
 */
export function createAdminOutboxDeliver(
  db: unknown,
  log: { info?: (o: object, m?: string) => void; warn: (o: object, m?: string) => void },
  deps: { leadHandoff?: LeadHandoffDeps; salesFulfillment?: SalesFulfillmentDeps } = {},
): (row: OutboxDeliveryRow) => Promise<OutboxDeliveryResult> {
  const handoffLog = {
    info: (o: object, m?: string) => log.info?.(o, m),
    warn: (o: object, m?: string) => log.warn(o, m),
    error: (o: object, m?: string) => log.warn(o, m),
    debug: () => {},
  } as unknown as Logger;
  return async (row) => {
    switch (row.eventType) {
      case AUDIT_APPEND_EVENT: {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        await writeAdminAudit(db as any, row.payload as unknown as AdminAuditEventInput);
        return { ok: true };
      }
      case LEAD_HANDOFF_EVENT_TYPE: {
        // C12: durable CRM handoff for a canonical sales lead (idempotent;
        // records the delivery state on the lead itself).
        return deliverLeadHandoff(db, row, handoffLog, deps.leadHandoff);
      }
      case SALES_FULFILLMENT_EVENT: {
        // RT-08: one fulfillment step of a commercially authorized order
        // (idempotent per order/step/generation; records its own outcome).
        return deliverSalesFulfillmentStep(db, row, deps.salesFulfillment);
      }
      default:
        log.warn(
          { event: "admin_outbox.unknown_event_type", eventType: row.eventType, outboxId: row.id },
          "[admin-svc outbox] no handler for event type",
        );
        return { ok: false, error: `no handler for ${row.eventType}`, retryable: false };
    }
  };
}

export { OperationConflictError };
