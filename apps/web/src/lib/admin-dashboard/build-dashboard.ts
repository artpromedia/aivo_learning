import "server-only";

/**
 * Customer-admin dashboard orchestrator (redesign Phase 6).
 *
 * page.tsx calls this with the VERIFIED session. Flow:
 *   1. resolve role + scope from the session (never the request),
 *   2. intersect registry intent with the verified scope,
 *   3. read ONLY the authorized sources (readers never reject),
 *   4. assemble the pure view model.
 *
 * A source that fails degrades its own card; the page always renders.
 */
import type { SessionData } from "@/lib/auth/session";
import type { AcademicPeriod } from "@aivo/admin-contracts";
import { resolveCustomerAdmin } from "./scope";
import { buildViewModel, sourcesForRoleAndScope } from "./registry";
import { readDistrictSources, type DistrictSourceKey } from "./sources/district";
import { readSchoolSources, type SchoolSourceKey } from "./sources/school";
import { readSpedSources, type SpedSourceKey } from "./sources/sped";
import type { CustomerAdminDashboardViewModel } from "./types";

export async function buildCustomerAdminDashboard(
  session: SessionData,
  period: AcademicPeriod,
): Promise<CustomerAdminDashboardViewModel | null> {
  const resolved = resolveCustomerAdmin(session);
  if (!resolved) return null;
  const { role, scope } = resolved;
  const keys = sourcesForRoleAndScope(role, scope);
  const readAt = new Date().toISOString();

  if (role === "district_admin") {
    const bag = await readDistrictSources(session, scope.tenantId, keys as readonly DistrictSourceKey[], period);
    // Refine terminology + display name from the organization source (data
    // from the tenant record — never a client hint).
    const org = bag.organizationSummary;
    const refined =
      org && org.data
        ? { ...scope, orgKind: org.data.orgKind, displayName: org.data.name }
        : scope;
    return buildViewModel({ role, scope: refined, period, bag, readAt });
  }
  if (role === "school_admin") {
    const bag = await readSchoolSources(
      session,
      scope.schoolId ?? scope.tenantId,
      keys as readonly SchoolSourceKey[],
      "school",
      period,
    );
    const refined = bag.schoolSummary?.data
      ? { ...scope, displayName: bag.schoolSummary.data.name }
      : scope;
    return buildViewModel({ role, scope: refined, period, bag, readAt });
  }
  const bag = await readSpedSources(session, scope.schoolId ?? scope.tenantId, keys as readonly SpedSourceKey[], period);
  const refined = bag.schoolSummary?.data
    ? { ...scope, displayName: bag.schoolSummary.data.name }
    : scope;
  return buildViewModel({ role, scope: refined, period, bag, readAt });
}
