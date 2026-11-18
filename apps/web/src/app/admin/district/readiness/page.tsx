import { getTranslations } from "next-intl/server";
import { AdminNotConfiguredPanel } from "@/components/admin/ui/AdminStatePanels";
import { DistrictReadinessClient } from "@/components/admin/district-readiness/DistrictReadinessClient";
import { getSession } from "@/lib/auth/session";
import { isWebTenantFlagEnabled } from "@/server/services/tenant-flags";

/**
 * District Readiness Center (syllabus-sync S2, districtReadinessCenter
 * flag). Role + deployment gating is inherited from the district admin
 * segment layout; the tenant-effective flag (with platform kill-switch
 * precedence) decides whether this surface exists — off renders the
 * labeled disabled state (admin surface: labeled, never silently dead).
 */
export default async function DistrictReadinessPage() {
  const session = await getSession();
  const enabled = await isWebTenantFlagEnabled(session?.tenantId, "districtReadinessCenter");
  if (!enabled) {
    const t = await getTranslations("admin.readiness");
    return <AdminNotConfiguredPanel title={t("disabledTitle")} body={t("disabledBody")} />;
  }
  return <DistrictReadinessClient />;
}
