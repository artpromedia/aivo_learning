import { linePoints, linePath, areaPath, donutArcs, bars, clampPct, niceCeil } from "@/lib/charts/geometry";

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

const TONE_LEGEND: Record<"ok" | "warn" | "danger" | "neutral", string> = {
  ok: "bg-aivo-success",
  warn: "bg-aivo-warning",
  danger: "bg-aivo-error",
  neutral: "bg-chart-6",
};

const SERIES_LEGEND = ["bg-series-1", "bg-series-2", "bg-chart-3"];

function Marker({ shape, x, y, className }: { shape: "circle" | "square" | "triangle"; x: number; y: number; className: string }) {
  if (shape === "circle") return <circle cx={x} cy={y} r={2.6} className={className} />;
  if (shape === "square") return <rect x={x - 2.4} y={y - 2.4} width={4.8} height={4.8} className={className} />;
  return <path d={`M ${x} ${y - 3} L ${x + 2.8} ${y + 2.4} L ${x - 2.8} ${y + 2.4} Z`} className={className} />;
}

/**
 * The programmatic equivalent of a chart: a real table of the same values,
 * behind an accessible <details> disclosure (no JS, keyboard-complete).
 */
export function ChartDataTable({
  caption,
  columns,
  rows,
}: {
  caption: string;
  columns: string[];
  rows: (string | number)[][];
}) {
  return (
    <details className="mt-2">
      <summary className="cursor-pointer text-[12px] font-extrabold text-aivo-primary-dark underline decoration-dotted underline-offset-[3px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-aivo-primary">
        View as table
      </summary>
      <div className="mt-2 max-h-56 overflow-y-auto rounded-xl border border-plane-100">
        <table className="w-full text-[12.5px]">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr className="border-b border-plane-100 bg-plane-50 text-left text-[10.5px] uppercase tracking-[0.06em] text-slate-400">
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
                    {typeof cell === "number" ? cell.toLocaleString("en-US") : cell}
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
  values: number[];
}

export function AccessibleTrendChart({
  id,
  title,
  description,
  unit,
  labels,
  series,
  height = 180,
}: {
  /** Stable id — the aria-labelledby anchor. */
  id: string;
  title: string;
  description: string;
  unit: string;
  labels: string[];
  series: TrendSeriesV2[];
  height?: number;
}) {
  const W = 640;
  const H = height;
  const padX = 34; // room for y-axis tick values
  const padY = 14;
  const rawMax = Math.max(1, ...series.flatMap((s) => s.values));
  const max = niceCeil(rawMax);
  const baselineY = H - padY;
  const plotH = H - padY * 2;
  const ticks = [0, 0.5, 1].map((t) => ({
    y: baselineY - plotH * t,
    value: Math.round(max * t),
  }));

  return (
    <div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="h-auto w-full"
        role="img"
        aria-labelledby={`${id}-title ${id}-desc`}
      >
        <title id={`${id}-title`}>{title}</title>
        <desc id={`${id}-desc`}>{description}</desc>
        {ticks.map((t) => (
          <g key={t.y}>
            <line x1={padX} x2={W} y1={t.y} y2={t.y} className="stroke-chart-grid" strokeWidth={1} />
            <text x={padX - 6} y={t.y + 3.5} textAnchor="end" className="fill-chart-axis" style={{ fontSize: 10, fontWeight: 700 }}>
              {t.value.toLocaleString("en-US")}
            </text>
          </g>
        ))}
        {series.map((s, si) => {
          const style = SERIES_STYLE[si % SERIES_STYLE.length];
          const pts = linePoints(s.values, { width: W - padX, height: H, padX: 4, padY, min: 0, max }).map((p) => ({
            x: p.x + padX,
            y: p.y,
          }));
          if (pts.length === 0) return null;
          const markerEvery = Math.max(1, Math.ceil(pts.length / 16));
          return (
            <g key={s.label}>
              {si === 0 ? <path d={areaPath(pts, baselineY)} className={style.fill} fillOpacity={0.08} /> : null}
              <path
                d={linePath(pts)}
                fill="none"
                strokeWidth={2.25}
                strokeLinejoin="round"
                strokeLinecap="round"
                strokeDasharray={style.dash}
                className={style.stroke}
              />
              {pts
                .filter((_, i) => i % markerEvery === 0 || i === pts.length - 1)
                .map((p, i) => (
                  <Marker key={i} shape={style.marker} x={p.x} y={p.y} className={style.fill} />
                ))}
            </g>
          );
        })}
      </svg>
      <div className="mt-1 flex items-center justify-between pl-[34px] text-[10.5px] font-semibold text-slate-400">
        <span>{labels[0]}</span>
        {labels.length > 2 ? <span>{labels[Math.floor(labels.length / 2)]}</span> : null}
        <span>{labels[labels.length - 1]}</span>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
        <span className="text-[11px] font-bold text-slate-400">{unit}</span>
        {series.map((s, si) => {
          const style = SERIES_STYLE[si % SERIES_STYLE.length];
          return (
            <span key={s.label} className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-slate-500">
              <span className={`h-2.5 w-2.5 ${style.marker === "circle" ? "rounded-full" : style.marker === "triangle" ? "[clip-path:polygon(50%_0,100%_100%,0_100%)]" : "rounded-[2px]"} ${SERIES_LEGEND[si % SERIES_LEGEND.length]}`} />
              {s.label}
              {style.dash ? <span className="text-[10px] text-slate-400">(dashed)</span> : null}
            </span>
          );
        })}
      </div>
      <ChartDataTable
        caption={`${title} — exact values`}
        columns={["Day", ...series.map((s) => s.label)]}
        rows={labels.map((l, i) => [l, ...series.map((s) => s.values[i] ?? 0)])}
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
  height = 150,
}: {
  id: string;
  title: string;
  description: string;
  unit: string;
  data: BarDatumV2[];
  height?: number;
}) {
  const W = 640;
  const H = height;
  const padY = 6;
  const rects = bars(data.map((d) => d.value), { width: W, height: H, gap: Math.max(8, 640 / Math.max(1, data.length) / 3), padY });
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" preserveAspectRatio="none" role="img" aria-labelledby={`${id}-title ${id}-desc`}>
        <title id={`${id}-title`}>{title}</title>
        <desc id={`${id}-desc`}>{description}</desc>
        <line x1={0} x2={W} y1={H - padY} y2={H - padY} className="stroke-chart-grid" strokeWidth={1} />
        {rects.map((r, i) => (
          <rect
            key={i}
            x={r.x}
            y={r.y}
            width={r.width}
            height={Math.max(r.height, data[i].value > 0 ? 2 : 0)}
            rx={5}
            className={data[i].tone ? TONE_FILL[data[i].tone!] : "fill-series-1"}
          />
        ))}
      </svg>
      <div className="mt-2 grid text-center text-[10.5px] font-semibold text-slate-500" style={{ gridTemplateColumns: `repeat(${Math.max(1, data.length)}, minmax(0, 1fr))` }}>
        {data.map((d) => (
          <div key={d.label} className="min-w-0">
            <div className="truncate" title={d.label}>{d.label}</div>
            <div className="font-extrabold tabular-nums text-ink">{d.value.toLocaleString("en-US")}</div>
          </div>
        ))}
      </div>
      <div className="mt-1 text-[11px] font-bold text-slate-400">{unit}</div>
      <ChartDataTable
        caption={`${title} — exact values`}
        columns={["Category", unit]}
        rows={data.map((d) => [d.label, d.value])}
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
  size = 156,
  thickness = 24,
}: {
  id: string;
  title: string;
  description: string;
  slices: SliceV2[];
  centerLabel: string;
  size?: number;
  thickness?: number;
}) {
  const total = slices.reduce((s, x) => s + Math.max(0, x.value), 0);
  const arcs = donutArcs(slices.map((s) => s.value), { size, thickness });
  const r = size / 2 - thickness / 2;
  return (
    <div>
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
            {total.toLocaleString("en-US")}
          </text>
          <text x={size / 2} y={size / 2 + 14} textAnchor="middle" className="fill-chart-axis" style={{ fontSize: 10.5, fontWeight: 700 }}>
            {centerLabel}
          </text>
        </svg>
        <ul className="min-w-0 flex-1 space-y-1.5">
          {slices.map((s, i) => {
            const pct = total > 0 ? Math.round((Math.max(0, s.value) / total) * 100) : 0;
            return (
              <li key={s.label} className="flex items-center gap-2 text-[12.5px]">
                <span className={`h-2.5 w-2.5 shrink-0 rounded-sm ${SLICE_LEGEND[i % SLICE_LEGEND.length]}`} />
                <span className="min-w-0 flex-1 truncate text-slate-600">{s.label}</span>
                <span className="font-bold tabular-nums text-ink">{s.value.toLocaleString("en-US")}</span>
                <span className="w-9 text-right tabular-nums text-slate-400">{pct}%</span>
              </li>
            );
          })}
        </ul>
      </div>
      <ChartDataTable
        caption={`${title} — exact values`}
        columns={["Category", "Count", "Share"]}
        rows={slices.map((s) => [s.label, s.value, total > 0 ? `${Math.round((Math.max(0, s.value) / total) * 100)}%` : "0%"])}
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
        <div className="mb-1 flex items-center justify-between text-[12.5px]">
          <span className="font-semibold text-slate-600">{label}</span>
          <span className="font-bold tabular-nums text-ink">{Math.round(pct)}%</span>
        </div>
      ) : null}
      <div className="h-2.5 w-full overflow-hidden rounded-full bg-ws-surface-strong">
        <div className="h-full rounded-full transition-all motion-reduce:transition-none" style={{ width: `${pct}%`, background: tone }} />
      </div>
      {caption ? <p className="mt-1 text-[11px] text-slate-400">{caption}</p> : null}
    </div>
  );
}
