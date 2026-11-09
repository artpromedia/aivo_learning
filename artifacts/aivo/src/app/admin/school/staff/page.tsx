import { getTranslations } from "next-intl/server";
import { SchoolStaff } from "@/components/admin/SchoolStaff";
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
 * The campus scope BAR is not mounted here: app/admin/school/layout.tsx
 * renders it once for every school console (admin-estate pass), which is
 * what makes campus survive navigation between learners, staff and SPED.
 */
export default async function SchoolStaffPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ session, schoolId }, params] = await Promise.all([
    resolveSchoolPageScope(searchParams),
    searchParams,
  ]);
  // The jump palette's staff hits open this directory pre-filtered
  // (?q=<name>) because no staff detail route exists — the chip in the
  // palette says "in directory", and the directory keeps that promise.
  const rawQ = params.q;
  const initialQuery = typeof rawQ === "string" ? rawQ : Array.isArray(rawQ) ? (rawQ[0] ?? null) : null;
  if (session?.role === "sped_lead") {
    const t = await getTranslations("admin");
    return (
      <div className="mx-auto max-w-md py-10">
        <PermissionDenied title={t("deniedTitle")} body={t("deniedBody")} />
      </div>
    );
  }
  return <SchoolStaff schoolId={schoolId} initialQuery={initialQuery} />;
}
