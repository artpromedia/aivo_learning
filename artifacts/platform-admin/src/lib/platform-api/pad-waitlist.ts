/**
 * Client-safe normalizers for the AIVO Pad waitlist DTO (B05). Shared by the
 * server getter (server.ts) and the client grid adapter so both keep every
 * canonical deposit state. An unrecognised state is "unknown"; it is never
 * coerced to "subscribed", "held" or "refunded".
 */
import {
  PAD_DEPOSIT_STATES,
  isPadDepositRefundable,
  type PadRefundReceipt,
} from "@aivo/admin-contracts/pad-deposit";
import type {
  PadWaitlistRefund,
  PadWaitlistRow,
  PadWaitlistRowState,
} from "./types";

export function padRowState(raw: unknown): PadWaitlistRowState {
  if (raw === "subscribed") return "subscribed";
  return (PAD_DEPOSIT_STATES as readonly string[]).includes(String(raw))
    ? (raw as PadWaitlistRowState)
    : "unknown";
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

export function adaptPadRow(wire: unknown): PadWaitlistRow {
  const r = wire as Record<string, unknown>;
  if (!r || typeof r.id !== "string") throw new Error("Invalid deposit row");
  const status = padRowState(r.status);
  return {
    id: r.id,
    maskedEmail: String(r.maskedEmail ?? "—"),
    live: r.live === true,
    country: String(r.country ?? "—"),
    relationship: String(r.relationship ?? "—"),
    plan: r.plan === "deposit" ? "deposit" : "free",
    depositCents: Number(r.depositCents ?? 0),
    color: String(r.color ?? ""),
    colorName: String(r.colorName ?? r.color ?? "—"),
    createdAt: String(r.createdAt ?? ""),
    status,
    refundable:
      r.refundable === true &&
      status !== "subscribed" &&
      isPadDepositRefundable(status),
    refund: padRefund(r.refund),
    reservationId: typeof r.reservationId === "string" ? r.reservationId : null,
  };
}

export async function readPadWaitlist(): Promise<PadWaitlistRow[]> {
  const response = await fetch("/api/bff/admin/api/admin-svc/pad-waitlist", {
    headers: { accept: "application/json" },
    cache: "no-store",
  });
  if (!response.ok) throw new Error(`HTTP_${response.status}`);
  const wire = (await response.json()) as { rows?: unknown[] };
  if (!Array.isArray(wire?.rows)) throw new Error("Invalid deposit list");
  return wire.rows.map(adaptPadRow);
}

export async function readPadReservation(
  reservationId: string,
): Promise<PadWaitlistRow> {
  const row = (await readPadWaitlist()).find(
    (r) => r.reservationId === reservationId,
  );
  if (!row) throw new Error("HTTP_404");
  return row;
}

export function padRefundConfirmed(
  receipt: PadRefundReceipt | null | undefined,
  row: PadWaitlistRow,
): boolean {
  return (
    receipt?.reservationId === row.reservationId &&
    receipt.state === "refunded" &&
    receipt.operationStatus === "succeeded" &&
    typeof receipt.refundId === "string" &&
    !!receipt.refundId &&
    typeof receipt.providerRefundId === "string" &&
    !!receipt.providerRefundId &&
    receipt.amountCents === row.depositCents &&
    typeof receipt.confirmedAt === "string"
  );
}
