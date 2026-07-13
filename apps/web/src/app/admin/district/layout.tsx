import * as React from "react";
import { getTranslations } from "next-intl/server";
import { districtEnterpriseModeEnabled } from "@aivo/feature-flags";
import { getCurrentUser } from "@/lib/auth/session";
import { PermissionDenied } from "@/components/states/PermissionDenied";
import { EmptyState } from "@/components/states/EmptyState";

/**
 * District-admin console gate, in two layers:
 *
 * 1. Deployment gate — the whole `/admin/district/*` console exists only when
 *    district enterprise mode is enabled for this deployment
 *    (AIVO_FEATURE_DISTRICT_ENTERPRISE_MODE, resolved server-side via
 *    @aivo/feature-flags; ON by default outside production, opt-in via the
 *    enterprise configmap in production — matching the tenant-svc/admin-svc
 *    route gates, which 404 the backing APIs when off). When off we render an
 *    honest "not enabled" state instead of pages whose APIs are absent.
 *
 * 2. Role gate — only district_admin (and platform_admin, who may inspect any
 *    district) may reach the console; everyone else — including school
 *    admins — gets PermissionDenied. The backend is the real authority
 *    (every `/api/district/*` route re-checks the role + tenant scope); this
 *    is the UX-layer gate so the pages never render for the wrong role.
 */
export default async function DistrictAdminLayout({ children }: { children: React.ReactNode }) {
  if (!districtEnterpriseModeEnabled(process.env as Record<string, string | undefined>)) {
    return (
      <div className="mx-auto max-w-md py-10">
        <EmptyState
          variant="compact"
          title="District tools aren't enabled"
          body="District enterprise mode is not enabled for this deployment, so the district admin console and its APIs are switched off. An AIVO platform operator can enable it with the AIVO_FEATURE_DISTRICT_ENTERPRISE_MODE flag."
        />
      </div>
    );
  }
  const user = await getCurrentUser();
  if (user?.role !== "district_admin" && user?.role !== "platform_admin") {
    const t = await getTranslations("admin");
    return (
      <div className="mx-auto max-w-md py-10">
        <PermissionDenied title={t("deniedTitle")} body={t("deniedBody")} />
      </div>
    );
  }
  return <>{children}</>;
}
