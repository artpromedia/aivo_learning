import { getSession } from "@/lib/auth/session";
import { SchoolClasses } from "@/components/admin/SchoolClasses";

/**
 * School classes page. A school admin's tenantId IS their school id; pass it to
 * the school-scoped classrooms endpoint (the backend rejects any other id).
 */
export default async function SchoolClassesPage() {
  const session = await getSession();
  return <SchoolClasses schoolId={session?.tenantId ?? null} />;
}
