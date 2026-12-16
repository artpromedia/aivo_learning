import { adminDashboardsV3Enabled } from "@/lib/admin/admin-dashboards-v3";
import { renderHome } from "@/components/admin/v3/home/renderHome";
import { orgAdminContext } from "@/lib/admin/org-admin-v2";
import { OrgHome } from "@/components/admin/v2/home/Home";
import { LaunchEntry } from "@/components/district-launch/LaunchEntry";
import { redirect } from "next/navigation";
import { isCustomerAdminRole, parseAcademicPeriod } from "@aivo/admin-contracts";
import { getSession } from "@/lib/auth/session";
import { buildCustomerAdminDashboard } from "@/lib/admin-dashboard/build-dashboard";
import { AdminDashboardShell } from "@/components/admin/dashboard/AdminDashboardShell";
import { AdminMethodologyDrawer } from "@/components/admin/dashboard/AdminMethodologyDrawer";
import { PermissionChangedState } from "@/components/admin/dashboard/PermissionChangedState";
import { DistrictFirstRunChecklist } from "@/components/admin/DistrictFirstRunChecklist";

export const dynamic = "force-dynamic";

/**
 * Customer-admin command center (redesign Phase 6). Server component:
 *   1. verify the session,
 *   2. resolve the customer role + authoritative scope FROM the session,
 *   3. validate the academic period from the URL (bad input falls back),
 *   4. build the role-filtered view model (only authorized sources are
 *      read; one failed source degrades one card),
 *   5. render the shared shell — three role compositions, one anatomy.
 *
 * No broad raw dataset reaches the browser: the view model carries only
 * what renders. Platform roles are never served here — they live on the
 * isolated control plane and enter customer consoles only through audited
 * impersonation (which arrives holding a customer role).
 */
export default async function AdminOverviewPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string; school?: string }>;
}) {
  const session = await getSession();
  if (!session) redirect("/signin");
  if (session.role === "sponsor_admin") redirect("/admin/sponsor");
  // Platform roles are never served here (they live on the isolated control
  // plane and enter customer consoles only via audited impersonation, which
  // arrives holding a customer role) — same rule the layouts enforce.
  if (!isCustomerAdminRole(session.role)) redirect("/signin");
  const params = await searchParams;
  const period = parseAcademicPeriod(params.period);
  // `?school=` is a campus PREFERENCE for multi-school admins — the resolver
  // validates it against the session's durable assignment set and fails
  // closed on anything unlisted (school-scope canonicalization).
  if (session.role === "sped_lead" && await adminDashboardsV3Enabled()) {
    const home = await renderHome(session, period, params.school ?? null);
    return home ?? (
      <PermissionChangedState
        titleKey={session.tenantId ? "admin.deniedTitle" : "admin.dashboard.noTenant.title"}
        bodyKey={session.tenantId ? "admin.deniedBody" : "admin.dashboard.noTenant.body"}
        safeHref={session.tenantId ? "/admin" : "/signin"}
        safeLabelKey={session.tenantId ? "admin.dashboard.header.fallbackWorkspace" : "admin.dashboard.noTenant.cta"}
      />
    );
  }
  const vm = await buildCustomerAdminDashboard(session, period, {
    requestedSchoolId: params.school ?? null,
  });
  if (!vm) {
    // A customer-admin session WITHOUT an organization context (no tenant
    // claim) gets an explained state inside the shell — nothing is fetched,
    // nothing zeros, navigation stays usable.
    return (
      <PermissionChangedState
        titleKey="admin.dashboard.noTenant.title"
        bodyKey="admin.dashboard.noTenant.body"
        safeHref="/signin"
        safeLabelKey="admin.dashboard.noTenant.cta"
      />
    );
  }

  // District/sponsor admins additionally get the compliance methodology
  // drawer (SPEC §12) — the truthful "why there is no score yet" record.
  const context = await orgAdminContext();
  const Dashboard = context && context.session.role === vm.role &&
    context.session.tenantId === vm.scope.tenantId ? OrgHome : AdminDashboardShell;
  return (
    <Dashboard vm={vm}>
      {vm.role === "district_admin" && <DistrictFirstRunChecklist />}
      {vm.role === "district_admin" && <LaunchEntry area="district" />}
      {vm.role === "school_admin" && !!vm.scope.schoolId && <LaunchEntry area="school" school={vm.scope.schoolId} />}
      {vm.complianceDetail ? <AdminMethodologyDrawer compliance={vm.complianceDetail} /> : null}
    </Dashboard>
  );
}
