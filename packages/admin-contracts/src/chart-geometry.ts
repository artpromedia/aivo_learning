/**
 * Pure SVG chart geometry — no React, no DOM, no dependencies. SHARED by
 * both admin surfaces (platform-admin plane charts and the warm customer
 * charts in apps/web): the math is identical, the chrome never is. Charts
 * on both surfaces render server-side from these helpers, so there is no
 * client charting bundle and no hydration cost.
 */

export interface Pt {
  x: number;
  y: number;
}

export interface ObservedSegment {
  start: number;
  end: number;
}

/** Return contiguous ranges of finite observations; every other value is a gap. */
export function observedSegments(values: ReadonlyArray<number | null | undefined>): ObservedSegment[] {
  const segments: ObservedSegment[] = [];
  let start: number | null = null;
  values.forEach((value, index) => {
    if (typeof value === "number" && Number.isFinite(value)) {
      if (start === null) start = index;
      return;
    }
    if (start !== null) {
      segments.push({ start, end: index - 1 });
      start = null;
    }
  });
  if (start !== null) segments.push({ start, end: values.length - 1 });
  return segments;
}

/** Keep a sparse set of trend markers while preserving every segment boundary. */
export function trendMarkerIndices(
  values: ReadonlyArray<number | null | undefined>,
  maxMarkers = 16,
): number[] {
  if (values.length === 0) return [];
  const step = Math.max(1, Math.ceil(values.length / Math.max(1, maxMarkers)));
  const observed = (index: number) =>
    typeof values[index] === "number" && Number.isFinite(values[index]);
  const indices = new Set<number>();
  values.forEach((_, index) => {
    if (index % step === 0 && observed(index)) indices.add(index);
  });
  const segments = observedSegments(values);
  for (const segment of segments) {
    indices.add(segment.start);
    indices.add(segment.end);
  }
  const last = segments.at(-1);
  if (last) indices.add(last.end);
  return [...indices].sort((a, b) => a - b);
}

/** Round a max up to a "nice" axis ceiling (1/2/5 × 10^n) so gridlines read cleanly. */
export function niceCeil(max: number): number {
  if (!Number.isFinite(max) || max <= 0) return 1;
  const pow = Math.pow(10, Math.floor(Math.log10(max)));
  const norm = max / pow; // 1..<10
  const step = norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10;
  return step * pow;
}

/**
 * Map a numeric series to SVG points within a padded box. y grows downward, so a
 * larger value sits higher (smaller y). `min`/`max` default to the data range
 * (with `min` floored to 0 so trends read against a true baseline).
 */
export function linePoints(
  values: number[],
  opts: { width: number; height: number; padX?: number; padY?: number; min?: number; max?: number },
): Pt[] {
  const { width, height, padX = 0, padY = 0 } = opts;
  const n = values.length;
  if (n === 0) return [];
  const lo = opts.min ?? Math.min(0, ...values);
  const hiRaw = opts.max ?? Math.max(...values);
  const hi = hiRaw <= lo ? lo + 1 : hiRaw; // avoid /0 on a flat series
  const innerW = Math.max(0, width - padX * 2);
  const innerH = Math.max(0, height - padY * 2);
  return values.map((v, i) => {
    const x = padX + (n === 1 ? innerW / 2 : (innerW * i) / (n - 1));
    const t = (v - lo) / (hi - lo);
    const y = padY + innerH * (1 - t);
    return { x: round(x), y: round(y) };
  });
}

/** Polyline path through points: "M x y L x y …". */
export function linePath(pts: Pt[]): string {
  if (pts.length === 0) return "";
  return pts.map((p, i) => `${i === 0 ? "M" : "L"} ${p.x} ${p.y}`).join(" ");
}

/** Closed area path under a polyline down to `baselineY`. */
export function areaPath(pts: Pt[], baselineY: number): string {
  if (pts.length === 0) return "";
  const first = pts[0];
  const last = pts[pts.length - 1];
  return `${linePath(pts)} L ${last.x} ${round(baselineY)} L ${first.x} ${round(baselineY)} Z`;
}

export function polar(cx: number, cy: number, r: number, angleRad: number): Pt {
  return { x: round(cx + r * Math.cos(angleRad)), y: round(cy + r * Math.sin(angleRad)) };
}

export interface DonutArc {
  d: string;
  fraction: number;
  /** True when this slice is the whole ring (renders as a full circle, not an arc). */
  full: boolean;
}

/**
 * Annulus (donut) segments for a set of non-negative values. Angles start at the
 * top (−90°) and sweep clockwise. A lone non-zero slice is flagged `full` so the
 * component draws a closed ring rather than a degenerate 360° arc.
 */
export function donutArcs(values: number[], opts: { size: number; thickness: number }): DonutArc[] {
  const { size, thickness } = opts;
  const total = values.reduce((s, v) => s + Math.max(0, v), 0);
  const cx = size / 2;
  const cy = size / 2;
  const rOuter = size / 2;
  const rInner = Math.max(0, size / 2 - thickness);
  if (total <= 0) return values.map(() => ({ d: "", fraction: 0, full: false }));

  const nonZero = values.filter((v) => v > 0).length;
  let acc = -Math.PI / 2; // 12 o'clock
  return values.map((vRaw) => {
    const v = Math.max(0, vRaw);
    const fraction = v / total;
    if (v <= 0) return { d: "", fraction: 0, full: false };
    if (nonZero === 1) {
      // Whole ring — annulus between two circles; SVG arcs can't draw a 360° arc.
      return { d: "", fraction, full: true };
    }
    const start = acc;
    const end = acc + fraction * Math.PI * 2;
    acc = end;
    const largeArc = end - start > Math.PI ? 1 : 0;
    const o1 = polar(cx, cy, rOuter, start);
    const o2 = polar(cx, cy, rOuter, end);
    const i2 = polar(cx, cy, rInner, end);
    const i1 = polar(cx, cy, rInner, start);
    const d = [
      `M ${o1.x} ${o1.y}`,
      `A ${rOuter} ${rOuter} 0 ${largeArc} 1 ${o2.x} ${o2.y}`,
      `L ${i2.x} ${i2.y}`,
      `A ${rInner} ${rInner} 0 ${largeArc} 0 ${i1.x} ${i1.y}`,
      "Z",
    ].join(" ");
    return { d, fraction, full: false };
  });
}

/** Bar layout: x/width per value within a padded box, heights scaled to `max`. */
export interface BarRect {
  x: number;
  y: number;
  width: number;
  height: number;
}
export function bars(
  values: number[],
  opts: { width: number; height: number; gap?: number; padY?: number; max?: number },
): BarRect[] {
  const { width, height, gap = 6, padY = 0 } = opts;
  const n = values.length;
  if (n === 0) return [];
  const max = opts.max ?? niceCeil(Math.max(0, ...values));
  const innerH = Math.max(0, height - padY * 2);
  const slot = width / n;
  const bw = Math.max(1, slot - gap);
  return values.map((v, i) => {
    const t = max > 0 ? Math.max(0, v) / max : 0;
    const h = innerH * t;
    return {
      x: round(i * slot + (slot - bw) / 2),
      y: round(padY + innerH - h),
      width: round(bw),
      height: round(h),
    };
  });
}

/** Clamp a 0..100-ish percentage to [0, 100] for progress bars. */
export function clampPct(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, value));
}

function round(n: number): number {
  return Math.round(n * 100) / 100;
}
