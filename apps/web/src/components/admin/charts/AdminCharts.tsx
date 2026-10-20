/**
 * Warm customer-admin chart kit (redesign Phase 14).
 *
 * Server-rendered SVG — no chart library, no hydration, no client bundle.
 * Geometry is local to this app; chart-series semantics are shared through
 * @aivo/admin-contracts. The chrome is customer workspace and never the
 * platform plane.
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
  categoryPresentation,
  formatAxisTicks,
  formatMetric,
  markerIndices,
  METRIC_FORMATS,
  observedSegments,
  tickIndices,
  type MetricFormat,
} from "@aivo/admin-contracts";
import { areaPath, bars, donutArcs, linePath, niceCeil, type Pt } from "./geometry";
import type { ReactNode } from "react";

const defaultFormatNumber = (n: number) => formatMetric(n, METRIC_FORMATS.count, "en-US") ?? "—";
const formatSafeNumber = (n: number, formatNumber: (n: number) => string) =>
  Number.isFinite(n) ? formatNumber(n) : "—";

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

const TONE_BG: Record<"ok" | "warn" | "danger" | "neutral", string> = {
  ok: "bg-emerald-500",
  warn: "bg-amber-500",
  danger: "bg-red-500",
  neutral: "bg-slate-400",
};

export function ChartDataTable({
  caption,
  columns,
  rows,
  formatNumber = defaultFormatNumber,
}: {
  caption: string;
  columns: string[];
  rows: (string | number)[][];
  formatNumber?: (n: number) => string;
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
                    {typeof cell === "number" ? formatSafeNumber(cell, formatNumber) : cell}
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
  if (shape === "circle") return <circle {...markerProps} cx={x} cy={y} r={3.2} className={className} />;
  if (shape === "square") return <rect {...markerProps} x={x - 3} y={y - 3} width={6} height={6} className={className} />;
  return <path {...markerProps} d={`M ${x} ${y - 3.6} L ${x + 3.4} ${y + 2.8} L ${x - 3.4} ${y + 2.8} Z`} className={className} />;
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
  formatNumber,
  format = METRIC_FORMATS.count,
  locale = "en-US",
  height = 180,
}: {
  id: string;
  title: string;
  description: string;
  unit: string;
  labels: string[];
  series: Array<{ label: string; values: Array<number | null | undefined> }>;
  tableLabel: string;
  tableEmptyLabel: string;
  formatNumber?: (n: number) => string;
  format?: MetricFormat;
  locale?: string;
  height?: number;
}) {
  const formatValue = formatNumber ?? ((value: number) => formatMetric(value, format, locale) ?? "—");
  if (series.some((s) => s.values.length !== labels.length)) {
    return (
      <figure>
        <p role="status" className="text-sm text-muted">
          Chart data is incomplete — values unavailable, not zero.
        </p>
      </figure>
    );
  }
  const width = 640;
  const padX = 8;
  const padY = 16;
  const innerW = width - padX * 2;
  const innerH = height - padY * 2;
  const allValues = series.flatMap((s) =>
    s.values.filter((v): v is number => typeof v === "number" && Number.isFinite(v)),
  );
  const max = niceCeil(Math.max(1, ...allValues));
  const n = Math.max(1, labels.length - 1);
  const pointAt = (index: number, value: number): Pt => ({
    x: padX + (index / n) * innerW,
    y: padY + innerH - (value / max) * innerH,
  });
  const ticks = formatAxisTicks(max, format, locale, { count: 3 }).map((tick, index, all) => ({
    y: padY + innerH - (index / (all.length - 1)) * innerH,
    label: tick.label,
  }));
  const labelIndices = tickIndices(labels.length, 6);
  return (
    <figure>
      <div className="relative ps-12">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-labelledby={`${id}-title ${id}-desc`}
          className="w-full"
        >
          <title id={`${id}-title`}>{title}</title>
          <desc id={`${id}-desc`}>{description}</desc>
          {ticks.map((tick) => (
            <line
              key={tick.y}
              x1={padX}
              x2={width - padX}
              y1={tick.y}
              y2={tick.y}
              className="stroke-slate-200"
              strokeWidth={1}
            />
          ))}
          {series.map((s, si) => {
            const style = SERIES_STYLE[si % SERIES_STYLE.length];
            const values = s.values.map((value) =>
              typeof value === "number" && Number.isFinite(value) ? value : null,
            );
            const segments = observedSegments(values);
            const markers = new Set(markerIndices(values));
            const pointsBySegment = segments.map((segment) =>
              Array.from({ length: segment.end - segment.start + 1 }, (_, offset) => {
                const index = segment.start + offset;
                return pointAt(index, values[index] as number);
              }),
            );
            return (
              <g key={s.label}>
                {si === 0 &&
                  pointsBySegment.map((points, index) =>
                    points.length > 1 ? (
                      <path
                        key={`area-${index}`}
                        d={areaPath(points, padY + innerH)}
                        className={`${style.fill} opacity-10`}
                      />
                    ) : null,
                  )}
                {pointsBySegment.map((points, index) =>
                  points.length > 1 ? (
                    <path
                      key={`line-${index}`}
                      d={linePath(points)}
                      fill="none"
                      strokeWidth={2}
                      strokeDasharray={style.dash}
                      className={style.stroke}
                    />
                  ) : null,
                )}
                {values.map((value, index) =>
                  markers.has(index) && typeof value === "number" && Number.isFinite(value) ? (
                    <Marker key={index} shape={style.marker} {...pointAt(index, value)} className={style.fill} markerId={`${si}:${index}`} />
                  ) : null,
                )}
              </g>
            );
          })}
        </svg>
        {ticks.map((tick) => (
          <span
            key={tick.y}
            className="absolute text-end text-xs font-semibold text-muted"
            style={{
              insetInlineStart: 0,
              width: "2.75rem",
              top: `${(tick.y / height) * 100}%`,
              transform: "translateY(-50%)",
            }}
          >
            {tick.label}
          </span>
        ))}
      </div>
      <div
        className="mt-1 flex justify-between text-xs font-semibold text-muted"
        style={{ marginInlineStart: "3rem" }}
        dir="ltr"
      >
        {labelIndices.map((index) => <span key={index} dir="auto">{labels[index]}</span>)}
      </div>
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
          ...series.map((s) =>
            typeof s.values[i] === "number" && Number.isFinite(s.values[i])
              ? formatValue(s.values[i] as number)
              : tableEmptyLabel,
          ),
        ])}
        formatNumber={formatValue}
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
  tableEmptyLabel = "—",
  formatNumber,
  format = METRIC_FORMATS.count,
  locale = "en-US",
  height = 150,
}: {
  id: string;
  title: string;
  description: string;
  unit: string;
  data: Array<{ label: string; value: number; tone?: "ok" | "warn" | "danger" | "neutral" }>;
  tableLabel: string;
  tableEmptyLabel?: string;
  formatNumber?: (n: number) => string;
  format?: MetricFormat;
  locale?: string;
  height?: number;
}) {
  const formatValue = formatNumber ?? ((value: number) => formatMetric(value, format, locale) ?? "—");
  const width = 640;
  const presentation = categoryPresentation(data);
  const horizontal = presentation === "ranked";
  const maxValue = Math.max(1, ...data.map((datum) => Number.isFinite(datum.value) ? datum.value : 0));
  const rects = bars(
    data.map((d) => Number.isFinite(d.value) ? d.value : 0),
    { width, height, gap: 14, padY: 8 },
  );
  return (
    <figure data-presentation={presentation}>
      {horizontal ? (
        <div role="list" aria-label={`${title}. ${description}`} className="space-y-2">
          {data.map((datum) => {
            const value = Number.isFinite(datum.value) ? datum.value : null;
            const fill = datum.tone ? TONE_BG[datum.tone] : "bg-primary";
            return (
              <div key={datum.label} role="listitem" className="grid grid-cols-[minmax(0,1.3fr)_minmax(3rem,2fr)_auto] items-center gap-2 text-xs">
                <span className="break-words text-muted">{datum.label}</span>
                <span className="h-3 overflow-hidden rounded-full bg-slate-100">
                  <span
                    className={`block h-full rounded-full ${fill}`}
                    style={{ width: `${value === null ? 0 : Math.max(0, value) / maxValue * 100}%` }}
                  />
                </span>
                <strong className="min-w-[3rem] text-end tabular-nums text-ink">
                  {value === null ? tableEmptyLabel : formatValue(value)}
                </strong>
              </div>
            );
          })}
        </div>
      ) : (
        <>
          <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-labelledby={`${id}-title ${id}-desc`} className="w-full">
            <title id={`${id}-title`}>{title}</title>
            <desc id={`${id}-desc`}>{description}</desc>
            <line x1={0} x2={width} y1={height - 1} y2={height - 1} className="stroke-slate-200" />
            {rects.map((rect, index) => (
              <rect
                key={index}
                x={rect.x}
                y={data[index].value > 0 ? Math.min(rect.y, height - 3) : rect.y}
                width={rect.width}
                height={data[index].value > 0 ? Math.max(rect.height, 2) : rect.height}
                rx={4}
                className={data[index].tone ? TONE_FILL[data[index].tone!] : "fill-primary"}
              />
            ))}
          </svg>
          <figcaption className="mt-1 grid gap-x-3 text-xs text-muted" style={{ gridTemplateColumns: `repeat(${Math.max(1, data.length)}, minmax(0, 1fr))` }}>
            {data.map((datum) => (
              <span key={datum.label} className="min-w-0 break-words px-1 text-center">
                {datum.label}
                <strong className="block tabular-nums text-ink">
                  {Number.isFinite(datum.value) ? formatValue(datum.value) : tableEmptyLabel}
                </strong>
              </span>
            ))}
          </figcaption>
        </>
      )}
      <div className="mt-1 text-xs text-muted">{unit}</div>
      <ChartDataTable
        caption={tableLabel}
        columns={[title, unit]}
        rows={data.map((datum) => [
          datum.label,
          Number.isFinite(datum.value) ? formatValue(datum.value) : tableEmptyLabel,
        ])}
        formatNumber={formatValue}
      />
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
  formatNumber,
  format,
  locale = "en-US",
  formatPercent,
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
  formatNumber?: (n: number) => string;
  format?: MetricFormat;
  locale?: string;
  formatPercent?: (n: number) => string;
  size?: number;
  thickness?: number;
}) {
  const metricFormat = format ?? METRIC_FORMATS.count;
  const formatValue = formatNumber ?? ((value: number) => formatMetric(value, metricFormat, locale) ?? "—");
  const formatShare = formatPercent ?? ((value: number) => formatMetric(value * 100, METRIC_FORMATS.percent, locale) ?? "—");
  const values = slices.map((slice) => Number.isFinite(slice.value) ? Math.max(0, slice.value) : 0);
  const arcs = donutArcs(values, { size, thickness });
  const total = values.reduce((sum, value) => sum + value, 0);
  const presentation = categoryPresentation(slices, { partToWhole: true });
  const FILLS = ["fill-primary", "fill-teal-500", "fill-amber-400", "fill-slate-300"];
  return (
    <figure className="flex flex-wrap items-center gap-5" data-presentation={presentation}>
      <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-labelledby={`${id}-title ${id}-desc`} className="h-36 w-36 shrink-0">
        <title id={`${id}-title`}>{title}</title>
        <desc id={`${id}-desc`}>{description}</desc>
        {arcs.map((arc, i) => (
          <path key={i} d={arc.d} className={FILLS[i % FILLS.length]} />
        ))}
        <text x={size / 2} y={size / 2 - 2} textAnchor="middle" className="fill-ink text-lg font-bold">
          {formatValue(total)}
        </text>
        <text x={size / 2} y={size / 2 + 14} textAnchor="middle" className="fill-slate-500 text-xs">
          {centerLabel}
        </text>
      </svg>
      <div className="min-w-0 flex-1">
        <ul className="space-y-1 text-sm">
          {slices.map((s, i) => (
            <li key={s.label} className="flex items-start gap-2 text-xs">
              <svg viewBox="0 0 10 10" className="h-2.5 w-2.5 shrink-0" aria-hidden="true">
                <rect width={10} height={10} rx={2} className={FILLS[i % FILLS.length]} />
              </svg>
              <span className="min-w-0 flex-1 break-words text-muted">{s.label}</span>
              <span className="shrink-0 text-end font-semibold tabular-nums text-ink">
                {formatSafeNumber(s.value, formatValue)}
                <span className="ms-1 font-normal text-muted">
                  {total > 0 ? `(${formatShare(values[i] / total)})` : ""}
                </span>
              </span>
            </li>
          ))}
        </ul>
        <ChartDataTable
          caption={tableLabel}
          columns={[title, centerLabel, shareLabel]}
          rows={slices.map((s, i) => [
            s.label,
            Number.isFinite(s.value) ? formatValue(s.value) : "—",
            total > 0 ? formatShare(values[i] / total) : "—",
          ])}
          formatNumber={formatValue}
        />
      </div>
    </figure>
  );
}
