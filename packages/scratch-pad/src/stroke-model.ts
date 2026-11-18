/**
 * Vector stroke model — validation, normalization, and stats.
 *
 * Strokes are stored as structured data (points with time/pressure/tilt),
 * never as a flat screenshot. The preview raster is generated separately;
 * these helpers keep the vector source of truth clean and bounded.
 */
import type {
  ScratchPadPoint,
  ScratchPadStroke,
  ScratchPadCanvasSnapshot,
  ScratchPadPointerType,
} from "./types.js";

export const MAX_POINTS_PER_STROKE = 4000;
export const MAX_STROKES_PER_PAGE = 2000;
export const MAX_STROKE_WIDTH = 64;
export const MIN_STROKE_WIDTH = 1;

const STROKE_TOOLS = new Set(["pen", "pencil", "marker", "eraser", "highlighter"]);
const POINTER_TYPES = new Set<ScratchPadPointerType>(["touch", "pen", "mouse"]);
/** #rgb / #rrggbb only — never arbitrary CSS (no url(), no gradients). */
const SAFE_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

export interface StrokeValidationIssue {
  strokeId: string;
  code: string;
  detail: string;
}

export function validateStroke(stroke: ScratchPadStroke): StrokeValidationIssue[] {
  const issues: StrokeValidationIssue[] = [];
  const id = stroke?.id ?? "(missing)";
  if (!stroke || typeof stroke !== "object") {
    return [{ strokeId: id, code: "not_object", detail: "stroke must be an object" }];
  }
  if (!stroke.id || typeof stroke.id !== "string") {
    issues.push({ strokeId: id, code: "missing_id", detail: "stroke.id required" });
  }
  if (!STROKE_TOOLS.has(stroke.tool)) {
    issues.push({ strokeId: id, code: "invalid_tool", detail: String(stroke.tool) });
  }
  if (typeof stroke.color !== "string" || !SAFE_COLOR_RE.test(stroke.color)) {
    issues.push({ strokeId: id, code: "unsafe_color", detail: String(stroke.color) });
  }
  if (
    typeof stroke.width !== "number" ||
    !Number.isFinite(stroke.width) ||
    stroke.width < MIN_STROKE_WIDTH ||
    stroke.width > MAX_STROKE_WIDTH
  ) {
    issues.push({ strokeId: id, code: "invalid_width", detail: String(stroke.width) });
  }
  if (!Array.isArray(stroke.points) || stroke.points.length === 0) {
    issues.push({ strokeId: id, code: "no_points", detail: "stroke needs >=1 point" });
  } else {
    if (stroke.points.length > MAX_POINTS_PER_STROKE) {
      issues.push({
        strokeId: id,
        code: "too_many_points",
        detail: `${stroke.points.length} > ${MAX_POINTS_PER_STROKE}`,
      });
    }
    for (const p of stroke.points) {
      if (
        typeof p?.x !== "number" ||
        typeof p?.y !== "number" ||
        !Number.isFinite(p.x) ||
        !Number.isFinite(p.y)
      ) {
        issues.push({ strokeId: id, code: "invalid_point", detail: "non-finite coordinates" });
        break;
      }
      if (!POINTER_TYPES.has(p.pointerType)) {
        issues.push({ strokeId: id, code: "invalid_pointer_type", detail: String(p.pointerType) });
        break;
      }
      if (p.pressure != null && (p.pressure < 0 || p.pressure > 1)) {
        issues.push({ strokeId: id, code: "invalid_pressure", detail: String(p.pressure) });
        break;
      }
    }
  }
  return issues;
}

export function validateStrokes(strokes: ScratchPadStroke[]): StrokeValidationIssue[] {
  const issues: StrokeValidationIssue[] = [];
  if (strokes.length > MAX_STROKES_PER_PAGE) {
    issues.push({
      strokeId: "*",
      code: "too_many_strokes",
      detail: `${strokes.length} > ${MAX_STROKES_PER_PAGE}`,
    });
  }
  const seen = new Set<string>();
  for (const s of strokes) {
    if (s?.id && seen.has(s.id)) {
      issues.push({ strokeId: s.id, code: "duplicate_id", detail: "stroke id reused" });
    }
    if (s?.id) seen.add(s.id);
    issues.push(...validateStroke(s));
  }
  return issues;
}

/**
 * Point thinning for wire/storage efficiency: drops points closer than
 * `minDistance` canvas units to their predecessor (always keeps first/last).
 * Rendering keeps the full-resolution buffer; this runs on autosave payloads.
 */
export function simplifyPoints(points: ScratchPadPoint[], minDistance = 1.5): ScratchPadPoint[] {
  if (points.length <= 2) return points;
  const kept: ScratchPadPoint[] = [points[0]];
  let last = points[0];
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i];
    const dx = p.x - last.x;
    const dy = p.y - last.y;
    if (dx * dx + dy * dy >= minDistance * minDistance) {
      kept.push(p);
      last = p;
    }
  }
  kept.push(points[points.length - 1]);
  return kept;
}

