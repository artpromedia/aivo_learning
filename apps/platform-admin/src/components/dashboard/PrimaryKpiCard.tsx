import Link from "next/link";
import { ArrowUpRight, ArrowDownRight } from "lucide-react";
import { cn } from "@/lib/cn";
import { DataProvenance } from "./DataProvenance";
import type { KpiView } from "@/lib/dashboard/types";

/**
 * KPI card v2 (command-center spec §7.3): neutral by default — white card,
 * slate label, ink value, NO tone bar, NO rainbow accents. Semantic
 * warning/danger treatment appears ONLY when the view model says a configured
 * threshold was crossed. Clickable cards are links with a visible affordance
 * (arrow + hover border + focus ring); static cards render with none.
 *
 * Truthful states by construction: `value === null` renders the explicit
 * Unavailable / permission-limited block — a failed read can never look like
 * a real zero because the number simply is not in the view model.
 */
const STATUS_RING: Record<NonNullable<KpiView["status"]>, string> = {
  warn: "border-aivo-warning/50 bg-amber-50/40",
  danger: "border-aivo-error/50 bg-red-50/40",
};

export function PrimaryKpiCard({ kpi }: { kpi: KpiView }) {
  const unreadable = kpi.value === null;
  const body = (
    <>
      <div className="flex items-start justify-between gap-2">
        <span className="text-[11px] font-extrabold uppercase tracking-[0.06em] text-slate-500">{kpi.label}</span>
        {kpi.href ? (
          <ArrowUpRight aria-hidden className="h-3.5 w-3.5 shrink-0 text-slate-300 transition group-hover:text-slate-500" />
        ) : null}
      </div>
      <div className="mt-2">
        {unreadable ? (
          <div
            className="font-heading text-[15px] font-semibold leading-none text-freshness-unavailable"
            title={
              kpi.state === "permission_limited"
                ? "The backend refused this read for your role."
                : "This figure could not be read. It is not zero."
            }
          >
            {kpi.state === "permission_limited" ? "Limited by policy" : "Unavailable"}
          </div>
        ) : (
          <div className="font-heading text-[24px] font-semibold leading-none tabular-nums text-ink">{kpi.value}</div>
        )}
        <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span className="rounded-full border border-plane-200 bg-plane-50 px-1.5 py-px text-[10px] font-extrabold text-slate-500">
            {kpi.periodLabel}
          </span>
          {kpi.caption ? <span className="text-[11px] font-semibold text-slate-400">{kpi.caption}</span> : null}
          {typeof kpi.deltaPct === "number" ? (
            <span
              className={cn(
                "inline-flex items-center gap-0.5 rounded-full px-1.5 py-px text-[10.5px] font-bold",
                kpi.deltaPct >= 0 ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700",
              )}
            >
              {kpi.deltaPct >= 0 ? <ArrowUpRight className="h-3 w-3" aria-hidden /> : <ArrowDownRight className="h-3 w-3" aria-hidden />}
              {Math.abs(kpi.deltaPct)}%
            </span>
          ) : null}
        </div>
      </div>
      <DataProvenance
        className="mt-2.5 border-t border-plane-100 pt-2"
        state={kpi.state}
        source={kpi.source}
        readAt={kpi.readAt}
        sourceAsOf={kpi.sourceAsOf}
        methodology={kpi.methodology}
      />
    </>
  );

  const cls = cn(
    "block rounded-2xl border bg-white px-[16px] py-[14px] shadow-sm",
    kpi.status ? STATUS_RING[kpi.status] : "border-plane-200",
    unreadable ? "opacity-90" : "",
  );

  if (kpi.href) {
    return (
      <Link
        href={kpi.href}
        data-e2e="kpi-card"
        aria-label={`${kpi.label}${kpi.value ? `, ${kpi.value}` : ", unavailable"} — open ${kpi.label.toLowerCase()} detail`}
        className={cn(
          cls,
          "group transition hover:border-plane-300 hover:shadow-md focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aivo-primary",
        )}
      >
        {body}
      </Link>
    );
  }
  return <div data-e2e="kpi-card" className={cn(cls, "cursor-default")}>{body}</div>;
}
