import { getTranslations } from "next-intl/server";
import { getSession } from "@/lib/auth/session";
import { SchoolStaff } from "@/components/admin/SchoolStaff";
import { SchoolCampusScope } from "@/components/admin/SchoolCampusScope";
import { PermissionDenied } from "@/components/states/PermissionDenied";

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
 * Campus scoping (Round 3): multi-school admins get the campus scope bar;
 * everyone else keeps the original single-school behavior (school id pinned
 * from the verified session).
 */
export default async function SchoolStaffPage({
  searchParams,
}: {
  searchParams: Promise<{ school?: string }>;
}) {
  const session = await getSession();
  if (session?.role === "sped_lead") {
    const t = await getTranslations("admin");
    return (
      <div className="mx-auto max-w-md py-10">
        <PermissionDenied title={t("deniedTitle")} body={t("deniedBody")} />
      </div>
    );
  }
  // Campus scope (Round 3): a multi-school admin's VERIFIED assignment set
  // lives on the session (identity token `availableSchoolIds`). The URL's
  // `?school=` is honored only when the session's set contains it — and
  // identity-svc re-verifies the override via hasSchoolAssignment anyway.
  // Single-assignment admins keep the original behavior untouched.
  const available = session?.availableSchoolIds ?? [];
  let campus: string | null = null;
  if (available.length >= 2) {
    const requested = (await searchParams).school;
    campus =
      requested && available.includes(requested)
        ? requested
        : session?.schoolId && available.includes(session.schoolId)
          ? session.schoolId
          : available[0];
  }
  return (
    <>
      {campus ? <SchoolCampusScope basePath="/admin/school/staff" current={campus} /> : null}
      <SchoolStaff schoolId={campus ?? session?.tenantId ?? null} />
    </>
  );
}
