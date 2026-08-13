import { SchoolSpedWorkspaceCanonical } from "@/components/iep-canonical/SchoolSpedWorkspaceCanonical";

/**
 * School SPED workspace (canonical) — design_handoff_iep_agent
 * `01-information-architecture.md` `/admin/school/:schoolId/sped`.
 *
 * Distinct route tree from the pre-existing static `/admin/school/sped`
 * (components/admin/SchoolSpedWorkspace.tsx), which reads a different,
 * non-canonical data model — this dynamic `[schoolId]` route reads ONLY the
 * canonical IEP plane (services/iep-svc), flag-gated per tenant by
 * `iep_canonical_cutover`. Gated the same way as the rest of
 * `/admin/school/*` by `admin/school/layout.tsx`
 * (`SCHOOL_CONSOLE_ROLES` = school_admin, sped_lead); the backend
 * (`requireSchoolScope`) re-checks role on every canonical read.
 *
 * `schoolId` is taken from the URL, not the session — this route exists so
 * a school-scoped admin can be linked directly to (or, for a multi-school
 * admin, switch between) a specific school's workspace, unlike the legacy
 * static route which always resolves the caller's own primary school.
 */
export default async function SchoolSpedWorkspaceCanonicalPage({
  params,
}: {
  params: Promise<{ schoolId: string }>;
}) {
  const { schoolId } = await params;
  return <SchoolSpedWorkspaceCanonical schoolId={schoolId} />;
}
