/**
 * Operation receipt (admin design doc 10, gap K).
 *
 * Every significant mutation in either admin app returns one of these, rendered
 * inline after submit and retrievable later from the Activity/Audit consoles. A
 * toast is a notification; a receipt is a record — who did what to which
 * resource, under which authority, with what result, and whether the audit
 * trail has CONFIRMED it yet.
 *
 * The audit status is the honest replacement for the old banner's blanket
 * "Every action is audited": emission used to be fire-and-forget, so the claim
 * was aspiration. Now each receipt carries the true delivery state, and
 * `audit.failed` blocks further high-risk operations for that operator until
 * acknowledged.
 */

import { deliveryStatusFromCounts, type OperationDeliveryStatus } from "./operation.js";

export type AuditStatus = "pending" | "confirmed" | "delayed" | "failed";

export type ReceiptResult = "ok" | "blocked" | "error" | "partial";

export interface ReceiptDiffEntry {
  field: string;
  before: string | null;
  after: string | null;
}

export interface ReceiptItemOutcome {
  id: string;
  label: string;
  outcome: "ok" | "failed" | "skipped";
  detail?: string;
}

export interface OperationReceipt {
  /** Server-issued operation id — the idempotency key and the audit correlation id. */
  operationId: string;
  /** Machine action key (`org.school.create`, `tenant.suspend`, …). */
  actionKey: string;
  /** Human label, localized by the caller's surface. */
  actionLabel: string;
  resource: { type: string; id: string; name: string };
  /** Scope the operation ran in — org/school/environment chips. */
  scope: { org?: string; school?: string; environment?: string };
  /** The effective actor — who the action ran AS. */
  actor: { id: string; name: string };
  /**
   * The operator behind the action when acting-for (impersonation / break-
   * glass). ALWAYS shown when present — never collapsed into `actor`.
   */
  impersonator: { id: string; name: string } | null;
  reason: string | null;
  reference: string | null;
  /** Before → after summary for config-class operations. */
  diff: readonly ReceiptDiffEntry[];
  result: ReceiptResult;
  at: string;
  auditStatus: AuditStatus;
  /**
   * DELIVERY truth, independent of persistence and audit (admin-estate
   * findings 6/7): a successful database write is NOT proof that the emails
   * went out. `queued` counts hand-offs accepted by the delivery pipeline,
   * `accepted` confirmed deliveries, `failed` known failures; `retryable`
   * says whether a resend can act on the failures. A receipt whose delivery
   * is behind its persistence renders as PARTIAL — never as success.
   */
  delivery: { queued: number; accepted: number; failed: number; retryable: boolean };
  /** Audit-service reference once confirmed. */
  auditRef: string | null;
  /** Related background job, when the op accepted rather than completed. */
  jobId: string | null;
  /** Deep link to the natural next step ("View import report"). */
  followUp: { label: string; href: string } | null;
  /** Rollback affordance, or the reason there is none. */
  rollback: { available: true; href: string } | { available: false; because: string };
  /** Per-item outcomes for partial results. */
  items: readonly ReceiptItemOutcome[];
  /** Backing services that failed while executing. */
  failedServices: readonly string[];
  /** Break-glass sessions tag every receipt they produce. */
  breakGlass: boolean;
}

/**
 * The compact receipt a MUTATION RESPONSE carries (redesign addendum C2):
 * `{ operationId, actor:{id,displayName}, at, result, auditStatus, auditRef }`
 * plus the attribution and address fields a client needs to render it.
 *
 * `displayName` is a person's name, else their email, else null — NEVER an
 * id (the stored OperationReceipt's `actor.name` falls back to the id at
 * write time, which is why this projection exists). `receiptPath` is where
 * the durable record can be re-read, or null when no durable record exists.
 */
