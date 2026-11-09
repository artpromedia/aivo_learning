import type { OperatorRow, Result } from "./types";
import type { AssignableOperatorRole } from "@aivo/security";
import { bffGet } from "./client";

export type AssignableRoles =
  | {
      state: "available";
      provisionable: AssignableOperatorRole[];
      privileged: AssignableOperatorRole[];
    }
  | {
      state: "unavailable";
      reason: "denied" | "unavailable" | "malformed";
    };

export function parseAssignableRolesResponse(wire: unknown): AssignableRoles {
  const roles = (wire as { roles?: unknown } | null)?.roles;
  if (!Array.isArray(roles) || roles.length === 0) {
    return { state: "unavailable", reason: "malformed" };
  }

  const parsed: AssignableOperatorRole[] = [];
  for (const candidate of roles) {
    if (!candidate || typeof candidate !== "object") {
      return { state: "unavailable", reason: "malformed" };
    }
    const row = candidate as Record<string, unknown>;
    if (
      typeof row.role !== "string" ||
      !row.role.trim() ||
      (row.policy !== "credential_invite" && row.policy !== "privileged_seat") ||
      typeof row.provisionable !== "boolean" ||
      typeof row.description !== "string"
    ) {
      return { state: "unavailable", reason: "malformed" };
    }
    parsed.push({
      role: row.role.trim().toUpperCase() as AssignableOperatorRole["role"],
      policy: row.policy,
      provisionable: row.provisionable,
      description: row.description,
    });
  }

  return {
    state: "available",
    provisionable: parsed.filter((role) => role.provisionable && role.policy === "credential_invite"),
    privileged: parsed.filter((role) => !(role.provisionable && role.policy === "credential_invite")),
  };
}

export type CredentialDelivery =
  | { state: "queued" }
  | { state: "failed"; reason: string; retryable: boolean; retryAction: "reset-password" | null }
  | { state: "unknown" };

export function adaptOperator(wire: unknown): OperatorRow {
  const row = wire as Record<string, unknown> | null;
  return {
    id: String(row?.id ?? row?.userId ?? ""),
    name: String(row?.name ?? row?.displayName ?? row?.email ?? "Operator"),
    email: String(row?.email ?? ""),
    role: String(row?.role ?? "").toUpperCase() || "UNKNOWN",
    status: row?.deactivatedAt ? "suspended" : "active",
    credentialPending: row?.mustChangePassword === true,
    manageable: row?.manageable === true,
    lastActive: typeof row?.lastLoginAt === "string" && row.lastLoginAt ? row.lastLoginAt : "—",
  };
}

export function adaptCredentialDelivery(wire: unknown): CredentialDelivery {
  const response = wire as {
    credentialDelivery?: unknown;
    credentialDeliveryReason?: unknown;
    credentialDeliveryRetryable?: unknown;
    credentialDeliveryRetryAction?: unknown;
  } | null;
  if (response?.credentialDelivery === "email_queued") return { state: "queued" };
  if (response?.credentialDelivery === "email_failed") {
    return {
      state: "failed",
      reason: typeof response.credentialDeliveryReason === "string"
        ? response.credentialDeliveryReason
        : "unknown reason",
      retryable: response.credentialDeliveryRetryable === true,
      retryAction: response.credentialDeliveryRetryAction === "reset-password" ? "reset-password" : null,
    };
  }
  return { state: "unknown" };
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
  name: string;
  role: string;
  delivery: CredentialDelivery;
}

export function adaptCreateStaffResponse(wire: unknown): CreateStaffResponse {
  const response = wire as { user?: Record<string, unknown> } | null;
  return {
    accountId: String(response?.user?.id ?? ""),
    email: String(response?.user?.email ?? ""),
    name: String(response?.user?.name ?? ""),
    role: String(response?.user?.role ?? "").toUpperCase(),
    delivery: adaptCredentialDelivery(wire),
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
