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
