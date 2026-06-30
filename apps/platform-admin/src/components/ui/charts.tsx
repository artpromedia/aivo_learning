import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import {
  linePoints,
  linePath,
  areaPath,
  donutArcs,
  bars,
  clampPct,
} from "@/lib/charts/geometry";

/**
 * Dependency-free SVG chart kit for the platform-admin console. Every chart is a
 * pure server component (no "use client"), so the operational dashboard streams
 * fully-rendered markup — no charting library in the bundle, no hydration. The
 * geometry lives in `@/lib/charts/geometry` and is unit-tested separately.
 *
 * All charts share `ChartCard`, which owns the title/legend chrome plus the
 * loading / empty / error states the dashboard needs (§7).
 */

type State = "ok" | "empty" | "error" | "loading";

export function ChartCard({
  title,
  subtitle,
  badge,
  state = "ok",
  errorDetail,
  footer,
  className,
  children,
}: {
  title: string;
  subtitle?: string;
  badge?: ReactNode;
  state?: State;
  errorDetail?: string;
  footer?: ReactNode;
  className?: string;
  children?: ReactNode;
}) {
  return (
    <div className={cn("rounded-2xl border border-plane-200 bg-white p-5 shadow-sm", className)}>
      <div className="mb-3 flex items-start justify-between gap-2">
        <div>
          <h3 className="font-heading text-[14.5px] font-semibold text-ink">{title}</h3>
          {subtitle ? <p className="mt-0.5 text-[12px] text-slate-400">{subtitle}</p> : null}
        </div>
        {badge}
      </div>
      {state === "ok" ? (
        children
      ) : (
        <ChartPlaceholder state={state} errorDetail={errorDetail} />
      )}
      {state === "ok" && footer ? <div className="mt-3">{footer}</div> : null}
    </div>
  );
}

function ChartPlaceholder({ state, errorDetail }: { state: State; errorDetail?: string }) {
  if (state === "loading") {
    return (
      <div className="space-y-2.5 py-2" aria-hidden>
        <div className="h-3 w-1/3 animate-pulse rounded bg-plane-100" />
        <div className="h-28 w-full animate-pulse rounded-xl bg-plane-100" />
        <div className="h-3 w-1/2 animate-pulse rounded bg-plane-100" />
      </div>
    );
  }
  if (state === "error") {
    return (
      <div className="grid h-32 place-items-center rounded-xl border border-dashed border-red-200 bg-red-50/40 px-4 text-center">
        <div>
          <p className="text-[13px] font-semibold text-red-700">Couldn’t load this metric</p>
          <p className="mt-0.5 text-[11.5px] text-red-500">{errorDetail || "The upstream service was unreachable."}</p>
        </div>
      </div>
    );
  }
  return (
    <div className="grid h-32 place-items-center rounded-xl border border-dashed border-plane-200 bg-plane-50 px-4 text-center">
      <p className="text-[12.5px] font-semibold text-slate-400">No data yet</p>
    </div>
  );
}

// ── Trend (multi-series area + line) ────────────────────────────────────────

export interface TrendSeries {
  label: string;
  color: string;
  values: number[];
}

export function TrendChart({
  labels,
  series,
  height = 180,
}: {
  labels: string[];
  series: TrendSeries[];
  height?: number;
}) {
  const W = 640;
  const H = height;
  const padX = 8;
  const padY = 14;
  const max = Math.max(1, ...series.flatMap((s) => s.values));
  const baselineY = H - padY;
  const gridYs = [0.25, 0.5, 0.75].map((t) => padY + (H - padY * 2) * t);

  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" preserveAspectRatio="none" role="img">
        {gridYs.map((y, i) => (
          <line key={i} x1={0} x2={W} y1={y} y2={y} stroke="#EEF1F6" strokeWidth={1} />
        ))}
        {series.map((s) => {
          const pts = linePoints(s.values, { width: W, height: H, padX, padY, min: 0, max });
          const gid = `grad-${s.label.replace(/\W/g, "")}`;
          return (
            <g key={s.label}>
              <defs>
                <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={s.color} stopOpacity={0.22} />
                  <stop offset="100%" stopColor={s.color} stopOpacity={0} />
                </linearGradient>
              </defs>
              <path d={areaPath(pts, baselineY)} fill={`url(#${gid})`} />
              <path d={linePath(pts)} fill="none" stroke={s.color} strokeWidth={2.25} strokeLinejoin="round" strokeLinecap="round" />
              {pts.length <= 14
                ? pts.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={2.4} fill={s.color} />)
                : null}
            </g>
          );
        })}
      </svg>
      <div className="mt-2 flex items-center justify-between text-[10.5px] font-semibold text-slate-400">
        <span>{labels[0]}</span>
        {labels.length > 2 ? <span>{labels[Math.floor(labels.length / 2)]}</span> : null}
        <span>{labels[labels.length - 1]}</span>
      </div>
      <Legend items={series.map((s) => ({ label: s.label, color: s.color }))} />
    </div>
  );
}

// ── Bars ────────────────────────────────────────────────────────────────────

export interface BarDatum {
  label: string;
  value: number;
  color?: string;
}

