import * as React from "react";
import { getTranslations } from "next-intl/server";
import { getCurrentUser } from "@/lib/auth/session";
import { PermissionDenied } from "@/components/states/PermissionDenied";

/**
 * School-admin console gate. Both school_admin (principals / general school
 * administrators) and sped_lead (school-scoped special-education
 * administrators) reach `/admin/school/*`; platform_admin may inspect any
 * school. The backend is the real authority — every `/admin/schools/:id/*`
 * route re-checks role + pins the caller to their own school — this is the
 * UX-layer gate.
 */
export default async function SchoolAdminLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (
    user?.role !== "school_admin"
    && user?.role !== "sped_lead"
    && user?.role !== "platform_admin"
  ) {
    const t = await getTranslations("admin");
    return (
      <div className="mx-auto max-w-md py-10">
        <PermissionDenied title={t("deniedTitle")} body={t("deniedBody")} />
      </div>
    );
  }
  return <>{children}</>;
}
