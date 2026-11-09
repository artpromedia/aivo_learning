import "server-only";

/**
 * Verified organization identity for the dashboard header (redesign WS-F).
 *
 * The district's NAME is identity, not analytics: it must not depend on the
 * analytics overview read that backs the KPI widgets. This module resolves
 * the display name + terminology family from identity-svc's membership
 * endpoint (`GET /api/auth/memberships`) — the same JWT-verified,
 * membership-scoped read the workspace switcher uses. During an admin-svc
 * incident the header keeps the real district name; the overview source
 * only REFINES optional analytics metadata (seat limits, deltas).
 *
 * Failure posture: a failed identity read returns null and the caller
 * falls back to the overview-supplied name, then to the localized
 * fallback-workspace label. Nothing here throws.
 */
import type { SessionData } from "@/lib/auth/session";
import type { OrgKind } from "@aivo/admin-contracts";
import { readService } from "./sources/server";

export interface VerifiedTenantIdentity {
  name: string;
  orgKind: OrgKind;
}

interface MembershipWorkspace {
  tenantId?: string;
  tenantName?: string;
  type?: string;
}

/** Same mapping admin-svc applies to the tenant row's `type`. */
export function orgKindFromTenantType(type: string | undefined): OrgKind {
  if (type === "B2B_NONPROFIT") return "nonprofit";
  if (type === "B2B_FOUNDATION") return "foundation";
  return "district";
}

/**
 * Resolve the verified identity of `tenantId` from the session's OWN
 * memberships. Returns null when identity-svc is unreachable, the session
 * cannot be represented downstream, or the tenant is not among the
 * caller's memberships (that last case is a real signal — never invent a
 * name for a tenant the caller does not belong to).
 */
export async function readVerifiedTenantIdentity(
  session: SessionData,
  tenantId: string,
): Promise<VerifiedTenantIdentity | null> {
  const read = await readService<{ workspaces?: MembershipWorkspace[] }>(
    "identity",
    "/api/auth/memberships",
    session,
  );
  if (read.kind === "failed") return null;
  const workspaces = Array.isArray(read.body?.workspaces) ? read.body.workspaces : [];
  const match = workspaces.find((w) => w.tenantId === tenantId);
  if (!match || typeof match.tenantName !== "string" || match.tenantName.length === 0) return null;
  return { name: match.tenantName, orgKind: orgKindFromTenantType(match.type) };
}
