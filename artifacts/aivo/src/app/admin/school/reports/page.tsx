import { resolveSchoolPageScope } from "@/lib/admin/school-scope";
import { SchoolReports } from "@/components/admin/SchoolReports";
import { SchoolServePosture } from "./SchoolServePosture";

/**
 * School reports page. The campus comes from the canonical school-scope
 * resolution (verified session claims; `?school=` validated against the
 * durable assignment set) — never from the tenant id.
 *
 * The serve-posture cards (per-tutor readiness + personalization consent)
 * are server-rendered above the reports console: they read tenant-keyed
 * stores directly (see readSchoolServeSources), so they take the verified
 * organization id alongside the campus for attribution.
 */
export default async function SchoolReportsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { tenantId, schoolId } = await resolveSchoolPageScope(searchParams);
  return (
    <>
      <SchoolServePosture tenantId={tenantId} schoolId={schoolId} />
      <SchoolReports schoolId={schoolId} />
    </>
  );
}
