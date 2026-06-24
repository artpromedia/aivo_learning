import { getSession } from "@/lib/auth/session";
import { SchoolClassroomDetail } from "@/components/admin/SchoolClassroomDetail";

/**
 * School classroom detail. The school id comes from the server session
 * (a school admin's tenantId IS their school id); the classroom id is read
 * client-side from the route. The backend pins non-platform admins to their
 * own school.
 */
export default async function SchoolClassroomPage() {
  const session = await getSession();
  return <SchoolClassroomDetail schoolId={session?.tenantId ?? null} />;
}
