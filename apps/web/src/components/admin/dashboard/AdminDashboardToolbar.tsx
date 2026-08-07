/**
 * Scope header + toolbar (SPEC §8/§14): org/school name, orgKind chip, role
 * chip, snapshot state + read time, refresh. The period control renders
 * ONLY when the view model is period-aware, as zero-state URL links.
 */
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { ACADEMIC_PERIODS } from "@aivo/admin-contracts";
import type { CustomerAdminDashboardViewModel } from "@/lib/admin-dashboard/types";
import { AdminRefreshButton } from "./AdminRefreshButton";
import { AdminSnapshotStatus } from "./AdminSnapshotStatus";

export async function AdminDashboardToolbar({ vm }: { vm: CustomerAdminDashboardViewModel }) {
  const t = await getTranslations();
  const orgKindLabel = t(`admin.orgKind.${vm.scope.orgKind}`);
  const roleLabel = t(`admin.roles.${vm.role}`);
  return (
    <header className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <h1 className="font-heading text-[26px] font-bold text-ink">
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
        <AdminSnapshotStatus snapshot={vm.snapshot} />
        {vm.periodAware ? (
          <nav aria-label={t("admin.dashboard.toolbar.periodLabel")} className="flex items-center gap-1">
            {ACADEMIC_PERIODS.map((p) => (
              <Link
                key={p}
                href={`/admin?period=${p}`}
                aria-current={vm.period === p ? "true" : undefined}
                className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                  vm.period === p
                    ? "bg-primary text-white"
                    : "border border-default bg-card text-muted hover:text-ink"
                }`}
              >
                {t(`admin.dashboard.period.option.${p}`)}
              </Link>
            ))}
          </nav>
        ) : (
          <span className="rounded-full border border-default bg-surface px-3 py-1.5 text-xs font-semibold text-muted">
            {t("admin.dashboard.period.snapshot")}
          </span>
        )}
        <div className="ms-auto flex items-center gap-2">
          {vm.quickActions.map((action) => (
            <Link
              key={action.id}
              href={action.href}
              className="inline-flex min-h-[44px] items-center rounded-input border border-default bg-card px-4 text-sm font-semibold text-ink transition hover:bg-surface-hover"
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
