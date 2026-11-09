/**
 * Primary KPI grid. Cap enforced here AND in the builder (belt +
 * suspenders, never through CSS).
 *
 * Failure consolidation (WS-D rule 8 / design outage_no_lkg): when TWO or
 * more KPI cards are hard-unavailable with nothing to show, they collapse
 * into ONE quiet paused block naming the affected figures — never a grid
 * of repeated "Unavailable" cards. Cards that still have something honest
 * to say (live, stale values, setup, access) keep rendering normally.
 */
import { getTranslations } from "next-intl/server";
import { MAX_PRIMARY_KPIS } from "@aivo/admin-contracts";
import type { KpiView } from "@/lib/admin-dashboard/types";
import { AdminPrimaryKpiCard } from "./AdminPrimaryKpiCard";
import { ft } from "./intl";

export async function AdminPrimaryKpiGrid({ kpis }: { kpis: KpiView[] }) {
  const capped = kpis.slice(0, MAX_PRIMARY_KPIS);
  const paused = capped.filter((k) => k.state === "unavailable" && k.value === null);
  const showing = paused.length >= 2 ? capped.filter((k) => !paused.includes(k)) : capped;

  return (
    <div className="space-y-4">
      {paused.length >= 2 ? <AdminKpisPausedCard paused={paused} remaining={showing} /> : null}
      {showing.length > 0 ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {showing.map((kpi) => (
            <AdminPrimaryKpiCard key={kpi.id} kpi={kpi} />
          ))}
        </div>
      ) : null}
    </div>
  );
}

async function AdminKpisPausedCard({ paused, remaining }: { paused: KpiView[]; remaining: KpiView[] }) {
  const t = await getTranslations();
  return (
    <div className="rounded-card border border-dashed border-default bg-surface px-5 py-4">
      <h3 className="font-heading text-base font-bold text-ink">
        {t("admin.dashboard.kpi.pausedHeading")}
      </h3>
      <p className="mt-1 max-w-prose text-sm text-muted">
        {t("admin.dashboard.kpi.pausedBody")}
      </p>
      <p className="mt-2 text-xs text-muted">
        {t("admin.dashboard.kpi.pausedFigures")}{" "}
        <span className="font-semibold">{paused.map((k) => ft(t, k.label)).join(" · ")}</span>
      </p>
      {remaining.length > 0 ? (
        <p className="mt-1 text-xs text-muted">
          {t("admin.dashboard.kpi.stillAvailable")}{" "}
          <span className="font-semibold">{remaining.map((k) => ft(t, k.label)).join(" · ")}</span>
        </p>
      ) : null}
    </div>
  );
}
