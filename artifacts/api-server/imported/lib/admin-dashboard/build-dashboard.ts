import "server-only";

/**
 * Customer-admin dashboard orchestrator (redesign Phase 6 + failure-model
 * redesign). page.tsx calls this with the VERIFIED session. Flow:
 *   1. resolve role + scope from the session (never the request),
 *   2. resolve the STABLE organization identity from identity-svc
 *      memberships — the header name must not depend on the analytics
 *      overview (WS-F),
 *   3. intersect registry intent with the verified scope,
 *   4. read ONLY the authorized sources (readers never reject),
 *   5. assemble the pure view model (incidents + page health included).
 *
 * A source that fails degrades its own card; the page always renders.
 */
import { createLogger } from "@aivo/observability";
import type { SessionData } from "@/lib/auth/session";
import type { AcademicPeriod } from "@aivo/admin-contracts";
import { resolveCustomerAdmin } from "./scope";
import { buildViewModel, sourcesForRoleAndScope } from "./registry";
import { readDistrictSources, type DistrictSourceKey } from "./sources/district";
import { readSchoolSources, type SchoolSourceKey } from "./sources/school";
import { readSpedSources, type SpedSourceKey } from "./sources/sped";
import { readVerifiedTenantIdentity } from "./tenant-identity";
import type { CustomerAdminDashboardViewModel, CustomerAdminScope } from "./types";

const log = createLogger("admin-dashboard-build");

/**
 * Detailed per-source diagnostics stay OBSERVABLE even though the customer
 * surface no longer renders them (WS-I rule 4): one structured line per
 * build with the snapshot census, incident count and health word.
 */
function logDiagnostics(vm: CustomerAdminDashboardViewModel): void {
  if (vm.pageHealth === "current" && vm.snapshot.missing.length === 0) return;
  log.info("admin_dashboard_health", {
    role: vm.role,
    tenant_id: vm.scope.tenantId,
    page_health: vm.pageHealth,
    reporting: vm.snapshot.reporting,
    total: vm.snapshot.total,
    missing_sources: vm.snapshot.missing,
    incidents: vm.incidents.length,
    sections_affected: vm.incidents.reduce((n, i) => n + i.affectedCount, 0),
  });
}

export async function buildCustomerAdminDashboard(
  session: SessionData,
  period: AcademicPeriod,
  options?: {
    /** Client-selected campus (`?school=`) — validated by the resolver
     *  against the session's durable assignment set, never trusted. */
    requestedSchoolId?: string | null;
  },
): Promise<CustomerAdminDashboardViewModel | null> {
  const resolved = resolveCustomerAdmin(session, {
    requestedSchoolId: options?.requestedSchoolId ?? null,
  });
  if (!resolved) return null;
  const { role, scope } = resolved;
  // A denied campus selection reads NOTHING (sourcesForRoleAndScope yields
  // no keys for a school/caseload scope without a resolved schoolId) — the
  // dashboard renders its degraded state rather than another campus's data.
  const keys = sourcesForRoleAndScope(role, scope);
  const readAt = new Date().toISOString();

  if (role === "district_admin") {
    const [bag, identity] = await Promise.all([
      readDistrictSources(session, scope.tenantId, keys as readonly DistrictSourceKey[], period),
      readVerifiedTenantIdentity(session, scope.tenantId),
    ]);
    // Identity first (WS-F): the header keeps the real district name during
    // an analytics incident. The overview's organization section only
    // refines what identity could not supply, plus analytics metadata
    // (seat limits) that never belonged to identity.
    const org = bag.organizationSummary;
    let refined: CustomerAdminScope = scope;
    if (identity) {
      refined = { ...scope, orgKind: identity.orgKind, displayName: identity.name };
    } else if (org && org.data) {
      refined = { ...scope, orgKind: org.data.orgKind, displayName: org.data.name };
    }
    const vm = buildViewModel({ role, scope: refined, period, bag, readAt });
    logDiagnostics(vm);
    return vm;
  }
  if (role === "school_admin") {
    const [bag, identity] = await Promise.all([
      readSchoolSources(
        session,
        // The RESOLVED campus only — the registry gate above yields no keys
        // when the campus is unresolved, so the empty-string guard in the
        // reader never fires on a legitimate flow. The tenant id never
        // stands in for a school (school-scope canonicalization).
        scope.schoolId ?? "",
        keys as readonly SchoolSourceKey[],
        "school",
        period,
      ),
      readVerifiedTenantIdentity(session, scope.tenantId),
    ]);
    const refined = identity
      ? { ...scope, displayName: identity.name }
      : bag.schoolSummary?.data
        ? { ...scope, displayName: bag.schoolSummary.data.name }
        : scope;
    const vm = buildViewModel({ role, scope: refined, period, bag, readAt });
    logDiagnostics(vm);
    return vm;
  }
  const [bag, identity] = await Promise.all([
    readSpedSources(session, scope.schoolId ?? "", keys as readonly SpedSourceKey[], period),
    readVerifiedTenantIdentity(session, scope.tenantId),
  ]);
  const refined = identity
    ? { ...scope, displayName: identity.name }
    : bag.schoolSummary?.data
      ? { ...scope, displayName: bag.schoolSummary.data.name }
      : scope;
  const vm = buildViewModel({ role, scope: refined, period, bag, readAt });
  logDiagnostics(vm);
  return vm;
}