export interface OperationReceiptWire {
  operationId: string;
  actionKey: string;
  actor: { id: string; displayName: string | null };
  impersonator: { id: string; displayName: string | null } | null;
  at: string;
  result: ReceiptResult;
  auditStatus: AuditStatus;
  auditRef: string | null;
  reason: string | null;
  reference: string | null;
  /** Delivery truth, separate from persistence: "none" = no side-effects. */
  deliveryStatus: OperationDeliveryStatus;
  resource: { type: string; id: string };
  scope: { schoolId?: string };
  /** Durable read address of this receipt; null when none exists. */
  receiptPath: string | null;
}

/**
 * Display names for the wire receipt. Either a map of principal id → name
 * (resolved from users), or explicit names. `receiptPath` omitted defaults
 * to the customer receipt read `/admin/receipts/{operationId}`; pass a
 * platform path, or null when the receipt has no readable address.
 */
export type ReceiptWireNames =
  | ReadonlyMap<string, string>
  | {
      actorDisplayName?: string | null;
      impersonatorDisplayName?: string | null;
      receiptPath?: string | null;
    };

const UUID_SHAPE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * A label usable as a display name: non-empty, not the id itself and not
 * uuid-shaped. Returns null otherwise — callers never fall back to an id.
 */
export function displayLabel(candidate: unknown, id: string): string | null {
  if (typeof candidate !== "string") return null;
  const v = candidate.trim();
  if (!v || v === id || UUID_SHAPE.test(v)) return null;
  return v;
}

/** Project a stored OperationReceipt onto the wire receipt. */
export function toOperationReceiptWire(
  receipt: OperationReceipt,
  names: ReceiptWireNames = new Map(),
): OperationReceiptWire {
  const map = names instanceof Map ? names : null;
  const opts = map ? {} : (names as Exclude<ReceiptWireNames, ReadonlyMap<string, string>>);
  const actorName = map ? map.get(receipt.actor.id) : opts.actorDisplayName;
  const impName = receipt.impersonator
    ? map
      ? map.get(receipt.impersonator.id)
      : opts.impersonatorDisplayName
    : null;
  const delivery = receipt.delivery ?? { queued: 0, accepted: 0, failed: 0, retryable: false };
  return {
    operationId: receipt.operationId,
    actionKey: receipt.actionKey,
    actor: {
      id: receipt.actor.id,
      displayName:
        displayLabel(actorName, receipt.actor.id) ?? displayLabel(receipt.actor.name, receipt.actor.id),
    },
    impersonator: receipt.impersonator
      ? {
          id: receipt.impersonator.id,
          displayName:
            displayLabel(impName, receipt.impersonator.id) ??
            displayLabel(receipt.impersonator.name, receipt.impersonator.id),
        }
      : null,
    at: receipt.at,
    result: receipt.result,
    auditStatus: receipt.auditStatus,
    auditRef: receipt.auditRef ?? null,
    reason: receipt.reason ?? null,
    reference: receipt.reference ?? null,
    deliveryStatus: deliveryStatusFromCounts({
      pending: delivery.queued,
      delivering: 0,
      delivered: delivery.accepted,
      dead: delivery.failed,
    }),
    resource: { type: receipt.resource.type, id: receipt.resource.id },
    scope: receipt.scope?.school ? { schoolId: receipt.scope.school } : {},
    receiptPath:
      !map && "receiptPath" in opts ? (opts.receiptPath ?? null) : `/admin/receipts/${receipt.operationId}`,
  };
}

/** Fields every receipt must carry regardless of operation. */
export const RECEIPT_REQUIRED_FIELDS = [
  "operationId", "actionKey", "actionLabel", "resource", "scope", "actor",
  "result", "at", "auditStatus",
] as const;

/**
 * True when the operator may proceed with ANOTHER high-risk operation. An
 * unacknowledged failed audit blocks the queue — the one place the design
 * chooses friction over flow, because a control plane that mutates faster than
 * it records is indistinguishable from one that doesn't record.
 */
export function highRiskAllowedAfter(receipts: readonly Pick<OperationReceipt, "auditStatus">[]): boolean {
  return !receipts.some((r) => r.auditStatus === "failed");
}
