import { getSession } from "@/lib/auth/session";
import { EmptyState } from "@/components/states/EmptyState";
import { DistrictSpedCommandCenter } from "@/components/iep-canonical/DistrictSpedCommandCenter";

/**
 * District SPED command center — design_handoff_iep_agent
 * `01-information-architecture.md` `/admin/district/sped`.
 *
 * Same admin console gate as every other `/admin/district/*` page
 * (`admin/district/layout.tsx` — district enterprise mode + `requireRole`
 * pinned to `DISTRICT_CONSOLE_ROLES`). This route additionally reads the
 * CANONICAL IEP plane (services/iep-svc), flag-gated per tenant by
 * `iep_canonical_cutover` — `DistrictSpedCommandCenter` renders the honest
 * "canonical plane not enabled" state itself when that flag is off, the
 * same pattern every other canonical screen in
 * `components/iep-canonical/*` uses.
 *
 * The caller's `session.tenantId` IS their district id in this codebase's
 * convention — the same resolution `/admin/school/sped/page.tsx` uses for
 * `schoolId` (SCHOOL_ADMIN/SPED_LEAD are pinned to their school's tenant;
 * DISTRICT_ADMIN is pinned to their district's tenant the same way).
 */
export default async function DistrictSpedCommandCenterPage() {
  const session = await getSession();
  const districtId = session?.tenantId ?? null;

  if (!districtId) {
    return (
      <div className="mx-auto max-w-lg p-5">
        <EmptyState
          variant="compact"
          title="No district on this session"
          body="This session has no tenant id to scope the district SPED dashboard to. Sign in again as a district administrator."
        />
      </div>
    );
  }

  return <DistrictSpedCommandCenter districtId={districtId} />;
}
