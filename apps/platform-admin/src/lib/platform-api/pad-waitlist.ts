/**
 * Client-safe normalizers for the AIVO Pad waitlist DTO (B05). Shared by the
 * server getter (server.ts) and the client grid adapter so both keep every
 * canonical deposit state. An unrecognised state is "unknown"; it is never
 * coerced to "subscribed", "held" or "refunded".
 */
import { PAD_DEPOSIT_STATES } from "@aivo/admin-contracts/pad-deposit";
import type { PadWaitlistRefund, PadWaitlistRowState } from "./types";

export function padRowState(raw: unknown): PadWaitlistRowState {
  if (raw === "subscribed") return "subscribed";
  return (PAD_DEPOSIT_STATES as readonly string[]).includes(String(raw)) ? (raw as PadWaitlistRowState) : "unknown";
}

export function padRefund(raw: unknown): PadWaitlistRefund | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const opt = (v: unknown) => (v == null || v === "" ? null : String(v));
  return {
    status: String(r.status ?? "unknown"),
    attempt: Number(r.attempt ?? 0) || 0,
    failureReason: opt(r.failureReason),
    requestedVia: opt(r.requestedVia),
    requestedAt: opt(r.requestedAt),
    confirmedAt: opt(r.confirmedAt),
  };
}

/** What the console tells the operator after a refund or status-check request. */
export interface PadActionOutcome {
  tone: "ok" | "info" | "error";
  text: string;
  /** Always true: every outcome re-reads the grid, because the row may have changed. */
  reload: true;
}

type MutationResult =
  | { status: "success"; data: { status?: string; receipt?: { failureReason?: string | null } | null } }
  | { status: "error"; error: string; code?: string; httpStatus?: number }
  | { status: "empty" };

const UNCERTAIN =
  "We couldn't confirm whether the request reached the payment service. The list has been reloaded; check this row's status before trying again.";

/**
 * Map an admin-svc refund/reconcile answer to operator copy (D06). Only a
 * provider-confirmed `refunded` reads as done; 202 states read as waiting on
 * the provider; an unreachable service is "unknown, re-read", never "failed".
 */
export function padActionOutcome(action: "refund" | "reconcile", res: MutationResult): PadActionOutcome {
  if (res.status === "success") {
    const state = res.data?.status;
    if (state === "refunded") return { tone: "ok", text: "Refund confirmed by the payment provider.", reload: true };
    if (state === "refund_pending")
      return {
        tone: "info",
        text: "Refund requested. The payment provider has not settled it yet; the row shows Refunded once it confirms.",
        reload: true,
      };
    if (state === "refund_reconciling")
      return {
        tone: "info",
        text: "The payment provider's answer is not known yet. The refund is being reconciled; it will not be sent twice.",
        reload: true,
      };
    if (action === "reconcile")
      return { tone: "info", text: `Status checked: ${state ? state.replace(/_/g, " ") : "no change"}.`, reload: true };
    return { tone: "info", text: "Request recorded. Check the row's status.", reload: true };
  }
  if (res.status === "empty") return { tone: "error", text: UNCERTAIN, reload: true };
  const http = res.httpStatus;
  if (res.error === "NETWORK" || http === 504 || res.code === "refund_service_unavailable" || res.code === "refund_service_invalid_response") {
    return { tone: "error", text: UNCERTAIN, reload: true };
  }
  if (http === 503 || res.code === "refund_service_unconfigured") {
    return { tone: "error", text: "The refund service is not configured, so nothing was sent. Ask platform engineering to set WEB_INTERNAL_URL.", reload: true };
  }
  if (http === 502) {
    return { tone: "error", text: "The payment provider declined this refund. The deposit is still held and can be retried.", reload: true };
  }
  if (http === 409) {
    return {
      tone: "error",
      text:
        res.error === "payment_reference_missing" || res.code === "payment_reference_missing"
          ? "This deposit has no payment reference to refund against. Reconcile it from the provider's records."
          : "This deposit can no longer be refunded from here; it changed since the list loaded.",
      reload: true,
    };
  }
  if (http === 404) return { tone: "error", text: "This reservation no longer exists.", reload: true };
  if (http === 400) return { tone: "error", text: "A reason of at least 3 characters is required.", reload: true };
  return { tone: "error", text: `Request failed (${res.error}).`, reload: true };
}

/** Operator-facing detail under a row's status chip; null when there is nothing to add. */
export function padRefundDetail(refund: PadWaitlistRefund | null): string | null {
  if (!refund) return null;
  const parts: string[] = [];
  if (refund.attempt > 0) parts.push(`Attempt ${refund.attempt}`);
  if (refund.requestedVia) parts.push(`via ${refund.requestedVia}`);
  if (refund.failureReason) parts.push(refund.failureReason.replace(/_/g, " "));
  return parts.length > 0 ? parts.join(" · ") : null;
}
