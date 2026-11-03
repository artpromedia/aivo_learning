import { linePath, areaPath, donutArcs, bars, clampPct, niceCeil } from "@/lib/charts/geometry";
import { useLocale, useTranslations } from "next-intl";
import type { ReactNode } from "react";
import {
  categoryPresentation,
  formatAxisTicks,
  formatMetric,
  markerIndices,
  METRIC_FORMATS,
  observedSegments,
  tickIndices,
  type MetricFormat,
} from "@aivo/admin-contracts";

export const fmtNumber = (value: number, locale = Intl.NumberFormat().resolvedOptions().locale) =>
  formatMetric(value, METRIC_FORMATS.count, locale) ?? "—";
export const fmtAxisNumber = (value: number, locale = Intl.NumberFormat().resolvedOptions().locale) =>
  formatMetric(value, METRIC_FORMATS.count, locale, { compact: true }) ?? "—";

/**
 * Dependency-free SVG chart kit for the platform-admin console — v2, the
 * decision-grade/accessible generation (command-center spec, Phase 6).
 *
 * Every chart is a pure server component (no "use client"): the dashboard
 * streams fully-rendered markup with no charting library and no hydration.
 * Contract per chart:
 *   · stable `id`, SVG <title>/<desc> referenced via aria-labelledby;
 *   · visible axis values and units;
 *   · exact values reachable without vision — every chart renders its own
 *     "View as table" disclosure from the SAME data (parity by construction);
 *   · series differ by dash pattern + marker shape as well as color;
 *   · colors come from the `chart.*` / semantic token classes only — no
 *     hardcoded hex here.
 * Nothing animates; there is nothing for prefers-reduced-motion to disable.
 */

/** Token-backed series styles: color + dash + marker (never color alone). */
export const SERIES_STYLE = [
  { stroke: "stroke-series-1", fill: "fill-series-1", dash: undefined, marker: "circle" as const },
  { stroke: "stroke-series-2", fill: "fill-series-2", dash: "6 4", marker: "square" as const },
  { stroke: "stroke-chart-3", fill: "fill-chart-3", dash: "2 4", marker: "triangle" as const },
];

/** Token-backed semantic fills for bar tones. */
export const TONE_FILL: Record<"ok" | "warn" | "danger" | "neutral", string> = {
  ok: "fill-aivo-success",
  warn: "fill-aivo-warning",
  danger: "fill-aivo-error",
  neutral: "fill-chart-6",
};

const TONE_BAR: Record<"ok" | "warn" | "danger" | "neutral", string> = {
  ok: "bg-aivo-success",
  warn: "bg-aivo-warning",
  danger: "bg-aivo-error",
  neutral: "bg-series-1",
};

const SERIES_LEGEND = ["bg-series-1", "bg-series-2", "bg-chart-3"];

function Marker({
  shape,
  x,
  y,
  className,
  markerId,
}: {
  shape: "circle" | "square" | "triangle";
  x: number;
  y: number;
  className: string;
  markerId?: string;
}) {
  const markerProps = markerId ? { "data-marker-id": markerId } : {};
  if (shape === "circle") return <circle {...markerProps} cx={x} cy={y} r={2.6} className={className} />;
  if (shape === "square") return <rect {...markerProps} x={x - 2.4} y={y - 2.4} width={4.8} height={4.8} className={className} />;
  return <path {...markerProps} d={`M ${x} ${y - 3} L ${x + 2.8} ${y + 2.4} L ${x - 2.8} ${y + 2.4} Z`} className={className} />;
}

/**
 * The programmatic equivalent of a chart: a real table of the same values,
 * behind an accessible <details> disclosure (no JS, keyboard-complete).
 */
