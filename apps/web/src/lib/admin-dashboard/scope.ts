/**
 * Authoritative scope resolution (redesign Phase 5/6; canonicalized by the
 * school-scope workstream — docs/school-scope-canonicalization.md).
 *
 * The scope a dashboard is built for comes EXCLUSIVELY from the verified
 * session — never from query params, request bodies, or component props.
 * Registry intent never grants access: the source list for a role is
 * intersected with this verified scope before any reader runs.
 *
 * `tenantId` names the CUSTOMER ORGANIZATION; `schoolId` names a SCHOOL
 * RECORD. They are resolved independently and never assumed equal:
 *   - the campus comes from the session's verified school claims
 *     (`schoolId` primary + `availableSchoolIds` durable-assignment set,
 *     both minted by identity-svc from school_admin_assignments);
 *   - a client-requested campus (`?school=`) is a PREFERENCE that must be
 *     a member of the assignment set — an unlisted id fails closed with a
 *     typed denial, it is never silently replaced;
 *   - legacy single-school sessions that predate school claims fall back
 *     to the tenant id AS AN EXPLICIT ALIAS (`schoolIdSource:
 *     "legacy_tenant_alias"`) that the services resolve through the
 *     `school_tenant_aliases` mapping — a mapping key, not an equality.
 */
import type { SessionData } from "@/lib/auth/session";
import {
  isCustomerAdminRole,
  selectSchoolForScope,
  type CustomerAdminRole,
  type ScopeDenial,
} from "@aivo/admin-contracts";
import type { CustomerAdminScope } from "./types";

export interface ResolvedCustomerAdmin {
  role: CustomerAdminRole;
  scope: CustomerAdminScope;
  /**
   * Set when a client-REQUESTED campus failed validation (not assigned /
   * nothing selectable). The scope then carries NO schoolId — downstream
   * source gating yields nothing (fail closed) and the page renders the
   * denial instead of silently serving a different campus.
   */
  campusDenial?: ScopeDenial;
}

export interface ResolveCustomerAdminOptions {
  /**
   * Client-selected campus (`?school=`). Validated against the session's
   * durable assignment set — never trusted.
   */
  requestedSchoolId?: string | null;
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
export function resolveCustomerAdmin(
  session: SessionData | null,
  options?: ResolveCustomerAdminOptions,
): ResolvedCustomerAdmin | null {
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

  // School-scoped roles: resolve the campus from verified claims.
  const selection = selectSchoolForScope({
    requestedSchoolId: options?.requestedSchoolId ?? null,
    primarySchoolId: session.schoolId ?? null,
    availableSchoolIds: session.availableSchoolIds ?? null,
    tenantId,
    allowLegacyTenantAlias: true,
  });
  const kind = role === "school_admin" ? ("school" as const) : ("caseload" as const);
  if (!selection.ok) {
    return {
      role,
      scope: {
        kind,
        tenantId,
        orgKind: "district",
        displayName: null,
        availableSchoolIds: session.availableSchoolIds ?? [],
        schoolIdSource: null,
      },
      campusDenial: selection,
    };
  }
  return {
    role,
    scope: {
      kind,
      tenantId,
      schoolId: selection.schoolId,
      orgKind: "district",
      displayName: null,
      availableSchoolIds: session.availableSchoolIds ?? [],
      schoolIdSource: selection.source,
    },
  };
}
