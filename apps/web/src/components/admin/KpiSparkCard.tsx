import * as React from "react";
import type { Kpi } from "@/lib/contracts/types";

/** Build an SVG polyline path from a trend series, normalized to 200×34. */
function sparkPath(trend: number[]): string {
  if (!trend.length) return "";
  const min = Math.min(...trend);
  const max = Math.max(...trend);
  const span = max - min || 1;
  const stepX = 200 / Math.max(trend.length - 1, 1);
  return trend
    .map((v, i) => {
      const x = i * stepX;
      const y = 30 - ((v - min) / span) * 26;
      return `${i === 0 ? "M" : "L"}${x.toFixed(1)} ${y.toFixed(1)}`;
    })
    .join(" ");
}

/** KPI card: label + value + delta + trend sparkline (PlatformAdmin overview). */
export function KpiSparkCard({ kpi, label }: { kpi: Kpi; label: string }) {
  return (
    <div className="rounded-[20px] border border-default bg-card p-6 shadow-card">
      <div className="text-sm font-bold text-muted-strong">{label}</div>
      <div className="font-heading text-[32px] font-bold text-[#4317A6]">{kpi.value}</div>
      {kpi.delta && <div className="mt-0.5 text-[12.5px] font-bold text-emerald-600">{kpi.delta}</div>}
      {kpi.trend && kpi.trend.length > 1 && (
        <svg viewBox="0 0 200 34" className="mt-2.5 block h-7 w-full" aria-hidden>
          <path d={sparkPath(kpi.trend)} fill="none" stroke="#2563EB" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      )}
    </div>
  );
}
