import Link from "next/link";
import { useTranslations } from "next-intl";
import { ArrowUpRight, ArrowDownRight } from "lucide-react";
import { cn } from "@/lib/cn";
import { DataProvenance } from "./DataProvenance";
import type { KpiView } from "@/lib/dashboard/types";

/**
 * KPI card v3 (command-center spec §7.3): neutral by default — soft lilac
 * workspace panel, slate label, large ink value, NO tone bar, NO rainbow
 * accents. Semantic
 * warning/danger treatment appears ONLY when the view model says a configured
 * threshold was crossed. Clickable cards are links with a visible affordance
 * (arrow + hover border + focus ring); static cards render with none.
 *
 * Truthful states by construction: `value === null` renders the explicit
 * Unavailable / permission-limited block — a failed read can never look like
 * a real zero because the number simply is not in the view model.
 */
const STATUS_RING: Record<NonNullable<KpiView["status"]>, string> = {
  warn: "border-amber-300 bg-amber-50",
  danger: "border-red-300 bg-red-50",
};

export function PrimaryKpiCard({ kpi }: { kpi: KpiView }) {
  const t = useTranslations("platformOverview");
  const unreadable = kpi.value === null;
  const body = (
    <>
      <div className="flex items-start justify-between gap-2">
        <span className="text-[13px] font-bold leading-snug text-slate-600">{kpi.label}</span>
        {kpi.href ? (
          <span aria-hidden className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-white text-slate-500 transition group-hover:bg-ws-pill group-hover:text-white motion-reduce:transition-none">
            <ArrowUpRight className="h-3.5 w-3.5 rtl:-scale-x-100" />
          </span>
        ) : null}
      </div>
      <div className="mt-3">
        {unreadable ? (
          <div
            className="font-heading text-[17px] font-semibold leading-tight text-freshness-unavailable"
            title={
              kpi.state === "permission_limited"
                ? t("kpiPermissionHint")
                : t("kpiUnavailableHint")
            }
          >
            {kpi.state === "permission_limited" ? t("kpiNotIncluded") : t("kpiUnavailable")}
          </div>
        ) : (
          <div className="font-heading text-[32px] font-semibold leading-none tracking-tight tabular-nums text-ink">{kpi.value}</div>
        )}
        <div className="mt-2.5 flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="rounded-full bg-white px-2 py-0.5 text-[10.5px] font-extrabold text-slate-600">
            {kpi.periodLabel}
          </span>
          {kpi.caption ? <span className="text-[11.5px] font-semibold text-slate-600">{kpi.caption}</span> : null}
          {typeof kpi.deltaPct === "number" ? (
            <span
              className={cn(
                "inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[11px] font-bold",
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
        className="mt-4 border-t border-ws-border pt-2.5"
        state={kpi.state}
        source={kpi.source}
        readAt={kpi.readAt}
        sourceAsOf={kpi.sourceAsOf}
        methodology={kpi.methodology}
      />
    </>
  );

  const cls = cn(
    "block rounded-card border p-5",
    kpi.status ? STATUS_RING[kpi.status] : "border-transparent bg-ws-surface",
    unreadable ? "opacity-90" : "",
  );

  if (kpi.href) {
    return (
      <Link
        href={kpi.href}
        data-e2e="kpi-card"
        aria-label={t("kpiLink", {
          label: kpi.label,
          value: kpi.value ?? t("kpiUnavailable"),
          detail: kpi.label.toLowerCase(),
        })}
        className={cn(
          cls,
          "group transition hover:border-ws-border hover:shadow-[0_4px_16px_rgba(27,26,34,0.08)] motion-reduce:transition-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aivo-primary",
        )}
      >
        {body}
      </Link>
    );
  }
  return <div data-e2e="kpi-card" className={cn(cls, "cursor-default")}>{body}</div>;
}
