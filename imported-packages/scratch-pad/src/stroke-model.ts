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
