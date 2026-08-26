/**
 * The durable administrative mutation lifecycle (admin-estate Prompt 4 —
 * docs/admin-operations.md).
 *
 * ONE contract for what a privileged mutation IS across the platform,
 * district and school consoles: a successful database write is never
 * presented as proof that email delivery, provisioning, export generation,
 * audit persistence or downstream synchronization succeeded. Each of those
 * is a separately named status on the operation, and the OperationReceipt
 * (./receipt.ts) is the human projection of this record.
 *
 * Lifecycle invariants:
 *   - PERSISTENCE and AUDIT are coupled TRANSACTIONALLY: the mutation, its
 *     hash-chained audit row and the operation record commit together or
 *     not at all. A failed audit write rolls the mutation back — it is
 *     never discarded with a catch(() => {}).
 *   - DELIVERY (email, downstream sync, notifications) is asynchronous by
 *     nature and rides the transactional outbox: enqueued in the same
 *     transaction, delivered with bounded retry, dead-lettered visibly,
 *     manually replayable. Its status is reported truthfully — "committed"
 *     and "delivered" are different words on purpose.
 *   - The ACTOR and the IMPERSONATOR are both preserved on every record.
 *   - Receipts and audit rows never carry secrets, tokens or protected
 *     learner data.
 */
import type { AuditStatus, ReceiptResult } from "./receipt.js";

/** Whether the mutation's database write committed. A rolled-back
 *  operation has NO durable record by construction (the transaction that
 *  would have written it rolled back) — this status exists for the wire
 *  response of a refused/failed mutation, so clients can distinguish
 *  "nothing happened" from "committed but undelivered". */
export type OperationPersistenceStatus = "committed" | "rolled_back";

/** Aggregate delivery state across the operation's outbox entries. */
export type OperationDeliveryStatus =
  /** The operation has no delivery side-effects. */
  | "none"
  /** Entries enqueued, none attempted yet. */
  | "queued"
  /** At least one entry is mid-flight or awaiting retry. */
  | "delivering"
  /** Every entry delivered. */
  | "delivered"
  /** Some delivered, some dead-lettered. */
  | "partial"
  /** Every entry dead-lettered (manual retry available). */
  | "failed";

export interface AdminOperationActor {
  id: string;
  role: string;
  name?: string | null;
  email?: string | null;
}

/**
 * The durable operation record. `capability` is the machine action key the
 * policy layer authorizes (`school.classroom.create`, `school.staff.invite`,
 * …); `resourceType`/`resourceId` name what was acted on.
 */
export interface AdminOperation {
  operationId: string;
  /** Trace/correlation id for cross-service log joins. */
  correlationId: string;
  actor: AdminOperationActor;
  /** The platform operator behind an impersonated action — ALWAYS carried
   *  when present, never collapsed into `actor`. */
  impersonator: AdminOperationActor | null;
  tenantId: string;
  schoolId: string | null;
  capability: string;
  resourceType: string;
  resourceId: string;
  requestedAt: string;
  persistenceStatus: OperationPersistenceStatus;
  auditStatus: AuditStatus;
  deliveryStatus: OperationDeliveryStatus;
  /** Human-relevant caveats ("2 of 12 emails not yet delivered"). */
  warnings: string[];
  /** True when a failed delivery can be re-attempted (manual retry). */
  retryable: boolean;
  rollbackAvailable: boolean;
  result: ReceiptResult;
}

/** The wire summary a mutation response carries alongside its payload —
 *  the UI must not render success from the payload alone. */
export interface AdminOperationSummary {
  operationId: string;
  persistenceStatus: OperationPersistenceStatus;
  auditStatus: AuditStatus;
  deliveryStatus: OperationDeliveryStatus;
  result: ReceiptResult;
  /** Durable receipt address (/admin/receipts/{operationId}). */
  receiptPath: string;
  /** True when this response REPLAYED a previously committed operation
   *  (same idempotency key) instead of executing again. */
  replayed?: boolean;
}

// ---------------------------------------------------------------------------
// Staff-invitation state vocabulary (finding 7)
// ---------------------------------------------------------------------------

/**
 * The full invitation lifecycle, persistence and delivery SEPARATED. An
 * invitation row existing proves nothing about the email; the directory
 * says which of these is true rather than implying "sent".
 */
export const INVITATION_STATES = [
  /** Row committed; no delivery attempted or known. */
  "persisted",
  /** Email handed to the outbox, not yet accepted by the pipeline. */
  "email_queued",
  /** The delivery pipeline accepted the email (comms hand-off succeeded). */
  "email_delivered",
  /** Delivery exhausted retries — resend or copy the link instead. */
  "email_failed",
  "accepted",
  "expired",
  "revoked",
] as const;

export type InvitationState = (typeof INVITATION_STATES)[number];

export interface InvitationDeliverySnapshot {
  /** Outbox entries still pending/retrying. */
  queued: number;
  /** Entries the delivery pipeline accepted. */
  accepted: number;
  /** Entries dead-lettered. */
  failed: number;
  retryable: boolean;
  /**
   * Outcome of the MOST RECENT email for this invitation, when the reader
   * can supply it. One invite accumulates several emails across resends,
   * and a resend ROTATES the token — voiding every earlier email — so the
   * latest email's outcome is the state truth: a dead-lettered first send
   * must not pin "email_failed" after a later resend delivered (and a
   * delivered first send must not claim "delivered" after a later resend
   * died). Optional for wire compatibility; absent falls back to the
   * aggregate-count precedence.
   */
  latest?: "queued" | "delivered" | "failed" | null;
}

/**
 * Derive the single state a directory row shows. Terminal membership facts
 * (revoked/accepted/expired) outrank delivery; among delivery states the
 * worst known truth wins — a failed email is never hidden behind an
 * earlier success.
 */
export function deriveInvitationState(input: {
  acceptedAt: string | null;
  revokedAt: string | null;
  expiresAt: string | null;
  delivery: InvitationDeliverySnapshot | null;
  now?: Date;
}): InvitationState {
  if (input.revokedAt) return "revoked";
  if (input.acceptedAt) return "accepted";
  const now = input.now ?? new Date();
  if (input.expiresAt && new Date(input.expiresAt).getTime() < now.getTime()) return "expired";
  const d = input.delivery;
  if (!d) return "persisted";
  // Recency wins when known: the latest email is the only one whose token
  // is still valid (resend rotates), so its outcome IS the invite's state.
  if (d.latest === "failed") return "email_failed";
  if (d.latest === "queued") return "email_queued";
  if (d.latest === "delivered") return "email_delivered";
  if (d.failed > 0) return "email_failed";
  if (d.queued > 0) return "email_queued";
  if (d.accepted > 0) return "email_delivered";
  return "persisted";
}

/** Aggregate outbox counts into the operation-level delivery status. */
export function deliveryStatusFromCounts(counts: {
  pending: number;
  delivering: number;
  delivered: number;
  dead: number;
}): OperationDeliveryStatus {
  const total = counts.pending + counts.delivering + counts.delivered + counts.dead;
  if (total === 0) return "none";
  if (counts.pending + counts.delivering > 0) {
    return counts.delivering > 0 || counts.delivered > 0 || counts.dead > 0
      ? "delivering"
      : "queued";
  }
  if (counts.dead === 0) return "delivered";
  if (counts.delivered > 0) return "partial";
  return "failed";
}
