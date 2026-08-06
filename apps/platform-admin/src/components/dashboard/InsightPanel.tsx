import Link from "next/link";
import { AccessibleBarsChart, AccessibleDonutChart, AccessibleTrendChart } from "@/components/ui/charts";
import { isReadable } from "@/lib/dashboard/provenance";
import type { PanelView } from "@/lib/dashboard/types";
import { DataProvenance } from "./DataProvenance";

/**
 * Trend/diagnostic panel (command-center spec §7.4): title · unit · period ·
 * accessible chart (axis values, markers, view-as-table) · one-sentence
 * insight · drill-down link · full provenance. Unreadable states render the
 * explicit chrome — never an empty plot pretending to be zero.
 */
function PanelBody({ panel }: { panel: PanelView }) {
  if (!isReadable(panel.state)) {
    const label =
      panel.state === "permission_limited"
        ? "Limited by backend policy for your role."
        : panel.state === "not_configured"
          ? "This integration is not configured in this environment."
          : "Couldn’t read this source — values are unavailable, not zero.";
    return (
      <div className="grid h-36 place-items-center rounded-xl border border-dashed border-plane-300 bg-plane-50 px-4 text-center">
        <p className="text-[12.5px] font-semibold text-slate-500">{label}</p>
      </div>
    );
  }
  const empty =
    (panel.kind === "trend" && panel.series.every((s) => s.values.length === 0)) ||
    (panel.kind === "bars" && panel.data.length === 0) ||
    (panel.kind === "donut" && panel.slices.length === 0);
  if (empty) {
    return (
      <div className="grid h-36 place-items-center rounded-xl border border-dashed border-plane-200 bg-plane-50 px-4 text-center">
        <p className="text-[12.5px] font-semibold text-slate-400">No data in this window yet.</p>
      </div>
    );
  }
  const description = `${panel.title}, ${panel.unit}, ${panel.periodLabel}. ${panel.insight}`;
  switch (panel.kind) {
    case "trend":
      return (
        <AccessibleTrendChart
          id={`panel-${panel.id}`}
          title={panel.title}
          description={description}
          unit={panel.unit}
          labels={panel.labels}
          series={panel.series}
        />
      );
    case "bars":
      return (
        <AccessibleBarsChart
          id={`panel-${panel.id}`}
          title={panel.title}
          description={description}
          unit={panel.unit}
          data={panel.data}
        />
      );
    case "donut":
      return (
        <AccessibleDonutChart
          id={`panel-${panel.id}`}
          title={panel.title}
          description={description}
          slices={panel.slices}
          centerLabel={panel.centerLabel}
        />
      );
  }
}

export function InsightPanel({ panel }: { panel: PanelView }) {
  return (
    <div className="rounded-2xl border border-plane-200 bg-white p-[18px] shadow-sm">
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <h3 className="font-heading text-[15px] font-semibold text-ink">{panel.title}</h3>
        <span className="text-[11.5px] font-bold text-slate-400">
          {panel.unit} · {panel.periodLabel}
        </span>
      </div>
      <div className="mt-3">
        <PanelBody panel={panel} />
      </div>
      <div className="mt-3 flex flex-wrap items-baseline gap-x-3 gap-y-1 border-t border-plane-100 pt-2.5">
        <p className="min-w-0 flex-1 basis-56 text-[12.5px] text-slate-600">
          <span className="font-extrabold text-slate-700">Insight:</span> {panel.insight}
        </p>
        {panel.drill ? (
          <Link
            href={panel.drill.href}
            className="shrink-0 text-[12.5px] font-extrabold text-aivo-primary-dark underline-offset-[3px] hover:underline focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aivo-primary"
          >
            {panel.drill.label} →
          </Link>
        ) : null}
      </div>
      <DataProvenance
        className="mt-2"
        state={panel.state}
        source={panel.source}
        readAt={panel.readAt}
        sourceAsOf={panel.sourceAsOf}
        methodology={panel.methodology}
      />
    </div>
  );
}
