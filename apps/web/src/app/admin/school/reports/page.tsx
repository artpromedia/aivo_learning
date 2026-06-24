import { getSession } from "@/lib/auth/session";
import { SchoolReports } from "@/components/admin/SchoolReports";

/**
 * School reports page. A school admin's tenantId IS their school id; pass it to
 * the school-scoped reports endpoints (the backend pins non-platform admins to
 * their own school).
 */
export default async function SchoolReportsPage() {
  const session = await getSession();
  return <SchoolReports schoolId={session?.tenantId ?? null} />;
}
