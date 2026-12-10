import type { ReactNode } from "react";
import Link from "next/link";
import { getLocale, getTranslations } from "next-intl/server";
import { ACADEMIC_PERIODS } from "@aivo/admin-contracts";
import { CircleAlert, AlertTriangle, CircleDot, Settings2, CircleCheck } from "lucide-react";
import { PermissionDenied } from "@/components/states/PermissionDenied";
import { dashboardReturnPath } from "@/lib/admin-dashboard/navigation";
import { AdminDataStatusIsland } from "@/components/admin/dashboard/AdminDataStatusIsland";
import { AdminHomeViewed } from "@/components/admin/dashboard/AdminHomeViewed";
import { AdminInsightPanel } from "@/components/admin/dashboard/AdminInsightPanel";
import { AdminPageHealthLine } from "@/components/admin/dashboard/AdminPageHealthLine";
import { AdminPrimaryKpiGrid } from "@/components/admin/dashboard/AdminPrimaryKpiGrid";
import { AdminRecentActivity } from "@/components/admin/dashboard/AdminRecentActivity";
import { AdminRefreshButton } from "@/components/admin/dashboard/AdminRefreshButton";
import { AdminRefreshScope } from "@/components/admin/dashboard/AdminRefreshScope";
import { AdminRoleWorkQueue } from "@/components/admin/dashboard/AdminRoleWorkQueue";
import { AdminSecondarySignals } from "@/components/admin/dashboard/AdminSecondarySignals";
import { AdminSessionGuard } from "@/components/admin/dashboard/AdminSessionGuard";
import { ManagedByOrganizationNotice } from "@/components/admin/dashboard/ManagedByOrganizationNotice";
import { ft } from "@/components/admin/dashboard/intl";
import { Headlines, SchoolComparison, Briefing } from "./Measures";
import { homeLabels, validHomeScope, type Dashboard, type Labels } from "./model";
import styles from "./Home.module.css";

type Props = { vm: Dashboard; labels: Labels };

async function Toolbar({ vm, labels }: Props) {
  const t = await getTranslations();
  const resolved = vm.periodResolution;
  const calendar = vm.period === "term" || vm.period === "year";
  const title =
    vm.role === "district_admin"
      ? labels["District overview"]
      : vm.role === "school_admin"
        ? labels["School overview"]
        : labels["Special education overview"];

  return (
    <header className={styles.toolbar}>
      <div>
        <h1>{title}</h1>
        <div className={styles.identity}>
          {vm.scope.displayName && <bdi>{vm.scope.displayName}</bdi>}
          {vm.readOnly && <span>{t("admin.dashboard.header.readOnly")}</span>}
          <AdminPageHealthLine
            health={vm.pageHealth}
            readAt={vm.snapshot.readAt}
            lastVerifiedAt={vm.lastVerifiedAt}
          />
        </div>
      </div>
      <div className={styles.controls}>
        {vm.periodAware ? (
          <nav className={styles.period} aria-label={t("admin.dashboard.toolbar.periodLabel")}>
            {ACADEMIC_PERIODS.map((period) => (
              <Link
                key={period}
                href={dashboardReturnPath(vm.scope, period)}
                prefetch={false}
                aria-current={vm.period === period ? "true" : undefined}
              >
                {t(`admin.dashboard.period.option.${period}`)}
              </Link>
            ))}
          </nav>
        ) : (
          <span>{t("admin.dashboard.period.snapshot")}</span>
        )}
        <AdminRefreshButton />
      </div>
      {vm.periodAware && calendar && resolved && (
        <p role="status" className={styles.window}>
          {resolved.resolved && resolved.termStart && resolved.termEnd
            ? t("admin.dashboard.period.resolvedWindow", { start: resolved.termStart, end: resolved.termEnd })
            : !resolved.resolved
              ? t(
                  resolved.reasonCode === "calendar_unreadable"
                    ? "admin.dashboard.period.calendarUnreadable"
                    : "admin.dashboard.period.noTermCalendar",
                  { days: resolved.windowDays },
                )
              : t("admin.dashboard.state.unavailable")}
        </p>
      )}
    </header>
  );
}

const icons = { critical: CircleAlert, warning: AlertTriangle, notice: CircleDot, setup: Settings2 };