export interface StrokeStats {
  strokeCount: number;
  pointCount: number;
  durationMs: number;
  erasureCount: number;
  pointerTypes: ScratchPadPointerType[];
  usedPressure: boolean;
  bounds: { minX: number; minY: number; maxX: number; maxY: number } | null;
}

export function computeStrokeStats(strokes: ScratchPadStroke[]): StrokeStats {
  let pointCount = 0;
  let durationMs = 0;
  let erasureCount = 0;
  let usedPressure = false;
  const pointerTypes = new Set<ScratchPadPointerType>();
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const s of strokes) {
    if (s.tool === "eraser") erasureCount++;
    pointCount += s.points.length;
    for (const p of s.points) {
      pointerTypes.add(p.pointerType);
      if (p.pressure != null && p.pressure > 0) usedPressure = true;
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    }
    const lastT = s.points.length ? s.points[s.points.length - 1].t : 0;
    durationMs += Math.max(0, lastT);
  }
  return {
    strokeCount: strokes.length,
    pointCount,
    durationMs,
    erasureCount,
    pointerTypes: [...pointerTypes],
    usedPressure,
    bounds: pointCount === 0 ? null : { minX, minY, maxX, maxY },
  };
}

/**
 * Accessibility description of a snapshot for screen readers and audit
 * descriptions. Educational language only — never clinical claims, and no
 * raw learner content.
 */
export function describeSnapshot(snapshot: ScratchPadCanvasSnapshot): string {
  const stats = computeStrokeStats(snapshot.strokes);
  const parts: string[] = [];
  if (stats.strokeCount > 0) {
    parts.push(`${stats.strokeCount} stroke${stats.strokeCount === 1 ? "" : "s"}`);
  }
  const labels = snapshot.objects.filter(
    (o) => o.kind === "text_label" || o.kind === "placed_label",
  ).length;
  if (labels > 0) parts.push(`${labels} label${labels === 1 ? "" : "s"}`);
  const shapes = snapshot.objects.filter((o) => o.kind === "shape").length;
  if (shapes > 0) parts.push(`${shapes} shape${shapes === 1 ? "" : "s"}`);
  const text = snapshot.objects.filter((o) => o.kind === "typed_text_block").length;
  if (text > 0) parts.push(`${text} typed text block${text === 1 ? "" : "s"}`);
  if (parts.length === 0) return "Empty scratch pad.";
  return `Scratch pad with ${parts.join(", ")}.`;
}

/**
 * G7: Normalize inbound stroke points so both tuple `[x, y, t?, pressure?]` and
 * structured `{ x, y, t, pointerType, pressure? }` payloads round-trip without
 * coordinate corruption while preserving validation guarantees.
 */
export function normalizeStrokePoint(
  raw: unknown,
  fallbackPointerType: ScratchPadPointerType = "pen",
): ScratchPadPoint | null {
  if (Array.isArray(raw)) {
    const [x, y, t, pressure] = raw;
    if (typeof x !== "number" || typeof y !== "number" || !Number.isFinite(x) || !Number.isFinite(y)) {
      return null;
    }
    const point: ScratchPadPoint = {
      x,
      y,
      t: typeof t === "number" && Number.isFinite(t) && t >= 0 ? Math.round(t) : 0,
      pointerType: POINTER_TYPES.has(fallbackPointerType) ? fallbackPointerType : "pen",
    };
    if (typeof pressure === "number" && Number.isFinite(pressure)) {
      point.pressure = pressure;
    }
    return point;
  }
  if (raw && typeof raw === "object") {
    const p = raw as Partial<ScratchPadPoint> & Record<string, unknown>;
    if (typeof p.x !== "number" || typeof p.y !== "number" || !Number.isFinite(p.x) || !Number.isFinite(p.y)) {
      return null;
    }
    const pointerType = (p.pointerType ?? fallbackPointerType) as ScratchPadPointerType;
    const out: ScratchPadPoint = {
      x: p.x,
      y: p.y,
      t: typeof p.t === "number" && Number.isFinite(p.t) && p.t >= 0 ? Math.round(p.t) : 0,
      pointerType,
    };
    if (p.pressure !== undefined) out.pressure = p.pressure;
    if (typeof p.tiltX === "number" && Number.isFinite(p.tiltX)) out.tiltX = p.tiltX;
    if (typeof p.tiltY === "number" && Number.isFinite(p.tiltY)) out.tiltY = p.tiltY;
    return out;
  }
  return null;
}

export function normalizeStroke(raw: unknown): ScratchPadStroke {
  if (!raw || typeof raw !== "object") return raw as ScratchPadStroke;
  const s = raw as ScratchPadStroke & { pointerType?: ScratchPadPointerType; points?: unknown[] };
  if (!Array.isArray(s.points)) return s;
  const fallbackPtr = POINTER_TYPES.has(s.pointerType as ScratchPadPointerType)
    ? (s.pointerType as ScratchPadPointerType)
    : "pen";
  const normalizedPoints: ScratchPadPoint[] = [];
  for (const pt of s.points) {
    const normPt = normalizeStrokePoint(pt, fallbackPtr);
    if (normPt) normalizedPoints.push(normPt);
    else normalizedPoints.push(pt as ScratchPadPoint);
  }
  return {
    id: s.id,
    tool: s.tool,
    color: typeof s.color === "string" ? s.color : "#000000",
    width: typeof s.width === "number" ? s.width : 3,
    points: normalizedPoints,
    createdAt: typeof s.createdAt === "string" && s.createdAt ? s.createdAt : new Date(0).toISOString(),
  };
}

