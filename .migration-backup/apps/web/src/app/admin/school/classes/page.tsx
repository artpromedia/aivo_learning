import { resolveSchoolPageScope } from "@/lib/admin/school-scope";
import { SchoolClasses } from "@/components/admin/SchoolClasses";

/**
 * School classes page. The campus comes from the canonical school-scope
 * resolution (verified session claims; `?school=` validated against the
 * durable assignment set) — never from the tenant id. The backend
 * re-authorizes organization and school independently.
 */
export default async function SchoolClassesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { schoolId } = await resolveSchoolPageScope(searchParams);
  return <SchoolClasses schoolId={schoolId} />;
}
