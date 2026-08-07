import { getSession } from "@/lib/auth/session";
import { SchoolSpedWorkspace } from "@/components/admin/SchoolSpedWorkspace";

/**
 * SPED interventions console — MTSS tier histogram + most-recent rows
 * from the school's `interventions` table (admin design docs 02/08).
 *
 * Same audience and gating as /admin/school/sped: SCHOOL_ADMIN
 * (principals, read-mostly oversight) and SPED_LEAD. The `/admin/school`
 * layout gates the section; the backend re-checks role + tenant on the
 * shared `/admin/schools/:id/overview` read model.
 *
 * The caller's `session.tenantId` IS their school id in this codebase's
 * convention (SCHOOL_ADMIN and SPED_LEAD are pinned to their school's
 * tenant), so we forward that as the schoolId.
 */
export default async function SchoolSpedInterventionsPage() {
  const session = await getSession();
  return <SchoolSpedWorkspace schoolId={session?.tenantId ?? null} viewerRole={session?.role === "school_admin" ? "school_admin" : "sped_lead"} section="interventions" />;
}
