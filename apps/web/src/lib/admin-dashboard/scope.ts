/**
 * Authoritative scope resolution (redesign Phase 5/6).
 *
 * The scope a dashboard is built for comes EXCLUSIVELY from the verified
 * session — never from query params, request bodies, or component props.
 * Registry intent never grants access: the source list for a role is
 * intersected with this verified scope before any reader runs.
 */
import type { SessionData } from "@/lib/auth/session";
import { isCustomerAdminRole, type CustomerAdminRole } from "@aivo/admin-contracts";
import type { CustomerAdminScope } from "./types";

export interface ResolvedCustomerAdmin {
  role: CustomerAdminRole;
  scope: CustomerAdminScope;
}

/**
 * Resolve the customer-admin role + scope from a verified session, or null
 * when the session does not belong to a customer admin (the page then
 * redirects — nothing is fetched for a role this dashboard does not serve).
 *
 * orgKind starts as "district" and is REFINED by the organizationSummary
 * source (the tenant row's type) once read — terminology is data from the
 * tenant record, never a client-supplied hint.
 */
export function resolveCustomerAdmin(session: SessionData | null): ResolvedCustomerAdmin | null {
  if (!session) return null;
  if (!isCustomerAdminRole(session.role)) return null;
  const tenantId = session.tenantId;
  if (!tenantId) return null;
  const role = session.role;
  if (role === "district_admin") {
    return {
      role,
      scope: { kind: "organization", tenantId, orgKind: "district", displayName: null },
    };
  }
  if (role === "school_admin") {
    return {
      role,
      scope: { kind: "school", tenantId, schoolId: tenantId, orgKind: "district", displayName: null },
    };
  }
  // sped_lead — caseload-scoped within their school tenant.
  return {
    role,
    scope: { kind: "caseload", tenantId, schoolId: tenantId, orgKind: "district", displayName: null },
  };
}
