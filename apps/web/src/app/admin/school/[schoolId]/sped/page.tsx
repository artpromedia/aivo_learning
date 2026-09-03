import { SchoolSpedWorkspaceCanonical } from "@/components/iep-canonical/SchoolSpedWorkspaceCanonical";
import { normalizeWorkspaceTab } from "@/components/iep-canonical/schoolWorkspaceTabs";

/**
 * School SPED workspace (canonical) — the ONE school SPED route
 * `/admin/school/:schoolId/sped` (design handoff 2026-09, Surface B).
 *
 * The retired static `/admin/school/sped/*` tree (the legacy
 * components/admin/SchoolSpedWorkspace.tsx data model) 308-redirects here
 * with `?tab=overview|deadlines|caseload` preserved (P1-11). This route
 * reads ONLY the canonical IEP plane (services/iep-svc), flag-gated per
 * tenant by `iep_canonical_cutover`, and gated the same way as the rest of
 * `/admin/school/*` by `admin/school/layout.tsx`
 * (`SCHOOL_CONSOLE_ROLES` = school_admin, sped_lead). The backend
 * (`requireDurableSchoolScope`) re-checks the caller's DURABLE assignment on
 * every read and write — a same-tenant wrong-campus URL is denied there.
 *
 * `schoolId` is taken from the URL, not the session — this route exists so
 * a school-scoped admin can be linked directly to (or, for a multi-school
 * admin, switch between) a specific school's workspace.
 */
export default async function SchoolSpedWorkspaceCanonicalPage({
  params,
  searchParams,
}: {
  params: Promise<{ schoolId: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const [{ schoolId }, query] = await Promise.all([params, searchParams]);
  return <SchoolSpedWorkspaceCanonical schoolId={schoolId} initialTab={normalizeWorkspaceTab(query.tab)} />;
}
