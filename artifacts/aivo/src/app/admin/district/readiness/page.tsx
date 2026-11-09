import { getTranslations } from "next-intl/server";
import { resolveEnterpriseFlags } from "@aivo/feature-flags";
import { AdminNotConfiguredPanel } from "@/components/admin/ui/AdminStatePanels";
import { DistrictReadinessClient } from "@/components/admin/district-readiness/DistrictReadinessClient";

/**
 * District Readiness Center (syllabus-sync S2, districtReadinessCenter
 * flag). Role + deployment gating is inherited from the district admin
 * segment layout; the flag decides whether this surface exists at all —
 * off renders the labeled disabled state (admin surface: labeled, never
 * silently dead).
 */
export default async function DistrictReadinessPage() {
  const flags = resolveEnterpriseFlags(process.env as Record<string, string | undefined>);
  if (!flags.districtReadinessCenter) {
    const t = await getTranslations("admin.readiness");
    return <AdminNotConfiguredPanel title={t("disabledTitle")} body={t("disabledBody")} />;
  }
  return <DistrictReadinessClient />;
}
