import { getSession } from "@/lib/auth/session";
import { SchoolReports } from "@/components/admin/SchoolReports";
import { SchoolServePosture } from "./SchoolServePosture";

/**
 * School reports page. A school admin's tenantId IS their school id; pass it to
 * the school-scoped reports endpoints (the backend pins non-platform admins to
 * their own school).
 *
 * The serve-posture cards (per-tutor readiness + personalization consent) are
 * server-rendered above the reports console: they read the school's own
 * stores directly, so they carry their own provenance and read states.
 */
export default async function SchoolReportsPage() {
  const session = await getSession();
  const schoolId = session?.tenantId ?? null;
  return (
    <>
      <SchoolServePosture schoolId={schoolId} />
      <SchoolReports schoolId={schoolId} />
    </>
  );
}
