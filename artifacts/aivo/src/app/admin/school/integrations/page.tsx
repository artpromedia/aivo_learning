import { resolveSchoolPageScope } from "@/lib/admin/school-scope";
import { SchoolIntegrationsClient } from "./SchoolIntegrationsClient";

/**
 * School Classroom Sync console (design handoff S1–S4). The surface itself is
 * the "use client" component beside this file; this wrapper exists only
 * because the class/learner pickers call the school-scoped admin routes
 * (`/admin/schools/:id/*`), whose campus id comes from the canonical
 * school-scope resolution (verified session claims), readable only
 * server-side. Every classroom-sync read/write is session-scoped and
 * SCHOOL_ADMIN-authorized by integration-svc; the backend, not this prop,
 * is the authority.
 */
export default async function SchoolIntegrationsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { schoolId } = await resolveSchoolPageScope(searchParams);
  return <SchoolIntegrationsClient schoolId={schoolId} />;
}
