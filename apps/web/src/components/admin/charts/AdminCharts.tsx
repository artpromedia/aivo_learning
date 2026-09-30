/**
 * Warm customer-admin chart kit (redesign Phase 14).
 *
 * Server-rendered SVG — no chart library, no hydration, no client bundle.
 * Geometry is the SHARED pure math in @aivo/admin-contracts; the chrome is
 * customer workspace (AIVO purple + magenta second series, Nunito) and never
 * the platform plane.
 *
 * Accessibility contract (every chart):
 *   - stable id; <title>/<desc> referenced by aria-labelledby,
 *   - visible axes and units, exact values in the legend/labels,
 *   - series differ by dash + marker SHAPE as well as color,
 *   - a "View as table" disclosure rendered from the SAME data
 *     (chart↔table parity by construction, zero JS),
 *   - unobserved points are GAPS (segments break), never zeros,
 *   - RTL-safe: direction-neutral SVG core with logical-property chrome.
 */
import {
  areaPath,
  bars,
  donutArcs,
  linePath,
  niceCeil,
  type Pt,
} from "@aivo/admin-contracts";
import type { ReactNode } from "react";

/** Color + dash + marker per series — color is never the only channel. */
export const SERIES_STYLE = [
  { stroke: "stroke-series-primary", fill: "fill-series-primary", dash: undefined, marker: "circle" as const },
  { stroke: "stroke-series-secondary", fill: "fill-series-secondary", dash: "6 4", marker: "square" as const },
  { stroke: "stroke-amber-500", fill: "fill-amber-500", dash: "2 4", marker: "triangle" as const },
];

