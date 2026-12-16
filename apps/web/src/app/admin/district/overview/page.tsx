import { adminDashboardsV3Enabled } from "@/lib/admin/admin-dashboards-v3";
import { renderHome } from "@/components/admin/v3/home/renderHome";
import { orgAdminContext } from "@/lib/admin/org-admin-v2";
import { OrgHome } from "@/components/admin/v2/home/Home";
import { LaunchEntry } from "@/components/district-launch/LaunchEntry";
import { redirect } from "next/navigation";
import { parseAcademicPeriod } from "@aivo/admin-contracts";
import { getSession } from "@/lib/auth/session";
import { buildCustomerAdminDashboard } from "@/lib/admin-dashboard/build-dashboard";
import { AdminDashboardShell } from "@/components/admin/dashboard/AdminDashboardShell";
import { AdminMethodologyDrawer } from "@/components/admin/dashboard/AdminMethodologyDrawer";
import { ContentCertificationCard } from "./ContentCertificationCard";
import { DistrictFirstRunChecklist } from "@/components/admin/DistrictFirstRunChecklist";

export const dynamic = "force-dynamic";

/**
 * Canonical district overview route (DoD §4) — a stable, bookmarkable URL
 * for the same command center the `/admin` index renders for district
 * admins. One shared architecture, one view model; the district-admin
 * layout gate already enforces the role and the scope comes from the
 * verified session.
 */
export default async function DistrictOverviewPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string }>;
}) {
  const session = await getSession();
  if (!session) redirect("/signin");
  const period = parseAcademicPeriod((await searchParams).period);
  if (await adminDashboardsV3Enabled()) {
    if (session.role !== "district_admin") redirect("/admin");
    const home = await renderHome(session, period, null, <ContentCertificationCard />);
    if (!home) redirect("/admin");
    return home;
  }
  const vm = await buildCustomerAdminDashboard(session, period);
  if (!vm) redirect("/admin");
  if (vm.role !== "district_admin") redirect("/admin");
  const context = await orgAdminContext();
  const Dashboard = context && context.session.role === vm.role &&
    context.session.tenantId === vm.scope.tenantId ? OrgHome : AdminDashboardShell;
  return (
    <Dashboard vm={vm}>
      <DistrictFirstRunChecklist />
      <LaunchEntry area="district" />
      <ContentCertificationCard />
      {vm.complianceDetail ? <AdminMethodologyDrawer compliance={vm.complianceDetail} /> : null}
    </Dashboard>
  );
}
