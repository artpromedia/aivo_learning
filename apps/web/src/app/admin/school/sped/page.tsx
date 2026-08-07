import { getSession } from "@/lib/auth/session";
import { SchoolSpedWorkspace } from "@/components/admin/SchoolSpedWorkspace";

/**
 * SPED workspace landing — SCHOOL-SPED-001.
 *
 * Reachable by SCHOOL_ADMIN (principals) and SPED_LEAD (school-scoped
 * special-education administrators). The `/admin/school` layout already
 * gates the section; the backend re-checks role + tenant. SPED_LEAD is
 * admitted on the `/admin/schools/:id/overview` admin-svc route as of
 * Inc 25 — same shape, same security boundary.
 *
 * The caller's `session.tenantId` IS their school id in this codebase's
 * convention (SCHOOL_ADMIN and SPED_LEAD are pinned to their school's
 * tenant), so we forward that as the schoolId. Multi-school admins
 * default to their primary school via the JWT's `schoolId` claim
 * (additive `availableSchoolIds` claim from Inc 23 will drive a
 * switcher in a later increment).
 */
export default async function SchoolSpedPage() {
  const session = await getSession();
  return <SchoolSpedWorkspace schoolId={session?.tenantId ?? null} viewerRole={session?.role === "school_admin" ? "school_admin" : "sped_lead"} section="overview" />;
}