export function BarsChart({ data, height = 170, accent = "#7C3AED" }: { data: BarDatum[]; height?: number; accent?: string }) {
  const W = 640;
  const H = height;
  const padY = 6;
  const rects = bars(data.map((d) => d.value), { width: W, height: H, gap: Math.max(8, 640 / data.length / 3), padY });
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" preserveAspectRatio="none" role="img">
        {rects.map((r, i) => (
          <g key={i}>
            <rect x={r.x} y={r.y} width={r.width} height={Math.max(r.height, data[i].value > 0 ? 2 : 0)} rx={5} fill={data[i].color || accent} />
          </g>
        ))}
      </svg>
      <div className="mt-2 grid text-center text-[10.5px] font-semibold text-slate-500" style={{ gridTemplateColumns: `repeat(${data.length}, minmax(0, 1fr))` }}>
        {data.map((d) => (
          <div key={d.label} className="min-w-0">
            <div className="truncate" title={d.label}>{d.label}</div>
            <div className="font-extrabold text-ink">{d.value.toLocaleString()}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

// ── Donut ─────────────────────────────────────────────────────────────────

export interface Slice {
  label: string;
  value: number;
  color: string;
}

export function DonutChart({ slices, size = 168, thickness = 26, centerLabel, centerValue }: {
  slices: Slice[];
  size?: number;
  thickness?: number;
  centerLabel?: string;
  centerValue?: string;
}) {
  const total = slices.reduce((s, x) => s + Math.max(0, x.value), 0);
  const arcs = donutArcs(slices.map((s) => s.value), { size, thickness });
  const r = size / 2 - thickness / 2;
  return (
    <div className="flex items-center gap-4">
      <svg viewBox={`0 0 ${size} ${size}`} width={size} height={size} className="shrink-0" role="img">
        {arcs.map((a, i) =>
          a.full ? (
            <circle key={i} cx={size / 2} cy={size / 2} r={r} fill="none" stroke={slices[i].color} strokeWidth={thickness} />
          ) : a.d ? (
            <path key={i} d={a.d} fill={slices[i].color} />
          ) : null,
        )}
        <text x={size / 2} y={size / 2 - 4} textAnchor="middle" className="fill-ink font-heading" style={{ fontSize: 22, fontWeight: 600 }}>
          {centerValue ?? total.toLocaleString()}
        </text>
        <text x={size / 2} y={size / 2 + 14} textAnchor="middle" className="fill-slate-400" style={{ fontSize: 10.5, fontWeight: 700 }}>
          {centerLabel ?? "total"}
        </text>
      </svg>
      <ul className="min-w-0 flex-1 space-y-1.5">
        {slices.map((s) => {
          const pct = total > 0 ? Math.round((Math.max(0, s.value) / total) * 100) : 0;
          return (
            <li key={s.label} className="flex items-center gap-2 text-[12.5px]">
              <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={{ background: s.color }} />
              <span className="min-w-0 flex-1 truncate text-slate-600">{s.label}</span>
              <span className="font-bold tabular-nums text-ink">{s.value.toLocaleString()}</span>
              <span className="w-9 text-right tabular-nums text-slate-400">{pct}%</span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// ── Progress ─────────────────────────────────────────────────────────────────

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
      <div className="h-2.5 w-full overflow-hidden rounded-full bg-plane-100">
        <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: tone }} />
      </div>
      {caption ? <p className="mt-1 text-[11px] text-slate-400">{caption}</p> : null}
    </div>
  );
}

// ── Funnel ───────────────────────────────────────────────────────────────────

export interface FunnelStep {
  label: string;
  value: number;
  color?: string;
}

export function Funnel({ steps, accent = "#06B6D4" }: { steps: FunnelStep[]; accent?: string }) {
  const top = Math.max(1, ...steps.map((s) => s.value));
  return (
    <ul className="space-y-2">
      {steps.map((s, i) => {
        const pct = clampPct((s.value / top) * 100);
        const ofTop = steps[0]?.value ? Math.round((s.value / steps[0].value) * 100) : 0;
        return (
          <li key={s.label}>
            <div className="mb-0.5 flex items-center justify-between text-[12px]">
              <span className="font-semibold text-slate-600">{s.label}</span>
              <span className="tabular-nums text-slate-400">
                <span className="font-bold text-ink">{s.value.toLocaleString()}</span>
                {i > 0 ? <span className="ml-1.5">{ofTop}%</span> : null}
              </span>
            </div>
            <div className="h-6 w-full overflow-hidden rounded-lg bg-plane-100">
              <div className="h-full rounded-lg" style={{ width: `${Math.max(pct, 4)}%`, background: s.color || accent }} />
            </div>
          </li>
        );
      })}
    </ul>
  );
}

// ── Sparkline (inline trend for KPI cards) ──────────────────────────────────

export function Sparkline({ values, color = "#7C3AED", width = 96, height = 28 }: {
  values: number[];
  color?: string;
  width?: number;
  height?: number;
}) {
  if (values.length < 2) return null;
  const pts = linePoints(values, { width, height, padX: 1, padY: 3, min: 0 });
  return (
    <svg viewBox={`0 0 ${width} ${height}`} width={width} height={height} className="overflow-visible" aria-hidden>
      <path d={areaPath(pts, height - 1)} fill={color} fillOpacity={0.12} />
      <path d={linePath(pts)} fill="none" stroke={color} strokeWidth={1.75} strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={pts[pts.length - 1].x} cy={pts[pts.length - 1].y} r={2} fill={color} />
    </svg>
  );
}

function Legend({ items }: { items: { label: string; color: string }[] }) {
  return (
    <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1">
      {items.map((it) => (
        <span key={it.label} className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-slate-500">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ background: it.color }} />
          {it.label}
        </span>
      ))}
    </div>
  );
}
