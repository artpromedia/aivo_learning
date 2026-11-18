import { InkDraftSchema, type InkDraft, type InputPointer, type StagePoint, type InkInterpretation } from "@aivo/tutor-surface-protocol";
import { canvasReducer, initialCanvasState } from "@aivo/scratch-pad/canvas-reducer";
import { validateStroke } from "@aivo/scratch-pad/stroke-model";
import type { ScratchPadCanvasSnapshot, ScratchPadStroke } from "@aivo/scratch-pad/types";

export type { InkDraft, InputPointer, StagePoint, InkInterpretation };
export const EMPTY_INK: InkDraft = { draftVersion: 1, strokes: [] };
export const INK_LIMITS = { strokes: 128, points: 512, bytes: 262144 } as const;
const clamp = (n: number) => Math.min(1, Math.max(0, n));

/** Evenly decimate while retaining BOTH endpoints; empty strokes and dots are valid. */
export function capPoints(points: readonly StagePoint[], limit: number = INK_LIMITS.points): StagePoint[] {
  const sorted = points.filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.tMs)).map((p) => ({
    x: clamp(p.x), y: clamp(p.y), tMs: Math.max(0, p.tMs), ...(Number.isFinite(p.pressure) ? { pressure: clamp(p.pressure!) } : {}),
  })).sort((a, b) => a.tMs - b.tMs);
  if (sorted.length <= limit) return sorted;
  return Array.from({ length: limit }, (_, i) => sorted[Math.round(i * (sorted.length - 1) / (limit - 1))]);
}
export function boundInk(draft: InkDraft): { draft: InkDraft; limited: boolean } {
  let limited = draft.strokes.length > INK_LIMITS.strokes;
  const seen = new Set<string>();
  const strokes = draft.strokes.slice(-INK_LIMITS.strokes).filter((s) => !seen.has(s.strokeId) && !!seen.add(s.strokeId)).map((s) => {
    if (s.points.length > INK_LIMITS.points) limited = true;
    return { ...s, points: capPoints(s.points) };
  });
  const value: InkDraft = { draftVersion: 1, strokes, ...(draft.answerRegionId ? { answerRegionId: draft.answerRegionId } : {}) };
  // Size each changed stroke rather than serializing the whole problem each pass.
  // A worst-case 128-stroke draft must not block input for seconds.
  const size = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).length;
  let bytes = size(value);
  for (const stroke of strokes) {
    let previous = size(stroke);
    while (bytes > INK_LIMITS.bytes && stroke.points.length > 2) {
      stroke.points = capPoints(stroke.points, Math.max(2, Math.floor(stroke.points.length / 2)));
      const next = size(stroke); bytes += next - previous; previous = next;
      limited = true;
    }
    if (bytes <= INK_LIMITS.bytes) break;
  }
  return { draft: InkDraftSchema.parse(value), limited };
}
export function appendStroke(draft: InkDraft, stroke: InkDraft["strokes"][number]) {
  if (draft.strokes.some((s) => s.strokeId === stroke.strokeId)) return { draft, limited: false };
  return boundInk({ ...draft, strokes: [...draft.strokes, stroke] });
}
/** A compatible legacy VECTOR snapshot, never an image or an ownership migration. */
export function inkToScratchSnapshot(draft: InkDraft): ScratchPadCanvasSnapshot {
  const strokes: ScratchPadStroke[] = draft.strokes.filter((s) => s.points.length > 0).map((s) => ({
    id: s.strokeId, tool: "pen", color: "#1f2937", width: 3,
    points: s.points.map((p) => ({ x: p.x, y: p.y, t: p.tMs, pointerType: s.pointer === "unknown" ? "mouse" as const : s.pointer, ...(p.pressure !== undefined ? { pressure: p.pressure } : {}) })),
    createdAt: new Date(0).toISOString(),
  }));
  const valid = strokes.filter((s) => validateStroke(s).length === 0);
  return { strokes: valid, objects: [] };
}
/** Reuse scratch-pad undo semantics without keeping a second presentation reducer. */
export function undoInk(draft: InkDraft): InkDraft {
  const last = draft.strokes.at(-1);
  if (!last) return draft;
  const snapshot = inkToScratchSnapshot({ draftVersion: 1, strokes: [last] });
  const stroke = snapshot.strokes[0];
  if (!stroke) return { ...draft, strokes: draft.strokes.slice(0, -1) };
  const restored = canvasReducer(initialCanvasState(), { type: "restore", snapshot: inkToScratchSnapshot({ ...draft, strokes: draft.strokes.slice(0, -1) }) });
  const result = canvasReducer(canvasReducer(restored, { type: "stroke_completed", stroke }), { type: "undo" });
  const retained = new Set(result.strokes.map((s) => s.id));
  return { ...draft, strokes: draft.strokes.filter((s) => s.strokeId !== last.strokeId && (!s.points.length || retained.has(s.strokeId))) };
}
type XY = Pick<StagePoint, "x" | "y">;
const cross = (o: XY, a: XY, b: XY) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
function pointSegment2(p: XY, a: XY, b: XY): number {
  const dx = b.x - a.x, dy = b.y - a.y, len = dx * dx + dy * dy;
  const t = len === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len));
  return (p.x - a.x - t * dx) ** 2 + (p.y - a.y - t * dy) ** 2;
}
/** Squared distance between two segments (zero when they cross); points are degenerate segments. */
function segmentDistance2(a: XY, b: XY, c: XY, d: XY): number {
  const d1 = cross(c, d, a), d2 = cross(c, d, b), d3 = cross(a, b, c), d4 = cross(a, b, d);
  if (((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) && ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))) return 0;
  return Math.min(pointSegment2(a, c, d), pointSegment2(b, c, d), pointSegment2(c, a, b), pointSegment2(d, a, b));
}
/** Whole-stroke erasure for a reported pen eraser: strokes the eraser path touches are removed. */
export function eraseInk(draft: InkDraft, path: readonly StagePoint[], radius = 0.02): { draft: InkDraft; erased: readonly string[] } {
  if (!path.length) return { draft, erased: [] };
  const r2 = radius * radius;
  const segments = (points: readonly StagePoint[]) => points.length === 1 ? [[points[0], points[0]] as const] : points.slice(1).map((p, i) => [points[i], p] as const);
  const eraser = segments(path);
  const touched = (points: readonly StagePoint[]) => segments(points).some(([a, b]) => eraser.some(([c, d]) => segmentDistance2(a, b, c, d) <= r2));
  const erased = draft.strokes.filter((s) => s.points.length > 0 && touched(s.points)).map((s) => s.strokeId);
  if (!erased.length) return { draft, erased };
  const gone = new Set(erased);
  return { draft: { ...draft, strokes: draft.strokes.filter((s) => !gone.has(s.strokeId)) }, erased };
}
export function interpretInk(): InkInterpretation {
  // StubInkAssessor has zero confidence. No local recognition is a scoring authority.
  return { kind: "needs_confirmation", reason: "unavailable" };
}

