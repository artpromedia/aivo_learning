import { redirect } from "next/navigation";
import { selectSchoolForScope } from "@aivo/admin-contracts";
import { getSession } from "@/lib/auth/session";

/**
 * `/staff/school` — W4 §4.4 school SPED lead home: a TESTED REDIRECT, not a
 * page (route-migration-map.md, Phase 7 addendum).
 *
 * Why a redirect: the canonical school SPED home already exists at
 * `/admin/school/[schoolId]/sped` (`SchoolSpedWorkspaceCanonical` over
 * `getIepSchoolSpedQueues` + `getIepSchoolSpedCaseload`) behind the admin
 * console gate (school_admin / sped_lead). The `(staff)` route-group layout
 * that owns the `/staff/*` URL space admits only teacher/therapist/parent —
 * a real page here could never render for its actual audience without
 * re-gating that shared layout, which would destabilize every existing
 * `(staff)` route. One canonical destination per concept; the W6 §9 target
 * becomes the alias. (Route handlers are not wrapped by layouts, so this
 * redirect works for every signed-in role; the admin layout at the target
 * renders the honest permission screen for wrong roles.)
 *
 * Bulk actions (§4.4 "the only bulk-capable home"): NOT shipped anywhere —
 * services/iep-svc exposes no bulk case-manager-assignment or bulk-reminder
 * endpoint (routes/team.ts is single-membership only), and a §4 control
 * ships only over a real endpoint.
 *
 * School resolution mirrors the SPED pages' canonical selection
 * (school-scope canonicalization): the verified primary `schoolId` claim,
 * else the sole durable assignment, else — for legacy sessions that predate
 * school claims — the tenant id AS AN EXPLICIT ALIAS the target route
 * resolves through the `school_tenant_aliases` mapping (never an equality).
 * With nothing resolvable, land on `/admin` — the role-switched console
 * home — rather than guessing a school.
 */
export async function GET(): Promise<never> {
  const session = await getSession();
  if (!session) redirect("/signin");
  const selection = session.tenantId
    ? selectSchoolForScope({
        primarySchoolId: session.schoolId ?? null,
        availableSchoolIds: session.availableSchoolIds ?? null,
        tenantId: session.tenantId,
        allowLegacyTenantAlias: true,
      })
    : null;
  if (selection?.ok) redirect(`/admin/school/${encodeURIComponent(selection.schoolId)}/sped`);
  redirect("/admin");
}
