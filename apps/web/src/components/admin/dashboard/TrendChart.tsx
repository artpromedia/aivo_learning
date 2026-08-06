"use client";

import * as React from "react";
import { useFormatter, useTranslations } from "next-intl";
import { cn } from "@/lib/cn";

/**
 * Single-series trend line (SPEC §11 + dataviz method):
 *  - days without observations render as GAPS in the line — never a
 *    fabricated zero (honesty rule 2 / P0-3);
 *  - one series → the panel title names it, no legend box;
 *  - recessive grid and axis text in text tokens; the 2px line and 8px-hit
 *    focusable markers carry the data;
 *  - every observed point is keyboard-focusable and announces "date: value";
 *  - chart ↔ table parity via the built-in "view as table" disclosure;
 *  - a textual insight line states the headline so the chart is never the
 *    only carrier of the message.
 */
export interface TrendPoint {
  /** UTC day key (YYYY-MM-DD). */
  day: string;
  /** Value 0–100, or null for an unobserved day (renders as a gap). */
  value: number | null;
}

const W = 640;
const H = 180;
const PAD_X = 34;
const PAD_Y = 16;

export function TrendChart({
  points,
  unit,
  valueLabel,
  insight,
}: {
  points: TrendPoint[];
  /** Unit suffix for labels, e.g. "%". */
  unit: string;
  /** What one value is, for the table header + point announcements. */
  valueLabel: string;
  /** Textual headline for the window (real data only). */
  insight?: string;
}) {
  const t = useTranslations("admin.dashboard.chart");
  const format = useFormatter();
  const observed = points.filter((p): p is { day: string; value: number } => p.value !== null);
  if (observed.length === 0) return null;

  const xOf = (index: number) =>
    PAD_X + (points.length <= 1 ? 0 : (index * (W - PAD_X * 2)) / (points.length - 1));
  const yOf = (value: number) => H - PAD_Y - (value / 100) * (H - PAD_Y * 2);

  // Split the polyline into segments at unobserved days — gaps, not zeros.
  const segments: Array<Array<{ x: number; y: number }>> = [];
  let current: Array<{ x: number; y: number }> = [];
  points.forEach((p, index) => {
    if (p.value === null) {
      if (current.length > 0) segments.push(current);
      current = [];
      return;
    }
    current.push({ x: xOf(index), y: yOf(p.value) });
  });
  if (current.length > 0) segments.push(current);

  const dayLabel = (day: string) =>
    format.dateTime(new Date(`${day}T00:00:00Z`), { month: "short", day: "numeric", timeZone: "UTC" });
  const firstDay = points[0]?.day;
  const lastDay = points[points.length - 1]?.day;
  const hasGaps = observed.length < points.length;

  return (
    <figure className="m-0">
      {insight ? <p className="mb-2 text-[13px] font-bold text-muted-strong">{insight}</p> : null}
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="w-full"
        role="img"
        aria-label={t("aria", { label: valueLabel, from: dayLabel(firstDay), to: dayLabel(lastDay) })}
      >
        {[0, 50, 100].map((grid) => (
          <g key={grid}>
            <line
              x1={PAD_X}
              x2={W - PAD_X}
              y1={yOf(grid)}
              y2={yOf(grid)}
              className="stroke-[var(--border-subtle)]"
              strokeWidth={1}
            />
            <text
              x={PAD_X - 6}
              y={yOf(grid) + 4}
              textAnchor="end"
              className="fill-[var(--fg-3)] text-[11px] tabular-nums"
            >
              {grid}
              {unit}
            </text>
          </g>
        ))}
        {segments.map((segment, si) => (
          <polyline
            key={si}
            points={segment.map((p) => `${p.x},${p.y}`).join(" ")}
            fill="none"
            className="stroke-[var(--aivo-primary)]"
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        ))}
        {points.map((p, index) =>
          p.value === null ? null : (
            <g
              key={p.day}
              tabIndex={0}
              role="img"
              aria-label={`${dayLabel(p.day)}: ${p.value}${unit} ${valueLabel}`}
              className="outline-none [&:focus>.trend-focus]:opacity-100"
            >
              <title>{`${dayLabel(p.day)}: ${p.value}${unit}`}</title>
              {/* visible focus ring, revealed on keyboard focus */}
              <circle
                cx={xOf(index)}
                cy={yOf(p.value)}
                r={7}
                fill="none"
                strokeWidth={2}
                className="trend-focus stroke-[var(--aivo-primary)] opacity-0"
              />
              {/* 16px invisible hit target around the 3px mark */}
              <circle cx={xOf(index)} cy={yOf(p.value)} r={8} fill="transparent" />
              <circle cx={xOf(index)} cy={yOf(p.value)} r={3} className="fill-[var(--aivo-primary)]" />
            </g>
          ),
        )}
        <text x={PAD_X} y={H - 2} className="fill-[var(--fg-3)] text-[11px]">
          {dayLabel(firstDay)}
        </text>
        <text x={W - PAD_X} y={H - 2} textAnchor="end" className="fill-[var(--fg-3)] text-[11px]">
          {dayLabel(lastDay)}
        </text>
      </svg>
      {hasGaps ? <p className="mt-1 text-[12px] text-muted-faint">{t("gapsNote")}</p> : null}
      <details className="mt-2">
        <summary className="cursor-pointer text-[12.5px] font-extrabold text-primary underline-offset-2 hover:underline">
          {t("viewAsTable")}
        </summary>
        <div className={cn("mt-2 max-h-64 overflow-y-auto rounded-[12px] border border-subtle")}>
          <table className="w-full text-start text-[13px]">
            <thead className="bg-surface text-[12px] uppercase tracking-wide text-muted">
              <tr>
                <th scope="col" className="px-3 py-2 text-start font-bold">{t("dayCol")}</th>
                <th scope="col" className="px-3 py-2 text-end font-bold">{valueLabel}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-subtle">
              {points.map((p) => (
                <tr key={p.day}>
                  <td className="px-3 py-1.5 tabular-nums text-muted-strong">{dayLabel(p.day)}</td>
                  <td className="px-3 py-1.5 text-end tabular-nums text-ink">
                    {p.value === null ? t("noObservationCell") : `${p.value}${unit}`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </figure>
  );
}
