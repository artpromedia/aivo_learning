import * as React from "react";
import { getTranslations } from "next-intl/server";
import { getCurrentUser } from "@/lib/auth/session";
import { PermissionDenied } from "@/components/states/PermissionDenied";

/**
 * District-admin console gate. Only district_admin (and platform_admin, who may
 * inspect any district) may reach `/admin/district/*`; everyone else — including
 * school admins — gets PermissionDenied. The backend is the real authority
 * (every `/api/district/*` route re-checks the role + tenant scope); this is the
 * UX-layer gate so the pages never render for the wrong role.
 */
export default async function DistrictAdminLayout({ children }: { children: React.ReactNode }) {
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