export function normalizeStrokes(raw: unknown[]): ScratchPadStroke[] {
  if (!Array.isArray(raw)) return [];
  return raw.map((s) => normalizeStroke(s));
}

function distPointToSegmentSq(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
): number {
  const abx = bx - ax;
  const aby = by - ay;
  const lenSq = abx * abx + aby * aby;
  if (lenSq === 0) {
    const dx = px - ax;
    const dy = py - ay;
    return dx * dx + dy * dy;
  }
  const t = Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / lenSq));
  const cx = ax + t * abx;
  const cy = ay + t * aby;
  const dx = px - cx;
  const dy = py - cy;
  return dx * dx + dy * dy;
}

function eraserIntersectsStroke(eraser: ScratchPadStroke, ink: ScratchPadStroke): boolean {
  if (!eraser.points.length || !ink.points.length) return false;
  const radius = Math.max(6, ((ink.width || 3) + (eraser.width || 12)) / 2 + 4);
  const rSq = radius * radius;
  for (const ip of ink.points) {
    if (eraser.points.length === 1) {
      const ep = eraser.points[0]!;
      const dx = ip.x - ep.x;
      const dy = ip.y - ep.y;
      if (dx * dx + dy * dy <= rSq) return true;
    } else {
      for (let i = 0; i < eraser.points.length - 1; i++) {
        const a = eraser.points[i]!;
        const b = eraser.points[i + 1]!;
        if (distPointToSegmentSq(ip.x, ip.y, a.x, a.y, b.x, b.y) <= rSq) {
          return true;
        }
      }
    }
  }
  // Also check eraser vertices against ink segments and 2D segment-to-segment crossings.
  if (ink.points.length >= 2) {
    for (const ep of eraser.points) {
      for (let i = 0; i < ink.points.length - 1; i++) {
        const a = ink.points[i]!;
        const b = ink.points[i + 1]!;
        if (distPointToSegmentSq(ep.x, ep.y, a.x, a.y, b.x, b.y) <= rSq) {
          return true;
        }
      }
    }
    if (eraser.points.length >= 2) {
      for (let i = 0; i < eraser.points.length - 1; i++) {
        const e1 = eraser.points[i]!;
        const e2 = eraser.points[i + 1]!;
        for (let j = 0; j < ink.points.length - 1; j++) {
          const k1 = ink.points[j]!;
          const k2 = ink.points[j + 1]!;
          if (segmentsIntersect(e1.x, e1.y, e2.x, e2.y, k1.x, k1.y, k2.x, k2.y)) {
            return true;
          }
        }
      }
    }
  }
  return false;
}

function ccw(ax: number, ay: number, bx: number, by: number, cx: number, cy: number): number {
  return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
}

function onSegment(px: number, py: number, ax: number, ay: number, bx: number, by: number): boolean {
  return (
    px >= Math.min(ax, bx) &&
    px <= Math.max(ax, bx) &&
    py >= Math.min(ay, by) &&
    py <= Math.max(ay, by)
  );
}

function segmentsIntersect(
  a1x: number,
  a1y: number,
  a2x: number,
  a2y: number,
  b1x: number,
  b1y: number,
  b2x: number,
  b2y: number,
): boolean {
  const d1 = ccw(a1x, a1y, a2x, a2y, b1x, b1y);
  const d2 = ccw(a1x, a1y, a2x, a2y, b2x, b2y);
  const d3 = ccw(b1x, b1y, b2x, b2y, a1x, a1y);
  const d4 = ccw(b1x, b1y, b2x, b2y, a2x, a2y);
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) {
    return true;
  }
  if (d1 === 0 && onSegment(b1x, b1y, a1x, a1y, a2x, a2y)) return true;
  if (d2 === 0 && onSegment(b2x, b2y, a1x, a1y, a2x, a2y)) return true;
  if (d3 === 0 && onSegment(a1x, a1y, b1x, b1y, b2x, b2y)) return true;
  if (d4 === 0 && onSegment(a2x, a2y, b1x, b1y, b2x, b2y)) return true;
  return false;
}

/**
 * G7: Resolve chronological `write -> erase -> rewrite` sequences into the
 * remaining visible ink strokes. Earlier ink strokes intersected by a later
 * `eraser` stroke are removed, and `eraser` strokes themselves are omitted.
 */
export function effectiveInkStrokes(strokes: ScratchPadStroke[]): ScratchPadStroke[] {
  let active: ScratchPadStroke[] = [];
  for (const rawStroke of strokes) {
    const stroke = normalizeStroke(rawStroke);
    if (!stroke || !Array.isArray(stroke.points)) continue;
    if (stroke.tool === "eraser") {
      active = active.filter((ink) => !eraserIntersectsStroke(stroke, ink));
    } else {
      active.push(stroke);
    }
  }
  return active;
}

