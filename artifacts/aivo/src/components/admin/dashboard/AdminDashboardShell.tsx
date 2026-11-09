/**
 * The ONE shared customer-admin dashboard shell (SPEC §3 + failure-model
 * redesign), in RoleHomeShell zone order (R4): scope header → DATA STATUS
 * (the page-level state banner; zero pixels when healthy) → ONE primary
 * action (first attention item) → district priorities (business only) → ≤6
 * KPIs → 2–3 decision panels → role work queue → audited activity →
 * collapsed signals. Three role compositions render through this single
 * shell — the registry entries differ, the anatomy never does.
 *
 * Server component; the client islands are the refresh scope (one shared
 * pending state for every refresh/retry surface) and the data status
 * banner (retry + the page's single polite live region).
 */
import { getTranslations } from "next-intl/server";
import type { CustomerAdminDashboardViewModel } from "@/lib/admin-dashboard/types";
import { selectAdminPrimaryAction } from "@/lib/admin-dashboard/primary-action";
import { AdminHomePrimaryAction } from "./AdminHomePrimaryAction";
import { AdminHomeViewed } from "./AdminHomeViewed";
import { AdminAttentionCenter } from "./AdminAttentionCenter";
import { AdminDashboardSection } from "./AdminDashboardSection";
import { AdminDashboardToolbar } from "./AdminDashboardToolbar";
import { AdminDataStatusIsland } from "./AdminDataStatusIsland";
import { AdminInsightPanel } from "./AdminInsightPanel";
import { AdminPrimaryKpiGrid } from "./AdminPrimaryKpiGrid";
import { AdminRecentActivity } from "./AdminRecentActivity";
import { AdminRefreshScope } from "./AdminRefreshScope";
import { AdminSessionGuard } from "./AdminSessionGuard";
import { AdminRoleWorkQueue } from "./AdminRoleWorkQueue";
import { AdminSecondarySignals } from "./AdminSecondarySignals";
import { ManagedByOrganizationNotice } from "./ManagedByOrganizationNotice";

export async function AdminDashboardShell({
  vm,
  children,
}: {
  vm: CustomerAdminDashboardViewModel;
  /** Optional role-specific extras rendered after the shared anatomy (e.g. the compliance drawer). */
  children?: React.ReactNode;
}) {
  const t = await getTranslations();
  return (
    <AdminRefreshScope>
      <div className="space-y-6">
        <AdminSessionGuard />
        <AdminDashboardToolbar vm={vm} />
        <AdminDataStatusIsland
          incidents={vm.incidents}
          pageHealth={vm.pageHealth}
          sectionsReporting={vm.sectionCensus.reporting}
          sectionsCountable={vm.sectionCensus.countable}
          showIepCurrentNote={vm.independentIepCurrent}
          scopeKind={vm.scope.kind}
        />
        <AdminHomeViewed role={vm.role} />
        <AdminHomePrimaryAction action={selectAdminPrimaryAction(vm)} />
        <AdminAttentionCenter items={vm.attention} allClear={vm.allClear} pageHealth={vm.pageHealth} />
        {vm.kpis.length > 0 ? (
          <AdminDashboardSection title={t("admin.dashboard.section.kpis")}>
            <AdminPrimaryKpiGrid kpis={vm.kpis} />
          </AdminDashboardSection>
        ) : null}
        {vm.panels.length > 0 ? (
          <AdminDashboardSection title={t("admin.dashboard.section.panels")}>
            <div className={`grid grid-cols-1 gap-4 ${vm.panels.length >= 3 ? "xl:grid-cols-3" : "xl:grid-cols-2"}`}>
              {vm.panels.map((panel) => (
                <AdminInsightPanel key={panel.id} panel={panel} />
              ))}
            </div>
          </AdminDashboardSection>
        ) : null}
        {vm.queue || vm.activity ? (
          <div className={`grid grid-cols-1 gap-4 ${vm.queue && vm.activity ? "xl:grid-cols-2" : ""}`}>
            {vm.queue ? <AdminRoleWorkQueue queue={vm.queue} /> : null}
            {vm.activity ? <AdminRecentActivity activity={vm.activity} /> : null}
          </div>
        ) : null}
        {vm.inheritedPolicies.length > 0 ? (
          <AdminDashboardSection title={t("admin.dashboard.section.managedPolicies")}>
            <div className="space-y-3">
              {vm.inheritedPolicies.map((policy) => (
                <ManagedByOrganizationNotice key={policy.id} policy={policy} />
              ))}
            </div>
          </AdminDashboardSection>
        ) : null}
        <AdminSecondarySignals signals={vm.signals} />
        {children}
      </div>
    </AdminRefreshScope>
  );
}
