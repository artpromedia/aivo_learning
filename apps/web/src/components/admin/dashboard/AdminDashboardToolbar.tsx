/**
 * Scope header + toolbar (SPEC §8/§14): org/school name, orgKind chip, role
 * chip, page health in customer words + read time, refresh. The period
 * control renders ONLY when the view model is period-aware, as zero-state
 * URL links. The h1 identity comes from verified session/tenant metadata
 * (WS-F) — it stays the real district name during an analytics incident.
 */
import { getTranslations } from "next-intl/server";
import { ACADEMIC_PERIODS } from "@aivo/admin-contracts";
import { TriangleAlert } from "lucide-react";
import type { CustomerAdminDashboardViewModel } from "@/lib/admin-dashboard/types";
import { AdminPageHealthLine } from "./AdminPageHealthLine";
import { AdminRefreshButton } from "./AdminRefreshButton";
import { AdminPeriodRange } from "./AdminPeriodRange";
import { AdminDashboardQuickActions } from "./AdminDashboardQuickActions";

export async function AdminDashboardToolbar({ vm }: { vm: CustomerAdminDashboardViewModel }) {
  const t = await getTranslations();
  const orgKindLabel = t(`admin.orgKind.${vm.scope.orgKind}`);
  const roleLabel = t(`admin.roles.${vm.role}`);
  return (
    <header className="admin-dashboard-scope flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="font-heading text-2xl font-bold leading-tight tracking-[-0.015em] text-ink sm:text-3xl">
          {vm.scope.displayName ?? t("admin.dashboard.header.fallbackWorkspace")}
        </h1>
        <span className="rounded-full border border-default bg-surface px-2.5 py-0.5 text-xs font-semibold text-muted">
          {orgKindLabel}
        </span>
        <span className="rounded-full border border-primary/30 bg-primary/5 px-2.5 py-0.5 text-xs font-semibold text-primary">
          {roleLabel}
        </span>
        {vm.readOnly ? (
          <span className="rounded-full border border-default bg-surface px-2.5 py-0.5 text-xs font-semibold text-muted">
            {t("admin.dashboard.header.readOnly")}
          </span>
        ) : null}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <AdminPageHealthLine
          health={vm.pageHealth}
          readAt={vm.snapshot.readAt}
          lastVerifiedAt={vm.lastVerifiedAt}
        />
        {vm.periodAware ? (
          <div className="admin-period-row flex min-w-0 max-w-full items-center gap-1 sm:flex-1">
            <AdminPeriodRange
              label={t("admin.dashboard.toolbar.periodLabel")}
              options={ACADEMIC_PERIODS.map((p) => ({
                href: `/admin?${new URLSearchParams({
                  period: p,
                  ...(vm.scope.schoolIdSource === "selected" && vm.scope.schoolId
                    ? { school: vm.scope.schoolId }
                    : {}),
                })}`,
                current: vm.period === p,
                label: t(`admin.dashboard.period.option.${p}`),
              }))}
            />
            {vm.periodResolution && (vm.period === "term" || vm.period === "year") ? (
              vm.periodResolution.resolved && vm.periodResolution.termStart ? (
                // Read-back truth: the REAL calendar window that was applied.
                <span className="admin-period-status ms-1 shrink-0 whitespace-nowrap rounded-full border border-default bg-surface px-2.5 py-1 text-xs font-semibold text-muted" role="status">
                  {t("admin.dashboard.period.resolvedWindow", {
                    start: vm.periodResolution.termStart,
                    end: vm.periodResolution.termEnd ?? vm.periodResolution.termStart,
                  })}
                </span>
              ) : !vm.periodResolution.resolved ? (
                // Honest non-resolution: no term calendar → fixed fallback,
                // stated in words. Never a silently pretended term.
                <span className="admin-period-status admin-period-warning ms-1 shrink-0 whitespace-nowrap rounded-full border border-warning/40 bg-warning/10 px-2.5 py-1 text-xs font-semibold text-warning" role="status">
                  <TriangleAlert aria-hidden="true" className="admin-period-warning-icon me-1 hidden size-3.5 align-text-bottom" />
                  {t(
                    vm.periodResolution.reasonCode === "calendar_unreadable"
                      ? "admin.dashboard.period.calendarUnreadable"
                      : "admin.dashboard.period.noTermCalendar",
                    { days: vm.periodResolution.windowDays },
                  )}
                </span>
              ) : null
            ) : null}
          </div>
        ) : (
          <span className="rounded-full border border-default bg-surface px-3 py-1.5 text-xs font-semibold text-muted">
            {t("admin.dashboard.period.snapshot")}
          </span>
        )}
        <div className="ms-auto flex flex-wrap items-center gap-2">
          <AdminDashboardQuickActions vm={vm} />
          <AdminRefreshButton />
        </div>
      </div>
    </header>
  );
}
