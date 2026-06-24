import { getTranslations } from "next-intl/server";
import { getSession } from "@/lib/auth/session";
import { SchoolStaff } from "@/components/admin/SchoolStaff";
import { PermissionDenied } from "@/components/states/PermissionDenied";

/**
 * School staff (teachers) page. Principal-only by design — `requireSchoolAdmin`
 * on the backend (services/identity-svc/src/hooks/require-school-admin.ts)
 * admits SCHOOL_ADMIN, DISTRICT_ADMIN, and PLATFORM_ADMIN but NOT SPED_LEAD.
 * The shell already gates this nav item out for SPED leads; if one navigates
 * directly we render permission-denied instead of a misleading empty list.
 *
 * For SCHOOL_ADMIN the school id is pinned from their JWT (no schoolId needed
 * in the URL). For PLATFORM_ADMIN inspecting a school, the session tenantId is
 * forwarded as a query param so the identity-svc handler can target the right
 * school. The school layout already gates this route to the school console.
 */
export default async function SchoolStaffPage() {
  const session = await getSession();
  if (session?.role === "sped_lead") {
    const t = await getTranslations("admin");
    return (
      <div className="mx-auto max-w-md py-10">
        <PermissionDenied title={t("deniedTitle")} body={t("deniedBody")} />
      </div>
    );
  }
  return <SchoolStaff schoolId={session?.tenantId ?? null} />;
}
