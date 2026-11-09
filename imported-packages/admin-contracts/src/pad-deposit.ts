/**
 * AIVO Pad reservation deposits — canonical read-state vocabulary (B05).
 *
 * The parent billing panel (apps/web), the platform console read model
 * (services/admin-svc) and the platform-admin UI all render the same deposit.
 * They must agree on what it is, and none of them may erase uncertainty:
 * a refund the provider has not confirmed is never "refunded", and a row the
 * reader does not recognise is "unknown", never "subscribed" or "held".
 *
 * Two persisted inputs drive the state:
 *   - `pad_reservations.status` — the payment lifecycle
 *       created | held | canceled | refund_pending | refunded
 *   - `pad_deposit_refunds.status` — the one service-owned refund operation
 *       requested | pending | succeeded | failed | reconciling | unverified
 *
 * `unverified` marks rows that were already `refunded` before refunds were
 * recorded as provider-confirmed operations. The legacy platform-admin
 * handler flipped rows to refunded without calling the PSP, so those rows
 * stay `refund_unverified` until the historical audit records provider
 * evidence for them.
 */

export const PAD_DEPOSIT_STATES = [
  "payment_pending",
  "held",
  "canceled",
  "refund_pending",
  "refund_reconciling",
  "refund_failed",
  "refunded",
  "refund_unverified",
  "unknown",
] as const;
export type PadDepositState = (typeof PAD_DEPOSIT_STATES)[number];

/** Admin waitlist rows add the free sign-up state (no reservation at all). */
export type PadWaitlistRowState = PadDepositState | "subscribed";

export const PAD_RESERVATION_STATUSES = ["created", "held", "canceled", "refund_pending", "refunded"] as const;
export type PadReservationStatus = (typeof PAD_RESERVATION_STATUSES)[number];

export const PAD_REFUND_OPERATION_STATUSES = [
  "requested",
  "pending",
  "succeeded",
  "failed",
  "reconciling",
  "unverified",
] as const;
export type PadRefundOperationStatus = (typeof PAD_REFUND_OPERATION_STATUSES)[number];

const isOneOf = <T extends string>(list: readonly T[], v: unknown): v is T =>
  typeof v === "string" && (list as readonly string[]).includes(v);

export function isPadRefundOperationStatus(v: unknown): v is PadRefundOperationStatus {
  return isOneOf(PAD_REFUND_OPERATION_STATUSES, v);
}

/**
 * Derive the canonical state from the persisted reservation status and the
 * reservation's refund operation status (null when no operation exists).
 * Unrecognised inputs resolve to `unknown`.
 */
export function derivePadDepositState(
  reservationStatus: string | null | undefined,
  refundStatus: string | null | undefined,
): PadDepositState {
  const refund = isPadRefundOperationStatus(refundStatus) ? refundStatus : null;
  if (refundStatus != null && refundStatus !== "" && refund === null) return "unknown";
  switch (reservationStatus) {
    case "created":
      return "payment_pending";
    case "canceled":
      return "canceled";
    case "held":
      // A definitively failed refund returns the money-holding row to `held`;
      // the failure stays visible so the operator/parent can retry knowingly.
      return refund === "failed" ? "refund_failed" : "held";
    case "refund_pending":
      if (refund === "reconciling") return "refund_reconciling";
      // requested / pending, or an operation row we could not read.
      return "refund_pending";
    case "refunded":
      return refund === "succeeded" ? "refunded" : "refund_unverified";
    default:
      return "unknown";
  }
}

/** Only a held deposit (including one whose last refund attempt failed) can be refunded. */
export function isPadDepositRefundable(state: PadDepositState): boolean {
  return state === "held" || state === "refund_failed";
}

/** Whether the state is a refund still waiting on provider truth (reconcile candidates). */
export function isPadRefundInFlight(state: PadDepositState): boolean {
  return state === "refund_pending" || state === "refund_reconciling";
}

/** Plain-language operator labels. UI copy may refine these, never collapse them. */
export const PAD_DEPOSIT_STATE_LABEL: Record<PadWaitlistRowState, string> = {
  subscribed: "Subscribed",
  payment_pending: "Payment pending",
  held: "Held",
  canceled: "Canceled",
  refund_pending: "Refund pending",
  refund_reconciling: "Refund reconciling",
  refund_failed: "Refund failed",
  refunded: "Refunded",
  refund_unverified: "Refund unverified",
  unknown: "Unknown",
};

/**
 * Wire shape of a refund operation receipt — returned by the parent refund
 * route, the internal web route admin-svc forwards to, and admin-svc itself.
 * A request receipt is not a refund receipt: only `state: "refunded"` means
 * the provider confirmed the money moved.
 */
export interface PadRefundReceipt {
  reservationId: string;
  /** pad_deposit_refunds.id — the single refund identity for this reservation. */
  refundId: string | null;
  state: PadDepositState;
  operationStatus: PadRefundOperationStatus | null;
  attempt: number;
  amountCents: number;
  currency: string;
  providerRefundId: string | null;
  failureReason: string | null;
  sandbox: boolean;
  requestedAt: string | null;
  confirmedAt: string | null;
}