export const TONE_FILL: Record<"ok" | "warn" | "danger" | "neutral", string> = {
  ok: "fill-emerald-500",
  warn: "fill-amber-500",
  danger: "fill-red-500",
  neutral: "fill-slate-400",
};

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
    <details className="mt-2 text-sm">
      <summary className="cursor-pointer text-muted underline-offset-2 hover:text-ink hover:underline">
        {caption}
      </summary>
      {/* Keyboard-operable scroll region (WCAG 2.1.1): the parity table
          overflows at narrow viewports and its cells hold no focusable
          content, so the container itself takes focus to scroll. */}
      <div className="mt-2 overflow-x-auto" tabIndex={0} role="region" aria-label={caption}>
        <table className="w-full min-w-[320px] border-collapse text-start text-sm">
          <caption className="sr-only">{caption}</caption>
          <thead>
            <tr>
              {columns.map((col) => (
                <th key={col} scope="col" className="border-b border-default px-2 py-1 text-start font-semibold text-ink">
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={i}>
                {row.map((cell, j) => (
                  <td key={j} className="border-b border-default px-2 py-1 text-muted">
                    {cell}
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

function Marker({ shape, x, y, className }: { shape: "circle" | "square" | "triangle"; x: number; y: number; className: string }) {
  if (shape === "circle") return <circle cx={x} cy={y} r={3.2} className={className} />;
  if (shape === "square") return <rect x={x - 3} y={y - 3} width={6} height={6} className={className} />;
  return <path d={`M ${x} ${y - 3.6} L ${x + 3.4} ${y + 2.8} L ${x - 3.4} ${y + 2.8} Z`} className={className} />;
}

/**
 * Trend chart whose points may be NULL — a null point breaks the line into
 * segments (a gap), which is the visual truth for "no observations that
 * day" (P0-3). The table lists gaps as the tableEmptyLabel.
 */
export function AdminTrendChart({
  id,
  title,
  description,
  unit,
  labels,
  series,
  tableLabel,
  tableEmptyLabel,
  height = 180,
}: {
  id: string;
  title: string;
  description: string;
  unit: string;
  labels: string[];
  series: Array<{ label: string; values: Array<number | null> }>;
  tableLabel: string;
  tableEmptyLabel: string;
  height?: number;
}) {
  const width = 640;
  const padX = 34;
  const padY = 16;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;
  const allValues = series.flatMap((s) => s.values.filter((v): v is number => v !== null));
  const max = niceCeil(Math.max(1, ...allValues));
  const n = Math.max(1, labels.length - 1);
  const pointAt = (index: number, value: number): Pt => ({
    x: padX + (index / n) * innerW,
    y: padY + innerH - (value / max) * innerH,
  });
  // Split each series into contiguous observed segments (gaps break lines).
  const segmentsOf = (values: Array<number | null>): Pt[][] => {
    const segments: Pt[][] = [];
    let current: Pt[] = [];
    values.forEach((v, i) => {
      if (v === null) {
        if (current.length > 0) segments.push(current);
        current = [];
      } else {
        current.push(pointAt(i, v));
      }
    });
    if (current.length > 0) segments.push(current);
    return segments;
  };
  const markerEvery = Math.max(1, Math.ceil(labels.length / 16));
  const midIndex = Math.floor(labels.length / 2);
  return (
    <figure>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-labelledby={`${id}-title ${id}-desc`}
        className="w-full"
      >
        <title id={`${id}-title`}>{title}</title>
        <desc id={`${id}-desc`}>{description}</desc>
        {[0, 0.5, 1].map((f) => {
          const y = padY + innerH - f * innerH;
          return (
            <g key={f}>
              <line x1={padX} x2={width - padX} y1={y} y2={y} className="stroke-slate-200" strokeWidth={1} />
              <text x={padX - 6} y={y + 4} textAnchor="end" className="fill-slate-500 text-[10px]">
                {Math.round(f * max)}
              </text>
            </g>
          );
        })}
        {series.map((s, si) => {
          const style = SERIES_STYLE[si % SERIES_STYLE.length];
          const segments = segmentsOf(s.values);
          return (
            <g key={s.label}>
              {si === 0 &&
                segments.map((seg, gi) =>
                  seg.length > 1 ? (
                    <path
                      key={`area-${gi}`}
                      d={areaPath(seg, padY + innerH)}
                      className={`${style.fill} opacity-10`}
                    />
                  ) : null,
                )}
              {segments.map((seg, gi) =>
                seg.length > 1 ? (
                  <path
                    key={`line-${gi}`}
                    d={linePath(seg)}
                    fill="none"
                    strokeWidth={2}
                    strokeDasharray={style.dash}
                    className={style.stroke}
                  />
                ) : null,
              )}
              {s.values.map((v, i) =>
                v !== null && (i % markerEvery === 0 || i === labels.length - 1) ? (
                  <Marker key={i} shape={style.marker} {...pointAt(i, v)} className={style.fill} />
                ) : null,
              )}
            </g>
          );
        })}
        {[0, midIndex, labels.length - 1]
          .filter((i, idx, arr) => labels[i] !== undefined && arr.indexOf(i) === idx)
          .map((i) => (
            <text
              key={i}
              x={padX + (i / n) * innerW}
              y={height - 2}
              textAnchor="middle"
              className="fill-slate-500 text-[10px]"
            >
              {labels[i]}
            </text>
          ))}
      </svg>
      <figcaption className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted">
        <span>{unit}</span>
        {series.map((s, si) => {
          const style = SERIES_STYLE[si % SERIES_STYLE.length];
          return (
            <span key={s.label} className="inline-flex items-center gap-1.5">
              <svg viewBox="0 0 18 10" className="h-2.5 w-4" aria-hidden="true">
                <line x1={0} x2={18} y1={5} y2={5} strokeWidth={2} strokeDasharray={style.dash} className={style.stroke} />
                <Marker shape={style.marker} x={9} y={5} className={style.fill} />
              </svg>
              {s.label}
            </span>
          );
        })}
      </figcaption>
      <ChartDataTable
        caption={tableLabel}
        columns={[title, ...series.map((s) => s.label)]}
        rows={labels.map((label, i) => [
          label,
          ...series.map((s) => (s.values[i] === null ? tableEmptyLabel : String(s.values[i]))),
        ])}
      />
    </figure>
  );
}

export function AdminBarsChart({
  id,
  title,
  description,
  unit,
  data,
  tableLabel,
  height = 150,
}: {
  id: string;
  title: string;
  description: string;
  unit: string;
  data: Array<{ label: string; value: number; tone?: "ok" | "warn" | "danger" | "neutral" }>;
  tableLabel: string;
  height?: number;
}) {
  const width = 640;
  const rects = bars(
    data.map((d) => d.value),
    { width, height, gap: 14, padY: 8 },
  );
  return (
    <figure>
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-labelledby={`${id}-title ${id}-desc`} className="w-full">
        <title id={`${id}-title`}>{title}</title>
        <desc id={`${id}-desc`}>{description}</desc>
        <line x1={0} x2={width} y1={height - 1} y2={height - 1} className="stroke-slate-200" />
        {rects.map((r, i) => (
          <rect
            key={i}
            x={r.x}
            y={data[i].value > 0 ? Math.min(r.y, height - 3) : r.y}
            width={r.width}
            height={data[i].value > 0 ? Math.max(r.height, 2) : r.height}
            rx={4}
            className={data[i].tone ? TONE_FILL[data[i].tone!] : "fill-primary"}
          />
        ))}
      </svg>
      <figcaption className="mt-1 grid gap-x-3 text-xs text-muted" style={{ gridTemplateColumns: `repeat(${Math.max(1, data.length)}, minmax(0, 1fr))` }}>
        {data.map((d) => (
          <span key={d.label} className="truncate text-center" title={d.label}>
            {d.label} · <strong className="text-ink">{d.value.toLocaleString("en-US")}</strong>
          </span>
        ))}
      </figcaption>
      <ChartDataTable caption={tableLabel} columns={[title, unit]} rows={data.map((d) => [d.label, d.value])} />
    </figure>
  );
}

export function AdminDonutChart({
  id,
  title,
  description,
  slices,
  centerLabel,
  tableLabel,
  shareLabel,
  size = 156,
  thickness = 24,
}: {
  id: string;
  title: string;
  description: string;
  slices: Array<{ label: string; value: number }>;
  centerLabel: string;
  tableLabel: string;
  shareLabel: string;
  size?: number;
  thickness?: number;
}) {
  const arcs = donutArcs(
    slices.map((s) => s.value),
    { size, thickness },
  );
  const total = slices.reduce((sum, s) => sum + s.value, 0);
  const FILLS = ["fill-primary", "fill-teal-500", "fill-amber-400", "fill-slate-300"];
  return (
    <figure className="flex flex-wrap items-center gap-5">
      <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-labelledby={`${id}-title ${id}-desc`} className="h-36 w-36 shrink-0">
        <title id={`${id}-title`}>{title}</title>
        <desc id={`${id}-desc`}>{description}</desc>
        {arcs.map((arc, i) => (
          <path key={i} d={arc.d} className={FILLS[i % FILLS.length]} />
        ))}
        <text x={size / 2} y={size / 2 - 2} textAnchor="middle" className="fill-ink text-lg font-bold">
          {total.toLocaleString("en-US")}
        </text>
        <text x={size / 2} y={size / 2 + 14} textAnchor="middle" className="fill-slate-500 text-[10px]">
          {centerLabel}
        </text>
      </svg>
      <div className="min-w-0 flex-1">
        <ul className="space-y-1 text-sm">
          {slices.map((s, i) => (
            <li key={s.label} className="flex items-center gap-2">
              <svg viewBox="0 0 10 10" className="h-2.5 w-2.5 shrink-0" aria-hidden="true">
                <rect width={10} height={10} rx={2} className={FILLS[i % FILLS.length]} />
              </svg>
              <span className="truncate text-muted">{s.label}</span>
              <span className="ms-auto font-semibold tabular-nums text-ink">
                {s.value.toLocaleString("en-US")}
                <span className="ms-1 font-normal text-muted">
                  {total > 0 ? `(${Math.round((s.value / total) * 100)}%)` : ""}
                </span>
              </span>
            </li>
          ))}
        </ul>
        <ChartDataTable
          caption={tableLabel}
          columns={[title, centerLabel, shareLabel]}
          rows={slices.map((s) => [s.label, s.value, total > 0 ? `${Math.round((s.value / total) * 100)}%` : "—"])}
        />
      </div>
    </figure>
  );
}
