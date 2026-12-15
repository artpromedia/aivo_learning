import "server-only";
import { cache } from "react";
import { getSession } from "@/lib/auth/session";
import { resolveWebTenantFlags } from "@/server/services/tenant-flags";

/**
 * D14 rollout gate for the rebuilt administration dashboards
 * (AIVO_FEATURE_ADMIN_DASHBOARDS_V3; kill switch AIVO_KILL_ADMIN_DASHBOARDS_V3).
 *
 * It answers one question: is the rebuild switched on for the signed-in
 * administrator's tenant. It does not decide who may see a console. That stays
 * where it is today (orgAdminContext for districts and schools, the sponsor
 * page's own check), so a page asks this only after that check has passed.
 *
 * Request-local, and it fails closed: no session, no tenant, a flag read that
 * throws, or any value other than `true` gives `false`, and the current shell,
 * Home and sponsor page render as before. No client-selected tenant or query
 * parameter is read.
 *
 * Read it only where a page chooses between the current and the rebuilt
 * surface: the admin layout (shell), the district and school home pages, and
 * the sponsor page. Components below those take the choice as a prop.
 */
export const adminDashboardsV3Enabled = cache(async (): Promise<boolean> => {
  const session = await getSession();
  const tenantId = typeof session?.tenantId === "string" ? session.tenantId.trim() : "";
  if (!tenantId) return false;
  try {
    const flags = await resolveWebTenantFlags(tenantId);
    return flags.adminDashboardsV3 === true;
  } catch {
    return false;
  }
});