export function ChartDataTable({
  caption,
  columns,
  rows,
  emptyLabel = "—",
  disclosureLabel = "View as table",
  headerTextClassName = "text-[10.5px]",
  open,
}: {
  caption: string;
  columns: string[];
  rows: ReactNode[][];
  emptyLabel?: string;
  disclosureLabel?: string;
  headerTextClassName?: string;
  open?: boolean;
}) {
  const copy = useTranslations("platformB.common.charts");
  return (
    <details className="mt-2" open={open}>
      <summary className="cursor-pointer text-xs font-extrabold text-aivo-primary-dark underline decoration-dotted underline-offset-[3px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action">
        {copy("viewTable")}
      </summary>
      <div className="mt-2 max-h-56 overflow-y-auto rounded-xl border border-plane-100">
        <table className="w-full text-xs">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr className={`border-b border-plane-100 bg-plane-50 text-left ${headerTextClassName} text-xs uppercase tracking-[0.06em] text-slate-500`}>
              {columns.map((c) => (
                <th key={c} scope="col" className="px-3 py-2 font-extrabold">{c}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, i) => (
              <tr key={i} className="border-t border-plane-50">
                {r.map((cell, j) => (
                  <td key={j} className={j === 0 ? "px-3 py-1.5 font-semibold text-slate-600" : "px-3 py-1.5 tabular-nums text-ink"}>
                    {typeof cell === "number" ? fmtNumber(cell) : cell || emptyLabel}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  );
}

// ── Trend (multi-series line, labeled axes, markers, table) ─────────────────

export interface TrendSeriesV2 {
  label: string;
  values: Array<number | null>;
}

export function AccessibleTrendChart({
  id,
  title,
  description,
  unit,
  labels,
  series,
  format = METRIC_FORMATS.count,
  height = 180,
}: {
  /** Stable id — the aria-labelledby anchor. */
  id: string;
  title: string;
  description: string;
  unit: string;
  labels: string[];
  series: TrendSeriesV2[];
  format?: MetricFormat;
  height?: number;
}) {
  const locale = useLocale();
  const copy = useTranslations("platformB.common.charts");
  if (series.some((item) => item.values.length !== labels.length)) {
    return <p role="status" className="text-sm font-semibold text-aivo-error">{copy("incomplete")}</p>;
  }
  const W = 640;
  const H = height;
  const padX = 8;
  const padY = 14;
  const rawMax = Math.max(1, ...series.flatMap((s) => s.values.filter((value): value is number =>
    typeof value === "number" && Number.isFinite(value))));
  const max = niceCeil(rawMax);
  const baselineY = H - padY;
  const plotH = H - padY * 2;
  const ticks = formatAxisTicks(max, format, locale, { count: 3 }).map((tick, index, all) => ({
    y: baselineY - plotH * (index / (all.length - 1)),
    label: tick.label,
  }));

  const pointAt = (index: number, value: number) => ({
    x: padX + (index / Math.max(1, labels.length - 1)) * (W - padX - 8),
    y: baselineY - (value / max) * plotH,
  });
  const labelIndices = tickIndices(labels.length, 6);
  return (
    <div>
      <div className="relative ps-12">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full"
        role="img"
        aria-labelledby={`${id}-title ${id}-desc`}
      >
        <title id={`${id}-title`}>{title}</title>
        <desc id={`${id}-desc`}>{description}</desc>
        {ticks.map((t) => <line key={t.y} x1={padX} x2={W - 8} y1={t.y} y2={t.y} className="stroke-chart-grid" strokeWidth={1} />)}
        {series.map((s, si) => {
          const style = SERIES_STYLE[si % SERIES_STYLE.length];
          const segments = observedSegments(s.values);
          const points = segments.map((segment) =>
            Array.from({ length: segment.end - segment.start + 1 }, (_, offset) => {
              const index = segment.start + offset;
              return pointAt(index, s.values[index] as number);
            }));
          const markers = new Set(markerIndices(s.values));
          return (
            <g key={s.label}>
              {points.map((pts, index) => (
                <g key={index}>
                  {si === 0 && pts.length > 1 ? <path d={areaPath(pts, baselineY)} className={style.fill} fillOpacity={0.08} /> : null}
                  {pts.length > 1 ? <path d={linePath(pts)} fill="none" strokeWidth={2.25} strokeLinejoin="round" strokeLinecap="round" strokeDasharray={style.dash} className={style.stroke} /> : null}
                </g>
              ))}
              {s.values.map((value, index) => markers.has(index) && typeof value === "number" && Number.isFinite(value)
                ? <Marker key={index} shape={style.marker} {...pointAt(index, value)} className={style.fill} markerId={`${si}:${index}`} />
                : null)}
            </g>
          );
        })}
      </svg>
      {ticks.map((tick) => <span key={tick.y} className="absolute text-end text-xs font-semibold text-slate-500" style={{ insetInlineStart: 0, width: "2.75rem", top: `${tick.y / H * 100}%`, transform: "translateY(-50%)" }}>{tick.label}</span>)}
      </div>
      <div className="mt-1 flex justify-between pe-2 text-xs font-semibold text-slate-500" style={{ marginInlineStart: "3rem" }} dir="ltr">
        {labelIndices.map((index) => <span key={index} dir="auto">{labels[index]}</span>)}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
        <span className="text-xs font-bold text-slate-500">{unit}</span>
        {series.map((s, si) => {
          const style = SERIES_STYLE[si % SERIES_STYLE.length];
          return (
            <span key={s.label} className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500">
              <span className={`h-2.5 w-2.5 ${style.marker === "circle" ? "rounded-md" : style.marker === "triangle" ? "[clip-path:polygon(50%_0,100%_100%,0_100%)]" : "rounded-md"} ${SERIES_LEGEND[si % SERIES_LEGEND.length]}`} />
              {s.label}
              {style.dash ? <span className="text-xs text-slate-500">{copy("dashed")}</span> : null}
            </span>
          );
        })}
      </div>
      <ChartDataTable
        caption={copy("exactValues", { title })}
        columns={[copy("day"), ...series.map((s) => s.label)]}
        rows={labels.map((label, i) => [label, ...series.map((s) =>
          typeof s.values[i] === "number" && Number.isFinite(s.values[i]) ? formatMetric(s.values[i] as number, format, locale) ?? "—" : "—")])}
      />
    </div>
  );
}

// ── Bars (labeled values, semantic tones, table) ────────────────────────────

export interface BarDatumV2 {
  label: string;
  value: number;
  tone?: "ok" | "warn" | "danger" | "neutral";
}

export function AccessibleBarsChart({
  id,
  title,
  description,
  unit,
  data,
  format = METRIC_FORMATS.count,
  height = 150,
}: {
  id: string;
  title: string;
  description: string;
  unit: string;
  data: BarDatumV2[];
  format?: MetricFormat;
  height?: number;
}) {
  const locale = useLocale();
  const copy = useTranslations("platformB.common.charts");
  const W = 640;
  const H = height;
  const padY = 6;
  const presentation = categoryPresentation(data);
  const horizontal = presentation === "ranked";
  const maxValue = Math.max(1, ...data.map((datum) => Number.isFinite(datum.value) ? datum.value : 0));
  const rects = bars(data.map((d) => Number.isFinite(d.value) ? d.value : 0), { width: W, height: H, gap: Math.max(8, 640 / Math.max(1, data.length) / 3), padY });
  return (
    <div data-presentation={presentation}>
      {horizontal ? (
        <div role="list" aria-label={`${title}. ${description}`} className="space-y-2">
          {data.map((datum) => (
            <div key={datum.label} role="listitem" className="grid grid-cols-[minmax(0,1.3fr)_minmax(3rem,2fr)_auto] items-center gap-2 text-xs">
              <span className="break-words text-slate-600">{datum.label}</span>
              <span className="h-3 overflow-hidden rounded-md bg-plane-100">
                <span className={`block h-full rounded-md ${TONE_BAR[datum.tone ?? "neutral"]}`} style={{ width: `${Math.max(0, Number.isFinite(datum.value) ? datum.value : 0) / maxValue * 100}%` }} />
              </span>
              <strong className="min-w-[3rem] text-end tabular-nums text-ink">{formatMetric(datum.value, format, locale) ?? "—"}</strong>
            </div>
          ))}
        </div>
      ) : (
        <>
          <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" preserveAspectRatio="none" role="img" aria-labelledby={`${id}-title ${id}-desc`}>
            <title id={`${id}-title`}>{title}</title>
            <desc id={`${id}-desc`}>{description}</desc>
            <line x1={0} x2={W} y1={H - padY} y2={H - padY} className="stroke-chart-grid" strokeWidth={1} />
            {rects.map((r, i) => (
              <rect key={i} x={r.x} y={r.y} width={r.width} height={Math.max(r.height, data[i].value > 0 ? 2 : 0)} rx={5} className={data[i].tone ? TONE_FILL[data[i].tone!] : "fill-series-1"} />
            ))}
          </svg>
          <div className="mt-2 grid text-center text-xs font-semibold text-slate-500" style={{ gridTemplateColumns: `repeat(${Math.max(1, data.length)}, minmax(0, 1fr))` }}>
            {data.map((datum) => (
              <div key={datum.label} className="min-w-0 break-words px-1">
                {datum.label}
                <div className="font-extrabold tabular-nums text-ink">{formatMetric(datum.value, format, locale) ?? "—"}</div>
              </div>
            ))}
          </div>
        </>
      )}
      <div className="mt-1 text-xs font-bold text-slate-500">{unit}</div>
      <ChartDataTable
        caption={copy("exactValues", { title })}
        columns={[copy("category"), unit]}
        rows={data.map((d) => [d.label, formatMetric(d.value, format, locale) ?? "—"])}
      />
    </div>
  );
}

// ── Donut (true part-of-whole only; legend carries exact values) ────────────

export interface SliceV2 {
  label: string;
  value: number;
}

const SLICE_FILL = ["fill-series-1", "fill-series-2", "fill-chart-2", "fill-chart-3", "fill-chart-4", "fill-chart-6"];
const SLICE_LEGEND = ["bg-series-1", "bg-series-2", "bg-chart-2", "bg-chart-3", "bg-chart-4", "bg-chart-6"];

export function AccessibleDonutChart({
  id,
  title,
  description,
  slices,
  centerLabel,
  format = METRIC_FORMATS.count,
  size = 156,
  thickness = 24,
}: {
  id: string;
  title: string;
  description: string;
  slices: SliceV2[];
  centerLabel: string;
  format?: MetricFormat;
  size?: number;
  thickness?: number;
}) {
  const locale = useLocale();
  const copy = useTranslations("platformB.common.charts");
  const values = slices.map((slice) => Number.isFinite(slice.value) ? Math.max(0, slice.value) : 0);
  const total = values.reduce((sum, value) => sum + value, 0);
  const arcs = donutArcs(values, { size, thickness });
  const presentation = categoryPresentation(slices, { partToWhole: true });
  const r = size / 2 - thickness / 2;
  return (
    <div data-presentation={presentation}>
      <div className="flex items-center gap-4">
        <svg
          viewBox={`0 0 ${size} ${size}`}
          width={size}
          height={size}
          className="shrink-0"
          role="img"
          aria-labelledby={`${id}-title ${id}-desc`}
        >
          <title id={`${id}-title`}>{title}</title>
          <desc id={`${id}-desc`}>{description}</desc>
          {arcs.map((a, i) =>
            a.full ? (
              <circle key={i} cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={thickness} className={SLICE_FILL[i % SLICE_FILL.length].replace("fill-", "stroke-")} />
            ) : a.d ? (
              <path key={i} d={a.d} className={SLICE_FILL[i % SLICE_FILL.length]} />
            ) : null,
          )}
          <text x={size / 2} y={size / 2 - 4} textAnchor="middle" className="fill-ink font-heading" style={{ fontSize: 21, fontWeight: 600 }}>
            {formatMetric(total, format, locale) ?? "—"}
          </text>
          <text x={size / 2} y={size / 2 + 14} textAnchor="middle" className="fill-chart-axis" style={{ fontSize: 12, fontWeight: 700 }}>
            {centerLabel}
          </text>
        </svg>
        <ul className="min-w-0 flex-1 space-y-1.5">
          {slices.map((s, i) => {
            const pct = total > 0 ? (values[i] / total) * 100 : 0;
            return (
              <li key={s.label} className="flex items-start gap-2 text-xs">
                <span className={`h-2.5 w-2.5 shrink-0 rounded-md ${SLICE_LEGEND[i % SLICE_LEGEND.length]}`} />
                <span className="min-w-0 flex-1 break-words text-slate-600">{s.label}</span>
                <span className="shrink-0 font-bold tabular-nums text-ink">{formatMetric(s.value, format, locale) ?? "—"}</span>
                <span className="shrink-0 text-end tabular-nums text-slate-500">{formatMetric(pct, METRIC_FORMATS.percent, locale) ?? "—"}</span>
              </li>
            );
          })}
        </ul>
      </div>
      <ChartDataTable
        caption={copy("exactValues", { title })}
        columns={[copy("category"), copy("count"), copy("share")]}
        rows={slices.map((s, i) => [s.label, formatMetric(s.value, format, locale) ?? "—", formatMetric(total > 0 ? (values[i] / total) * 100 : 0, METRIC_FORMATS.percent, locale) ?? "—"])}
      />
    </div>
  );
}

// ── Progress (retained — used by the Pilots console) ────────────────────────

export function ProgressBar({ value, max, label, tone = "#7C3AED", caption }: {
  value: number;
  max: number;
  label?: string;
  tone?: string;
  caption?: string;
}) {
  const pct = clampPct(max > 0 ? (value / max) * 100 : 0);
  return (
    <div>
      {label ? (
        <div className="mb-1 flex items-center justify-between text-xs">
          <span className="font-semibold text-slate-600">{label}</span>
          <span className="font-bold tabular-nums text-ink">{Math.round(pct)}%</span>
        </div>
      ) : null}
      <div className="h-2.5 w-full overflow-hidden rounded-md bg-ws-surface-strong">
        <div className="h-full rounded-md transition-all motion-reduce:transition-none" style={{ width: `${pct}%`, background: tone }} />
      </div>
      {caption ? <p className="mt-1 text-xs text-slate-500">{caption}</p> : null}
    </div>
  );
}