async function Attention({ vm, labels }: Props) {
  const t = await getTranslations();
  // A stale or interrupted read cannot establish that nothing needs action.
  const restricted = vm.kpis.some((kpi) => kpi.state === "permission_limited");
  const clear =
    vm.pageHealth === "current" &&
    vm.allClear &&
    vm.attention.length === 0 &&
    vm.kpis.length > 0 &&
    vm.kpis.every((kpi) => kpi.state === "ok" || kpi.state === "empty" || kpi.state === "not_configured");
  return (
    <section className={styles.card} aria-labelledby="home-attention" id="needs-attention">
      <h2 id="home-attention">{labels["Needs attention"]}</h2>
      {clear && (
        <p className={styles.clear}>
          <CircleCheck size={18} aria-hidden />
          {t("admin.dashboard.attention.allClear")}
        </p>
      )}
      {vm.attention.length > 0 && (
        <ul>
          {vm.attention.map((item) => {
            const tone = item.kind === "setup" ? "setup" : item.severity;
            const Icon = icons[tone];
            return (
              <li
                key={item.id}
                className={styles.exception}
                data-testid="admin-attention-row"
                data-severity={tone}
              >
                <span className={styles.icon}>
                  <Icon size={22} aria-hidden />
                </span>
                <div>
                  <h3>{ft(t, item.title)}</h3>
                  <p>
                    {t(`admin.dashboard.severity.${tone}`)} · {ft(t, item.scope)} · {ft(t, item.impact)}
                  </p>
                  {item.age && <p>{ft(t, item.age)}</p>}
                </div>
                <Link
                  href={item.href}
                  className={styles.action}
                  aria-label={`${ft(t, item.consoleLabel)} · ${ft(t, item.title)}`}
                >
                  {ft(t, item.consoleLabel)}
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {!clear && vm.attention.length === 0 && (
        <p className={styles.notice}>
          {t(
            restricted
              ? "admin.dashboard.panelState.permissionLimited"
              : vm.pageHealth === "stale_data"
                ? "admin.dashboard.attention.allClearStaleNote"
                : "admin.dashboard.panelState.unavailable",
          )}
        </p>
      )}
      {vm.attention.length > 0 && vm.pageHealth !== "current" && (
        <p className={styles.notice}>
          {t(
            vm.pageHealth === "stale_data"
              ? "admin.dashboard.attention.allClearStaleNote"
              : "admin.dashboard.attention.partialChecksNote",
          )}
        </p>
      )}
    </section>
  );
}

/** A server composition. The authenticated registry owns the data and links.
 * Keep operational metrics secondary and preserve the existing launch,
 * compliance and role-specific screens supplied by the owning route. */
export async function OrgHome({ vm, children }: { vm: Dashboard; children?: ReactNode }) {
  const [locale, t] = await Promise.all([getLocale(), getTranslations()]);
  if (!validHomeScope(vm)) {
    return <PermissionDenied title={t("admin.deniedTitle")} body={t("admin.deniedBody")} />;
  }
  const labels = homeLabels(locale);
  const district = vm.role === "district_admin";
  const sped = vm.role === "sped_lead";
  const mainPanels = vm.panels.filter(
    (p) => sped || p.id === "sped-by-school" || p.id === "class-health" || p.id === "completion-trend",
  );
  const otherPanels = vm.panels.filter((p) => !mainPanels.includes(p));
  const otherKpis = vm.kpis.filter((k) => k.id !== "iep-reviews");
  return (
    <AdminRefreshScope>
      <div className={styles.home} data-testid="org-home">
        <AdminSessionGuard />
        <AdminHomeViewed role={vm.role} />
        <Toolbar vm={vm} labels={labels} />
        <AdminDataStatusIsland
          showCoverage
          incidents={vm.incidents}
          pageHealth={vm.pageHealth}
          sectionsReporting={vm.sectionCensus.reporting}
          sectionsCountable={vm.sectionCensus.countable}
          showIepCurrentNote={vm.independentIepCurrent}
          scopeKind={vm.scope.kind}
        />
        <Attention vm={vm} labels={labels} />
        {district && <Briefing vm={vm} labels={labels} />}
        {sped ? (
          vm.kpis.length > 0 && (
            <section className={styles.group}>
              <h2>{labels["Key figures"]}</h2>
              <AdminPrimaryKpiGrid kpis={vm.kpis} />
            </section>
          )
        ) : (
          <Headlines vm={vm} labels={labels} />
        )}
        {(district || mainPanels.length > 0) && (
          <section className={styles.pair} aria-label={t("admin.dashboard.section.panels")}>
            {district && <SchoolComparison labels={labels} />}
            {mainPanels.map((panel) => (
              <AdminInsightPanel key={panel.id} panel={panel} />
            ))}
          </section>
        )}
        {children}
        <div className={styles.pair}>
          {vm.queue && <AdminRoleWorkQueue queue={vm.queue} />}
          {vm.activity && <AdminRecentActivity activity={vm.activity} />}
        </div>
        {vm.quickActions.length > 0 && (
          <div className={styles.controls}>
            {vm.quickActions.map((action) => (
              <Link key={action.id} className={styles.action} href={action.href}>
                {ft(t, action.label)}
              </Link>
            ))}
          </div>
        )}
        {vm.inheritedPolicies.length > 0 && (
          <section className={styles.group}>
            <h2>{t("admin.dashboard.section.managedPolicies")}</h2>
            {vm.inheritedPolicies.map((policy) => (
              <ManagedByOrganizationNotice key={policy.id} policy={policy} />
            ))}
          </section>
        )}
        {!sped && (otherKpis.length > 0 || otherPanels.length > 0) && (
          <details className={styles.card}>
            <summary>{labels["Usage and licences"]}</summary>
            <div className={styles.group}>
              <AdminPrimaryKpiGrid kpis={otherKpis} />
              <div className={styles.pair}>
                {otherPanels.map((panel) => (
                  <AdminInsightPanel key={panel.id} panel={panel} />
                ))}
              </div>
            </div>
          </details>
        )}
        <AdminSecondarySignals signals={vm.signals} />
      </div>
    </AdminRefreshScope>
  );
}
