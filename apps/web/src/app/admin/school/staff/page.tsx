import { getTranslations } from "next-intl/server";
import { SchoolStaff } from "@/components/admin/SchoolStaff";
import { SchoolCampusScope } from "@/components/admin/SchoolCampusScope";
import { PermissionDenied } from "@/components/states/PermissionDenied";
import { resolveSchoolPageScope } from "@/lib/admin/school-scope";

/**
 * School staff (teachers) page. Principal-only by design — the backend gate
 * (services/identity-svc/src/hooks/require-school-admin.ts) admits
 * SCHOOL_ADMIN, SPED_LEAD and DISTRICT_ADMIN by ROLE, but the StaffRead
 * permission boundary keeps SPED leads out of staff management, and
 * PLATFORM_ADMIN is not admitted at all (P0-4 — operators arrive only via
 * audited impersonation). The shell gates this nav item out for SPED leads;
 * if one navigates directly we render permission-denied instead of a
 * misleading empty list.
 *
 * Campus scoping (Round 3, canonicalized): the campus comes from the ONE
 * shared school-scope resolution — verified session claims (primary
 * `schoolId` + durable `availableSchoolIds`), with `?school=` honored only
 * as a member of that set (an unlisted id fails closed, never silently
 * swapped) — and identity-svc re-verifies via hasSchoolAssignment anyway.
 * Single-assignment admins now resolve their REAL campus id too, instead of
 * falling back to the tenant id.
 */
export default async function SchoolStaffPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { session, schoolId, availableSchoolIds } = await resolveSchoolPageScope(searchParams);
  if (session?.role === "sped_lead") {
    const t = await getTranslations("admin");
    return (
      <div className="mx-auto max-w-md py-10">
        <PermissionDenied title={t("deniedTitle")} body={t("deniedBody")} />
      </div>
    );
  }
  const showSwitcher = availableSchoolIds.length >= 2 && schoolId;
  return (
    <>
      {showSwitcher ? <SchoolCampusScope basePath="/admin/school/staff" current={schoolId} /> : null}
      <SchoolStaff schoolId={schoolId} />
    </>
  );
}
