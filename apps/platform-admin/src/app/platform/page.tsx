import { PlatformHome } from "@/components/dashboard/PlatformHome";
import { controlPlaneEnabled, platformHomeV3Enabled } from "@/lib/control-plane";
import { CommandHome } from "@/components/dashboard/CommandHome";
import { readWorkforceSession } from "@/lib/auth/session";
import { requireConsole } from "@/lib/auth/console";
import { getTranslations } from "next-intl/server";
import { ROLES } from "@/lib/rbac/roles";
import { PageHeader } from "@/components/primitives";
import { ReadOnlyPill, ScopedBanner } from "@/components/ui/StatStrip";
import { buildDashboard } from "@/lib/dashboard/build-dashboard";
import { localizeDashboard, type RegistryTranslator } from "@/lib/dashboard/registry";
import { parsePeriod } from "@/lib/dashboard/types";
import { AttentionCenter } from "@/components/dashboard/AttentionCenter";
import { DashboardToolbar, QuickActions } from "@/components/dashboard/DashboardToolbar";
import { DashboardSection } from "@/components/dashboard/DashboardSection";
import { InsightPanel } from "@/components/dashboard/InsightPanel";
import { PrimaryKpiGrid } from "@/components/dashboard/PrimaryKpiGrid";
import { RecentActivity } from "@/components/dashboard/RecentActivity";
import { RoleWorkQueue } from "@/components/dashboard/RoleWorkQueue";
import { SecondarySignals } from "@/components/dashboard/SecondarySignals";

/**
 * /platform — the role-aware operational command center (command-center spec,
 * Phase 4). Order is fixed and exception-first:
 *
 *   toolbar (period/refresh/snapshot) → Needs attention (or one all-clear
 *   row) → ≤6 primary role KPIs → 2–3 interrogable panels → the role's work
 *   queue → recent audited activity → collapsed background signals.
 *
 * Everything renders from ONE server-built view model: sources the role may
 *  not see are never fetched or serialized, a failed read never prints a
 * number, and every figure carries source + freshness. Pure server component
 * — the only client islands are the refresh button and shell chrome.
 */
export default async function PlatformOverviewPage({
  searchParams,
}: {
  searchParams: Promise<{ period?: string }>;
}) {
  if (await readWorkforceSession()) return null;
  const t = await getTranslations("platformOverview");
  const registryMessages = await getTranslations("platformB.dashboardRegistry");
  const registryT = registryMessages as unknown as RegistryTranslator;
  const session = await requireConsole("overview");
  const meta = ROLES[session.role];
  const team = t(`team.${session.role}`);
  // Server-side validation: anything but 24h/7d/30d/90d falls back to default.
  const period = parsePeriod((await searchParams).period);
  // The home switch selects page content only. With both switches on
  // the control plane keeps its shell and V3 supplies the home.
  const rebuilt = platformHomeV3Enabled();
  if (!rebuilt && controlPlaneEnabled()) return <CommandHome session={session} period={period} />;
  const vm = localizeDashboard(await buildDashboard(session, period), registryT);

  if (rebuilt) return <PlatformHome vm={vm} team={team} />;

  return (
    <>
      {session.role === "super" ? (
        <PageHeader
          title={t("title")}
          subtitle={t("subtitle")}
          actions={<QuickActions vm={vm} />}
        />
      ) : (
        <>
          <ScopedBanner roleLabel={meta.label} color={meta.color} />
          <PageHeader
          title={t("teamTitle", { team })}
          subtitle={t("teamSubtitle")}
            actions={
              <>
                {vm.readOnly ? <ReadOnlyPill /> : null}
                <QuickActions vm={vm} />
              </>
            }
          />
        </>
      )}

      <div className="space-y-10">
        <DashboardToolbar vm={vm} team={team} />

        <AttentionCenter items={vm.attention} allClear={vm.allClear} snapshot={vm.snapshot} />

        {vm.kpis.length > 0 ? (
          <DashboardSection title={t("keyMetrics")} context={t("keyMetricsContext")}>
            <PrimaryKpiGrid kpis={vm.kpis} />
          </DashboardSection>
        ) : null}

        {vm.panels.length > 0 ? (
          <DashboardSection title={t("trendsDiagnostics")}>
            <div
              className={
                vm.panels.length >= 3
                  ? "grid grid-cols-1 gap-5 min-[900px]:grid-cols-2 plane-wide:grid-cols-3"
                  : "grid grid-cols-1 gap-5 min-[900px]:grid-cols-2"
              }
            >
              {vm.panels.map((panel) => (
                <InsightPanel key={panel.id} panel={panel} />
              ))}
            </div>
          </DashboardSection>
        ) : null}

        {vm.queue || vm.activity ? (
          <div
            className={
              vm.queue && vm.activity
                ? "grid grid-cols-1 items-start gap-5 min-[1100px]:grid-cols-[3fr_2fr]"
                : "grid grid-cols-1 gap-5"
            }
          >
            {vm.queue ? <RoleWorkQueue queue={vm.queue} /> : null}
            {vm.activity ? <RecentActivity activity={vm.activity} /> : null}
          </div>
        ) : null}

        <SecondarySignals signals={vm.signals} />
      </div>
    </>
  );
}
