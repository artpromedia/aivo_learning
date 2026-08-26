import { resolveSchoolPageScope } from "@/lib/admin/school-scope";
import { SchoolSpedWorkspace } from "@/components/admin/SchoolSpedWorkspace";

/**
 * SPED interventions console — MTSS tier histogram + most-recent rows
 * from the school's `interventions` table (admin design docs 02/08).
 *
 * Reachable by SCHOOL_ADMIN (principals) and SPED_LEAD (school-scoped
 * special-education administrators). The `/admin/school` layout gates the
 * section; the backend re-authorizes role + ORGANIZATION + SCHOOL
 * independently on the shared `/admin/schools/:id/overview` read model.
 *
 * The campus comes from the canonical school-scope resolution (verified
 * session claims — primary `schoolId` + durable `availableSchoolIds`;
 * `?school=` validated against that set) — never from the tenant id
 * (school-scope canonicalization).
 */
export default async function SchoolSpedInterventionsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { session, schoolId } = await resolveSchoolPageScope(searchParams);
  return (
    <SchoolSpedWorkspace
      schoolId={schoolId}
      viewerRole={session?.role === "school_admin" ? "school_admin" : "sped_lead"}
      section="interventions"
    />
  );
}
