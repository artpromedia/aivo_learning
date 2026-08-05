import { getSession } from "@/lib/auth/session";
import { SchoolIntegrationsClient } from "./SchoolIntegrationsClient";

/**
 * School Classroom Sync console (design handoff S1–S4). The surface itself is
 * the "use client" component beside this file; this wrapper exists only
 * because the class/learner pickers call the school-scoped admin routes
 * (`/admin/schools/:id/*`), and — as on every other school console page — a
 * school admin's schoolId IS their session tenantId, readable only server-side.
 * Every classroom-sync read/write is session-scoped and SCHOOL_ADMIN-authorized
 * by integration-svc; the backend, not this prop, is the authority.
 */
export default async function SchoolIntegrationsPage() {
  const session = await getSession();
  return <SchoolIntegrationsClient schoolId={session?.tenantId ?? null} />;
}
