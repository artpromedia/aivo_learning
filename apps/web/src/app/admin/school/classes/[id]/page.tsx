import { readReturnParam } from "@aivo/admin-contracts";
import { resolveSchoolPageScope } from "@/lib/admin/school-scope";
import { CUSTOMER_RETURN_PREFIXES } from "@/lib/admin-dashboard/navigation";
import { SchoolClassroomDetail } from "@/components/admin/SchoolClassroomDetail";

/**
 * School classroom detail. The campus comes from the canonical school-scope
 * resolution (verified session claims; `?school=` validated against the
 * durable assignment set); the classroom id is read client-side from the
 * route. The backend re-authorizes organization and school independently.
 */
export default async function SchoolClassroomPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [scope, query] = await Promise.all([resolveSchoolPageScope(searchParams), searchParams]);
  const dashboardHref = readReturnParam(query, CUSTOMER_RETURN_PREFIXES);
  return <SchoolClassroomDetail schoolId={scope.schoolId} dashboardHref={dashboardHref} />;
}
