import type { OperatorRow, Result } from "./types";
import { bffGet } from "./client";

export interface AssignableRolesAvailable {
  state: "available";
  roles: string[];
}

export interface AssignableRolesUnavailable {
  state: "unavailable";
  reason: "contract_absent";
}

export type AssignableRoles = AssignableRolesAvailable | AssignableRolesUnavailable;

export function adaptOperator(wire: unknown): OperatorRow {
  const row = wire as Record<string, unknown> | null;
  return {
    id: String(row?.id ?? row?.userId ?? ""),
    name: String(row?.name ?? row?.displayName ?? row?.email ?? "Operator"),
    email: String(row?.email ?? ""),
    role: String(row?.role ?? "").toUpperCase() || "UNKNOWN",
    status: row?.deactivatedAt ? "suspended" : "active",
    credentialPending: row?.mustChangePassword === true,
    lastActive: typeof row?.lastLoginAt === "string" && row.lastLoginAt ? row.lastLoginAt : "—",
  };
}

export function parseAssignableRoles(wire: unknown): AssignableRoles {
  const roles = (wire as { assignableRoles?: unknown } | null)?.assignableRoles;
  if (!Array.isArray(roles) || roles.length === 0 || !roles.every((role) => typeof role === "string" && role.trim())) {
    // Requested identity contract (B07), absent at aae80ede — fail closed.
    return { state: "unavailable", reason: "contract_absent" };
  }
  const unique = [...new Set(roles.map((role) => (role as string).trim().toUpperCase()))];
  return unique.length
    ? { state: "available", roles: unique }
    : { state: "unavailable", reason: "contract_absent" };
}

export function classifyMutation(
  res: Result<unknown>,
): "confirmed" | "step_up_required" | "session_expired" | "denied" | "rejected" | "uncertain" {
  if (res.status === "success") return "confirmed";
  if (res.status === "empty") return "rejected";
  if (res.error === "step_up_required") return "step_up_required";
  if (res.error === "SESSION_EXPIRED" || res.httpStatus === 401) return "session_expired";
  if (res.httpStatus === 403) return "denied";
  if (res.httpStatus !== undefined && res.httpStatus >= 400 && res.httpStatus < 500) return "rejected";
  if (res.error === "NETWORK" || (res.httpStatus !== undefined && res.httpStatus >= 500)) return "uncertain";
  return "uncertain";
}

export interface CreateStaffResponse {
  accountId: string;
  email: string;
  role: string;
  delivery: "requested_unconfirmed" | "returned_nonprod" | "unknown";
}

export function adaptCreateStaffResponse(wire: unknown): CreateStaffResponse {
  const response = wire as { user?: Record<string, unknown>; credentialDelivery?: unknown } | null;
  const delivery = response?.credentialDelivery === "email"
    ? "requested_unconfirmed"
    : response?.credentialDelivery === "response"
      ? "returned_nonprod"
      : "unknown";
  return {
    accountId: String(response?.user?.id ?? ""),
    email: String(response?.user?.email ?? ""),
    role: String(response?.user?.role ?? "").toUpperCase(),
    delivery,
  };
}

export type OperatorEmailLookup =
  | { state: "found"; row: OperatorRow }
  | { state: "not_found" }
  | { state: "denied" }
  | { state: "unavailable" };

export async function lookupOperatorByEmail(email: string): Promise<OperatorEmailLookup> {
  const result = await bffGet<{ staff: unknown[] }>(
    "identity/api/admin/staff",
    () => ({ staff: [] }),
  );
  if (result.status === "error") {
    return result.error === "HTTP_403" ? { state: "denied" } : { state: "unavailable" };
  }
  if (result.status === "empty") return { state: "not_found" };
  const matching = result.data.staff.find((row) => {
    const candidate = (row as { email?: unknown })?.email;
    return typeof candidate === "string" && candidate.toLowerCase() === email.toLowerCase();
  });
  return matching ? { state: "found", row: adaptOperator(matching) } : { state: "not_found" };
}
