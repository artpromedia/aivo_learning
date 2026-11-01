/**
 * D06 — parent AIVO Pad deposit presentation. Pure, so every canonical state
 * and every refund answer is unit-tested (padDepositPresentation.test.ts).
 *
 * Message keys live under `parent.settings.padDeposits`. "Refunded" is shown
 * only for a provider-confirmed refund; every unsettled or uncertain state has
 * its own label and an explanation line.
 */
import type { PadDeposit } from "@/lib/contracts/types";

export type PadTone = "ok" | "muted" | "warn" | "danger";

export interface PadStatePresentation {
  /** Key under `status.` */
  label: string;
  /** Key under `detail.`, when the state needs an explanation. */
  detail: string | null;
  tone: PadTone;
}

export const PAD_STATE_PRESENTATION: Record<PadDeposit["state"], PadStatePresentation> = {
  payment_pending: { label: "paymentPending", detail: "paymentPending", tone: "warn" },
  held: { label: "held", detail: null, tone: "ok" },
  canceled: { label: "canceled", detail: null, tone: "danger" },
  refund_pending: { label: "refundPending", detail: "refundPending", tone: "warn" },
  refund_reconciling: { label: "refundReconciling", detail: "refundReconciling", tone: "warn" },
  refund_failed: { label: "refundFailed", detail: "refundFailed", tone: "danger" },
  refunded: { label: "refunded", detail: null, tone: "muted" },
  refund_unverified: { label: "refundUnverified", detail: "refundUnverified", tone: "warn" },
  unknown: { label: "unknown", detail: "unknown", tone: "danger" },
};

export function padStatePresentation(state: string): PadStatePresentation {
  return PAD_STATE_PRESENTATION[state as PadDeposit["state"]] ?? PAD_STATE_PRESENTATION.unknown;
}

export interface PadRefundAnswer {
  /** Message key under `parent.settings.padDeposits`. */
  message: "refunded" | "refundRequested" | "refundDeclined" | "refundNeedsSupport" | "refundStale" | "refundUncertain";
  tone: "success" | "default" | "error";
  /** Whether the deposits list must be re-read before anything else is offered. */
  reload: boolean;
}

/**
 * Map the refund route's answer to what the parent is told.
 *   200 refunded:true → confirmed     202 refunded:false → requested, pending
 *   502 REFUND_FAILED → declined      409 → changed / needs support
 *   network, timeout, 5xx, anything else → uncertain: re-read, never "failed"
 */
export function padRefundAnswer(
  r: { status: string; data?: { refunded?: boolean } | null; error?: { code?: string } | null },
): PadRefundAnswer {
  if (r.status === "success") {
    return r.data?.refunded
      ? { message: "refunded", tone: "success", reload: true }
      : { message: "refundRequested", tone: "default", reload: true };
  }
  switch (r.error?.code) {
    case "REFUND_FAILED":
      return { message: "refundDeclined", tone: "error", reload: true };
    case "PAYMENT_REFERENCE_MISSING":
      return { message: "refundNeedsSupport", tone: "error", reload: true };
    case "NOT_REFUNDABLE":
    case "NOT_FOUND":
      return { message: "refundStale", tone: "error", reload: true };
    default:
      return { message: "refundUncertain", tone: "error", reload: true };
  }
}