export type InputMode = "pen" | "finger";
export interface PointerSample { id: number; pointer: InputPointer; x: number; y: number; tMs: number; pressure?: number }
export function inputPointer(value: unknown): InputPointer { return value === "pen" || value === "touch" || value === "mouse" ? value : "unknown"; }
/** One owner, typed pointer classification only, immediate explicit Finger override. */
export function createGestureArbiter() {
  let owner: number | null = null;
  let pen = false;
  let penUntil = -Infinity;
  let mode: InputMode = "finger";
  return {
    setMode(next: InputMode) { owner = null; pen = false; mode = next; if (next === "finger") penUntil = -Infinity; },
    begin(sample: PointerSample) {
      if (owner !== null || (mode === "pen" && sample.pointer === "touch" && (pen || sample.tMs < penUntil))) return false;
      // In explicit Pen mode unknown/touch cannot masquerade as a stylus.
      if (mode === "pen" && sample.pointer !== "pen" && sample.pointer !== "mouse") return false;
      owner = sample.id; pen = sample.pointer === "pen"; return true;
    },
    owns(id: number) { return owner === id; },
    end(id: number, tMs: number) { if (owner !== id) return false; if (pen) penUntil = tMs + 300; owner = null; pen = false; return true; },
    cancel(tMs: number) { if (pen) penUntil = tMs + 300; owner = null; pen = false; },
  };
}
