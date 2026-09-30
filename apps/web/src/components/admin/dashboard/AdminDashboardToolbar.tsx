/**
 * Scope header + toolbar (SPEC §8/§14): org/school name, orgKind chip, role
 * chip, page health in customer words + read time, refresh. The period
 * control renders ONLY when the view model is period-aware, as zero-state
 * URL links. The h1 identity comes from verified session/tenant metadata
 * (WS-F) — it stays the real district name during an analytics incident.
 */
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ACADEMIC_PERIODS } from "@aivo/admin-contracts";
import type { CustomerAdminDashboardViewModel } from "@/lib/admin-dashboard/types";
import { AdminPageHealthLine } from "./AdminPageHealthLine";
import { AdminRefreshButton } from "./AdminRefreshButton";

export async function AdminDashboardToolbar({ vm }: { vm: CustomerAdminDashboardViewModel }) {
  const t = await getTranslations();
  const orgKindLabel = t(`admin.orgKind.${vm.scope.orgKind}`);
  const roleLabel = t(`admin.roles.${vm.role}`);
  return (
    <header className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="font-heading text-[28px] font-bold leading-tight tracking-[-0.015em] text-ink sm:text-[32px]">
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
          <nav
            aria-label={t("admin.dashboard.toolbar.periodLabel")}
            className="flex max-w-full items-center gap-1 overflow-x-auto"
          >
            {ACADEMIC_PERIODS.map((p) => (
              <Link
                key={p}
                href={`/admin?period=${p}`}
                aria-current={vm.period === p ? "true" : undefined}
                className={`inline-flex min-h-[36px] items-center rounded-full px-3.5 text-xs font-bold transition ${
                  vm.period === p
                    ? "bg-ws-pill text-ws-pill-fg"
                    : "border border-default bg-card text-muted hover:bg-ws-pill-hover hover:text-ink"
                }`}
              >
                {t(`admin.dashboard.period.option.${p}`)}
              </Link>
            ))}
            {vm.periodResolution && (vm.period === "term" || vm.period === "year") ? (
              vm.periodResolution.resolved && vm.periodResolution.termStart ? (
                // Read-back truth: the REAL calendar window that was applied.
                <span className="ms-1 rounded-full border border-default bg-surface px-2.5 py-1 text-[11px] font-semibold text-muted" role="status">
                  {t("admin.dashboard.period.resolvedWindow", {
                    start: vm.periodResolution.termStart,
                    end: vm.periodResolution.termEnd ?? vm.periodResolution.termStart,
                  })}
                </span>
              ) : !vm.periodResolution.resolved ? (
                // Honest non-resolution: no term calendar → fixed fallback,
                // stated in words. Never a silently pretended term.
                <span className="ms-1 rounded-full border border-warning/40 bg-warning/10 px-2.5 py-1 text-[11px] font-semibold text-warning" role="status">
                  {t(
                    vm.periodResolution.reasonCode === "calendar_unreadable"
                      ? "admin.dashboard.period.calendarUnreadable"
                      : "admin.dashboard.period.noTermCalendar",
                    { days: vm.periodResolution.windowDays },
                  )}
                </span>
              ) : null
            ) : null}
          </nav>
        ) : (
          <span className="rounded-full border border-default bg-surface px-3 py-1.5 text-xs font-semibold text-muted">
            {t("admin.dashboard.period.snapshot")}
          </span>
        )}
        <div className="ms-auto flex flex-wrap items-center gap-2">
          {vm.quickActions.map((action) => (
            <Link
              key={action.id}
              href={action.href}
              className="inline-flex min-h-[44px] items-center rounded-full border border-default bg-card px-4 text-sm font-bold text-ink transition hover:bg-ws-pill-hover"
            >
              {t(action.label.key, action.label.params)}
            </Link>
          ))}
          <AdminRefreshButton />
        </div>
      </div>
    </header>
  );
}
