import { getSession } from "@/lib/auth/session";
import { SchoolNotifications } from "@/components/admin/SchoolNotifications";

/**
 * School notifications page. A school admin's tenantId IS their school id; pass
 * it to the school-scoped notifications endpoints (the backend pins
 * non-platform admins to their own school).
 */
export default async function SchoolNotificationsPage() {
  const session = await getSession();
  return <SchoolNotifications schoolId={session?.tenantId ?? null} />;
}
