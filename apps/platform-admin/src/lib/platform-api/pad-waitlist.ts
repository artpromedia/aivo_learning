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
