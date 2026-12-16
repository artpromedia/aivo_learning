import type { ReactNode } from "react";
import { getLocale, getTranslations } from "next-intl/server";
import { ACADEMIC_PERIODS, type AcademicPeriod } from "@aivo/admin-contracts";
import type { SessionData } from "@/lib/auth/session";
import { dashboardReturnPath } from "@/lib/admin-dashboard/navigation";
import { DistrictFirstRunChecklist } from "@/components/admin/DistrictFirstRunChecklist";
import { LaunchEntry } from "@/components/district-launch/LaunchEntry";
import { AdminMethodologyDrawer } from "@/components/admin/dashboard/AdminMethodologyDrawer";
import { AdminHomeViewed } from "@/components/admin/dashboard/AdminHomeViewed";
import { AdminSessionGuard } from "@/components/admin/dashboard/AdminSessionGuard";
import { AdminRefreshScope } from "@/components/admin/dashboard/AdminRefreshScope";
import { AdminRefreshButton } from "@/components/admin/dashboard/AdminRefreshButton";
import { AdminDataStatusIsland } from "@/components/admin/dashboard/AdminDataStatusIsland";
import { readHome } from "./readHome";
import { Overview } from "./Overview";
import { homeCopy } from "./copy";
import styles from "./Overview.module.css";

export async function renderHome(
  session: SessionData,
  period: AcademicPeriod,
  requestedSchoolId: string | null,
  extra?: ReactNode,
) {
  const result = await readHome(session, period, requestedSchoolId);
  if (!result) return null;
  const { status: vm, model, ...availability } = result;
  const [locale, t] = await Promise.all([getLocale(), getTranslations()]);
  const copy = homeCopy(locale);
  const calendar = period === "term" || period === "year";
  const resolved = vm.periodResolution;
  const periodName = vm.periodAware ? t(`admin.dashboard.period.option.${period}`) : copy.snapshot;
  const windowLabel =
    !vm.periodAware || !calendar
      ? periodName
      : resolved?.resolved && resolved.termStart && resolved.termEnd
        ? t("admin.dashboard.period.resolvedWindow", { start: resolved.termStart, end: resolved.termEnd })
        : resolved && !resolved.resolved
          ? t(
              resolved.reasonCode === "calendar_unreadable"
                ? "admin.dashboard.period.calendarUnreadable"
                : "admin.dashboard.period.noTermCalendar",
              { days: resolved.windowDays },
            )
          : t("admin.dashboard.state.unavailable");

  return (
    <AdminRefreshScope>
      <div className={styles.home} data-home={model.home}>
        <AdminSessionGuard />
        <AdminHomeViewed role={vm.role} />
        <header className={styles.toolbar}>
          <div>
            <h1>{copy[model.home]}</h1>
            {model.displayName && <bdi>{model.displayName}</bdi>}
            {vm.readOnly && <span> · {t("admin.dashboard.header.readOnly")}</span>}
          </div>
          {vm.periodAware && (
            <nav className={styles.periods} aria-label={copy.period}>
              {ACADEMIC_PERIODS.map((p) => (
                <a
                  key={p}
                  href={dashboardReturnPath(vm.scope, p)}
                  aria-current={p === period ? "true" : undefined}
                >
                  {t(`admin.dashboard.period.option.${p}`)}
                </a>
              ))}
            </nav>
          )}
          <AdminRefreshButton />
        </header>
        {vm.periodAware && calendar && <p role="status">{windowLabel}</p>}
        <AdminDataStatusIsland
          showCoverage
          incidents={vm.incidents}
          pageHealth={vm.pageHealth}
          sectionsReporting={vm.sectionCensus.reporting}
          sectionsCountable={vm.sectionCensus.countable}
          showIepCurrentNote={vm.independentIepCurrent}
          scopeKind={vm.scope.kind}
        />
        <Overview model={model} locale={locale} period={windowLabel} scope={vm.scope} {...availability} />
        {vm.role === "district_admin" && (
          <>
            <DistrictFirstRunChecklist />
            <LaunchEntry area="district" />
            {extra}
          </>
        )}
        {vm.role === "school_admin" && vm.scope.schoolId && (
          <LaunchEntry area="school" school={vm.scope.schoolId} />
        )}
        {vm.complianceDetail && <AdminMethodologyDrawer compliance={vm.complianceDetail} />}
      </div>
    </AdminRefreshScope>
  );
}
