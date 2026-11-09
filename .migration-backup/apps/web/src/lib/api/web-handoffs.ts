import type { Result } from "../contracts/types";
import { HANDOFF_ID, isHandoffDestination } from "../handoff-destination";

export interface WebHandoffReceipt {
  id: string;
  destination: string;
  status: "pending" | "completed" | "expired";
  issuedAt: string;
  expiresAt: string;
  completedAt: string | null;
}
const date = (value: unknown): value is string => typeof value === "string" && Number.isFinite(Date.parse(value)) && new Date(value).toISOString() === value;
export function parseWebHandoff(value: unknown, expectedId?: string): WebHandoffReceipt | null {
  if (!value || typeof value !== "object") return null;
  const outer = value as Record<string, unknown>;
  if (!outer.handoff || typeof outer.handoff !== "object") return null;
  const wire = outer.handoff as Record<string, unknown>;
  if (typeof wire.id !== "string" || !HANDOFF_ID.test(wire.id) || (expectedId && wire.id !== expectedId) ||
    !isHandoffDestination(wire.destination) || !date(wire.issuedAt) || !date(wire.expiresAt) ||
    Date.parse(wire.expiresAt) <= Date.parse(wire.issuedAt)) return null;
  if (wire.status !== "pending" && wire.status !== "completed" && wire.status !== "expired") return null;
  if (wire.status === "completed") {
    if (!date(wire.completedAt) || Date.parse(wire.completedAt) < Date.parse(wire.issuedAt) || Date.parse(wire.completedAt) >= Date.parse(wire.expiresAt)) return null;
  } else if (wire.completedAt !== null) return null;
  return { id: wire.id, destination: wire.destination, status: wire.status, issuedAt: wire.issuedAt, expiresAt: wire.expiresAt, completedAt: wire.completedAt as string | null };
}
export function parseWebHandoffResult(result: Result<unknown>, expectedId?: string, destination?: string): Result<WebHandoffReceipt> {
  if (result.status !== "success") return { status: result.status, error: result.error };
  const data = parseWebHandoff(result.data, expectedId);
  if (!data || (destination && data.destination !== destination)) return { status: "error", error: { code: "INVALID_PAYLOAD", message: "Handoff confirmation unavailable" } };
  return { status: "success", data };
}
