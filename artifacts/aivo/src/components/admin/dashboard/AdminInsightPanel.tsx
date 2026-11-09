/**
 * Decision panel: an accessible chart + textual insight + provenance.
 *
 * State semantics (WS-D/WS-E):
 *   - unreadable → ONE state explanation block; the textual insight line is
 *     NOT rendered (a failed panel never says "No observations in this
 *     period" or any other data-shaped sentence);
 *   - empty → supportive empty copy;
 *   - stale → the chart renders from the verified snapshot WITH a visible
 *     "Data from {time}" stamp;
 *   - partial → the chart renders plus a friendly missing note (via
 *     AdminProvenance — internal sub-source keys never render).
 * Chart↔table parity comes free from the chart kit.
 */
import { getLocale, getTranslations, getFormatter } from "next-intl/server";
import Link from "next/link";
import { ArrowRight, Info } from "lucide-react";
import { categoryPresentation, INVALID_SERIES_REASON, isReadable } from "@aivo/admin-contracts";
import type { PanelView } from "@/lib/admin-dashboard/types";
import {
  AdminBarsChart,
  AdminDonutChart,
  AdminTrendChart,
} from "@/components/admin/charts/AdminCharts";
import { AdminStaticCard } from "@/components/admin/ui/AdminInteractiveCard";
import { AdminProvenance, AdminStaleStamp } from "./AdminProvenance";
import { ft, ftLabel } from "./intl";

export async function AdminInsightPanel({ panel }: { panel: PanelView }) {
  const t = await getTranslations();
  const format = await getFormatter();
  const locale = await getLocale();
  const title = ft(t, panel.title);
  const unit = ft(t, panel.unit);
  const readable = isReadable(panel.state);
  const description = readable
    ? `${title}, ${unit}, ${ft(t, panel.period)}. ${ft(t, panel.insight)}`
    : `${title}, ${unit}, ${ft(t, panel.period)}.`;
  const staleAt = panel.state === "stale" ? (panel.snapshotAt ?? panel.sourceAsOf) : undefined;

  let content;
  if (panel.reasonCode === INVALID_SERIES_REASON || !readable) {
    content = (
      <div className="rounded-input border border-dashed border-default bg-surface px-4 py-8 text-center text-sm text-muted">
        {panel.state === "permission_limited"
          ? t("admin.dashboard.panelState.permissionLimited")
          : panel.state === "not_configured"
            ? t("admin.dashboard.panelState.notConfigured")
            : t("admin.dashboard.panelState.unavailable")}
      </div>
    );
  } else if (panel.state === "empty" || isPanelDataEmpty(panel, t)) {
    content = (
      <div className="rounded-input border border-dashed border-default bg-surface px-4 py-8 text-center text-sm text-muted">
        {t("admin.dashboard.panelState.empty")}
      </div>
    );
  } else if (panel.kind === "trend") {
    const labels = panel.labels.map((day) =>
      format.dateTime(new Date(`${day}T00:00:00Z`), { month: "short", day: "numeric", timeZone: "UTC" }),
    );
    content = (
      <AdminTrendChart
        id={`panel-${panel.id}`}
        title={title}
        description={description}
        unit={unit}
        labels={labels}
        series={panel.series.map((s) => ({ label: ft(t, s.label), values: s.values }))}
        format={panel.format}
        locale={locale}
        tableLabel={t("admin.dashboard.chart.viewAsTable")}
        tableEmptyLabel={t("admin.dashboard.chart.noObservation")}
      />
    );
  } else if (panel.kind === "bars") {
    content = (
      <AdminBarsChart
        id={`panel-${panel.id}`}
        title={title}
        description={description}
        unit={unit}
        data={panel.data.map((d) => ({ label: ftLabel(t, d.label), value: d.value, tone: d.tone }))}
        format={panel.format}
        locale={locale}
        tableLabel={t("admin.dashboard.chart.viewAsTable")}
      />
    );
  } else {
    content = (
      <AdminDonutChart
        id={`panel-${panel.id}`}
        title={title}
        description={description}
        slices={panel.slices.map((s) => ({ label: ftLabel(t, s.label), value: s.value }))}
        centerLabel={ft(t, panel.centerLabel)}
        format={panel.format}
        locale={locale}
        tableLabel={t("admin.dashboard.chart.viewAsTable")}
        shareLabel={t("admin.dashboard.chart.share")}
      />
    );
  }

  return (
    <AdminStaticCard className="flex h-full flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="font-heading text-lg font-bold text-ink">{title}</h3>
        <span className="rounded-full border border-default bg-surface px-2 py-0.5 text-xs text-muted">
          {ft(t, panel.period)}
        </span>
        <span className="rounded-full border border-default bg-surface px-2 py-0.5 text-xs text-muted">
          {ft(t, panel.scope)}
        </span>
        {staleAt ? <AdminStaleStamp verifiedAt={staleAt} /> : null}
        {panel.methodology ? (
          <details className="relative ms-auto">
            <summary
              className="cursor-pointer list-none rounded-full border border-default bg-surface px-2 py-0.5 text-xs text-muted hover:text-ink"
              aria-label={t("admin.dashboard.methodology.disclosureLabel")}
            >
              <Info className="size-4" aria-hidden="true" />
            </summary>
            <p className="absolute end-0 top-full z-10 mt-1 w-[min(16rem,calc(100vw-2rem))] rounded-card border border-default bg-card p-3 text-xs text-ink shadow-card">
              {ft(t, panel.methodology)}
            </p>
          </details>
        ) : null}
      </div>
      {content}
      {readable ? <p className="text-sm text-muted">{ft(t, panel.insight)}</p> : null}
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2">
        <AdminProvenance
          state={panel.state}
          sourceCategory={panel.sourceCategory}
          readAt={panel.readAt}
          sourceAsOf={panel.sourceAsOf}
          snapshotAt={panel.snapshotAt}
          missingSources={panel.missingSources}
          suppressStateBadge={!readable}
        />
        {panel.drill ? (
          <Link href={panel.drill.href} className="inline-flex items-center gap-1 text-sm font-semibold text-ink hover:underline">
            {ft(t, panel.drill.label)} <ArrowRight className="size-4" aria-hidden="true" />
          </Link>
        ) : null}
      </div>
    </AdminStaticCard>
  );
}

function isPanelDataEmpty(panel: PanelView, t: Awaited<ReturnType<typeof getTranslations>>): boolean {
  if (panel.kind === "trend") return panel.series.every((s) => s.values.every((v) => v === null));
  if (panel.kind === "bars") {
    return panel.data.length === 0 || categoryPresentation(
      panel.data.map((datum) => ({ label: ftLabel(t, datum.label), value: datum.value })),
    ) === "empty";
  }
  return panel.slices.length === 0 || categoryPresentation(
    panel.slices.map((slice) => ({ label: ftLabel(t, slice.label), value: slice.value })),
    { partToWhole: true },
  ) === "empty";
}
