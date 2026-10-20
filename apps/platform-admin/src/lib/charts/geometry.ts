export interface Pt {
  x: number;
  y: number;
}

export interface DonutArc {
  d: string;
  fraction: number;
  full: boolean;
}

export interface BarRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function niceCeil(max: number): number {
  if (!Number.isFinite(max) || max <= 0) return 1;
  const pow = Math.pow(10, Math.floor(Math.log10(max)));
  const norm = max / pow;
  return (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 5 ? 5 : 10) * pow;
}

export function linePoints(
  values: number[],
  opts: { width: number; height: number; padX?: number; padY?: number; min?: number; max?: number },
): Pt[] {
  const { width, height, padX = 0, padY = 0 } = opts;
  const n = values.length;
  if (n === 0) return [];
  const lo = opts.min ?? Math.min(0, ...values);
  const hiRaw = opts.max ?? Math.max(...values);
  const hi = hiRaw <= lo ? lo + 1 : hiRaw;
  const innerW = Math.max(0, width - padX * 2);
  const innerH = Math.max(0, height - padY * 2);
  return values.map((value, index) => ({
    x: round(padX + (n === 1 ? innerW / 2 : (innerW * index) / (n - 1))),
    y: round(padY + innerH * (1 - (value - lo) / (hi - lo))),
  }));
}

export function linePath(points: Pt[]): string {
  if (points.length === 0) return "";
  return points.map((point, index) => `${index === 0 ? "M" : "L"} ${point.x} ${point.y}`).join(" ");
}

export function areaPath(points: Pt[], baselineY: number): string {
  if (points.length === 0) return "";
  const first = points[0];
  const last = points[points.length - 1];
  return `${linePath(points)} L ${last.x} ${round(baselineY)} L ${first.x} ${round(baselineY)} Z`;
}

export function polar(cx: number, cy: number, r: number, angleRad: number): Pt {
  return { x: round(cx + r * Math.cos(angleRad)), y: round(cy + r * Math.sin(angleRad)) };
}

export function donutArcs(values: number[], opts: { size: number; thickness: number }): DonutArc[] {
  const { size, thickness } = opts;
  const total = values.reduce((sum, value) => sum + Math.max(0, value), 0);
  const cx = size / 2;
  const cy = size / 2;
  const rOuter = size / 2;
  const rInner = Math.max(0, size / 2 - thickness);
  if (total <= 0) return values.map(() => ({ d: "", fraction: 0, full: false }));

  const nonZero = values.filter((value) => value > 0).length;
  let angle = -Math.PI / 2;
  return values.map((rawValue) => {
    const value = Math.max(0, rawValue);
    const fraction = value / total;
    if (value <= 0) return { d: "", fraction: 0, full: false };
    if (nonZero === 1) return { d: "", fraction, full: true };
    const start = angle;
    const end = angle + fraction * Math.PI * 2;
    angle = end;
    const largeArc = end - start > Math.PI ? 1 : 0;
    const outerStart = polar(cx, cy, rOuter, start);
    const outerEnd = polar(cx, cy, rOuter, end);
    const innerEnd = polar(cx, cy, rInner, end);
    const innerStart = polar(cx, cy, rInner, start);
    return {
      d: [
        `M ${outerStart.x} ${outerStart.y}`,
        `A ${rOuter} ${rOuter} 0 ${largeArc} 1 ${outerEnd.x} ${outerEnd.y}`,
        `L ${innerEnd.x} ${innerEnd.y}`,
        `A ${rInner} ${rInner} 0 ${largeArc} 0 ${innerStart.x} ${innerStart.y}`,
        "Z",
      ].join(" "),
      fraction,
      full: false,
    };
  });
}

export function bars(
  values: number[],
  opts: { width: number; height: number; gap?: number; padY?: number; max?: number },
): BarRect[] {
  const { width, height, gap = 6, padY = 0 } = opts;
  if (values.length === 0) return [];
  const max = opts.max ?? niceCeil(Math.max(0, ...values));
  const innerH = Math.max(0, height - padY * 2);
  const slot = width / values.length;
  const barWidth = Math.max(1, slot - gap);
  return values.map((value, index) => {
    const barHeight = innerH * (max > 0 ? Math.max(0, value) / max : 0);
    return {
      x: round(index * slot + (slot - barWidth) / 2),
      y: round(padY + innerH - barHeight),
      width: round(barWidth),
      height: round(barHeight),
    };
  });
}

export function clampPct(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, value));
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}
