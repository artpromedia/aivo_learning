import * as React from "react";
import { getTranslations } from "next-intl/server";
import { getCurrentUser } from "@/lib/auth/session";
import { PermissionDenied } from "@/components/states/PermissionDenied";
import { SCHOOL_CONSOLE_ROLES } from "@/lib/admin/access";

/**
 * School / program admin console gate. Both school_admin (principals, general
 * school administrators) and sped_lead (school-scoped special-education
 * administrators) reach `/admin/school/*`. The backend is the real authority —
 * every `/admin/schools/:id/*` route re-checks role + pins the caller to their
 * own school — this is the UX-layer gate.
 *
 * `platform_admin` used to be allowed here on the reasoning that an operator
 * "may inspect any school". That is exactly what the audited impersonation
 * workflow is for: it is time-boxed, tied to a support case, visible to the
 * customer through ImpersonationBanner, and every action it produces is
 * attributed to the operator acting-for the school. Ordinary access had none of
 * those properties, so it is gone (design doc 03, packet A2).
 */
export default async function SchoolAdminLayout({ children }: { children: React.ReactNode }) {
  const user = await getCurrentUser();
  if (!user || !SCHOOL_CONSOLE_ROLES.includes(user.role)) {
    const t = await getTranslations("admin");
    return (
      <div className="mx-auto max-w-md py-10">
        <PermissionDenied title={t("deniedTitle")} body={t("deniedBody")} />
      </div>
    );
  }
  return <>{children}</>;
}
