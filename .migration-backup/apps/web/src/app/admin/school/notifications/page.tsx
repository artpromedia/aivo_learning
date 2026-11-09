import { resolveSchoolPageScope } from "@/lib/admin/school-scope";
import { SchoolNotifications } from "@/components/admin/SchoolNotifications";

/**
 * School notifications page. The campus comes from the canonical
 * school-scope resolution (verified session claims; `?school=` validated
 * against the durable assignment set) — never from the tenant id.
 */
export default async function SchoolNotificationsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { schoolId } = await resolveSchoolPageScope(searchParams);
  return <SchoolNotifications schoolId={schoolId} />;
}
