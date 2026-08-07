/**
 * Primary KPI card (SPEC §11). Honesty rules:
 *   - value null → the STATE WORD renders, never a number, never 0;
 *   - interactive cards are AdminInteractiveCard (chevron + hover border),
 *     static cards never lift (P2-3);
 *   - neutral by default; amber/red ring only on a documented threshold;
 *   - every card carries scope, period, source + freshness, and a
 *     methodology disclosure when the figure is derived.
 */
import { getTranslations } from "next-intl/server";
import type { KpiView } from "@/lib/admin-dashboard/types";
import { AdminInteractiveCard, AdminStaticCard } from "@/components/admin/ui/AdminInteractiveCard";
import { AdminProvenance, stateKeyOf } from "./AdminProvenance";
import { ft } from "./intl";

const STATUS_RING: Record<NonNullable<KpiView["status"]>, string> = {
  warn: "ring-2 ring-amber-300",
  danger: "ring-2 ring-red-300",
};

export async function AdminPrimaryKpiCard({ kpi }: { kpi: KpiView }) {
  const t = await getTranslations();
  const ring = kpi.status ? STATUS_RING[kpi.status] : "";
  const body = (
    <div className="flex h-full flex-col gap-2">
      <div className="flex items-start justify-between gap-2">
        <span className="text-sm font-semibold text-muted">{ft(t, kpi.label)}</span>
        {kpi.href ? (
          <span aria-hidden="true" className="text-muted">
            →
          </span>
        ) : null}
      </div>
      {kpi.value !== null ? (
        <div className="font-heading text-[30px] font-bold tabular-nums text-ink">
          {kpi.value}
          {kpi.deltaPct !== undefined ? (
            <span
              className={`ms-2 align-middle text-sm font-semibold ${kpi.deltaPct >= 0 ? "text-emerald-600" : "text-red-600"}`}
            >
              {kpi.deltaPct >= 0 ? "+" : ""}
              {kpi.deltaPct}%
            </span>
          ) : null}
        </div>
      ) : (
        <div className="text-lg font-semibold text-muted">{t(stateKeyOf(kpi.state))}</div>
      )}
      {kpi.caption ? <div className="text-xs text-muted">{ft(t, kpi.caption)}</div> : null}
      <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-1 text-xs text-muted">
        <span className="rounded-full border border-default bg-surface px-2 py-0.5">{ft(t, kpi.scope)}</span>
        <span className="rounded-full border border-default bg-surface px-2 py-0.5">{ft(t, kpi.period)}</span>
        {kpi.methodology ? (
          <details className="relative">
            <summary
              className="cursor-pointer list-none rounded-full border border-default bg-surface px-2 py-0.5 hover:text-ink"
              aria-label={t("admin.dashboard.methodology.disclosureLabel")}
            >
              ⓘ
            </summary>
            <p className="absolute start-0 top-full z-10 mt-1 w-64 rounded-card border border-default bg-card p-3 text-xs text-ink shadow-card">
              {ft(t, kpi.methodology)}
            </p>
          </details>
        ) : null}
      </div>
      <AdminProvenance state={kpi.state} source={kpi.source} readAt={kpi.readAt} sourceAsOf={kpi.sourceAsOf} />
    </div>
  );
  const label = `${ft(t, kpi.label)}: ${kpi.value ?? t(stateKeyOf(kpi.state))}`;
  return kpi.href ? (
    <AdminInteractiveCard href={kpi.href} ariaLabel={label} className={ring}>
      {body}
    </AdminInteractiveCard>
  ) : (
    <AdminStaticCard ariaLabel={label} className={ring}>
      {body}
    </AdminStaticCard>
  );
}
