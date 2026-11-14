/**
 * B12 — the durable ink / ruler / drawing artifact a learner builds on the
 * math surface, validated structurally on the way IN (bounded size, bounded
 * counts, numeric points) and again on the way OUT: a stored payload that no
 * longer validates is reported as `unreadable` — with its version, so a
 * client can overwrite it deliberately — never silently dropped or
 * coerced into an empty drawing.
 *
 * Hand-written validation (no schema library in learning-svc); every check
 * is a plain predicate. No eval.
 */

export const MATH_SURFACE_ARTIFACT_SCHEMA = "math-surface-artifact/1";
/** Hard cap on the serialized artifact (JSON bytes). */
export const MAX_ARTIFACT_BYTES = 256 * 1024;
export const MAX_STROKES = 2000;
export const MAX_POINTS_PER_STROKE = 4000;
export const MAX_MARKS = 500;

export type ArtifactTool = "pen" | "highlighter" | "eraser";
export type ArtifactState = "complete" | "incomplete" | "unreadable";

export interface ArtifactPoint {
  x: number;
  y: number;
  /** Pressure 0..1 when the device reports it. */
  p?: number;
}
export interface ArtifactStroke {
  tool: ArtifactTool;
  points: ArtifactPoint[];
  width?: number;
  color?: string;
}
export interface ArtifactRuler {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  visible: boolean;
}
export interface ArtifactMark {
  kind: "point" | "arc" | "label";
  x: number;
  y?: number;
  text?: string;
}
export interface MathSurfaceArtifact {
  schemaVersion: typeof MATH_SURFACE_ARTIFACT_SCHEMA;
  /** The client's own declaration: is the drawing finished? */
  complete: boolean;
  strokes: ArtifactStroke[];
  ruler?: ArtifactRuler;
  drawing?: {
    selectedTick?: number | null;
    expression?: string;
    marks?: ArtifactMark[];
  };
  canvas?: { width: number; height: number };
}

export type ArtifactValidation =
  | { ok: true; artifact: MathSurfaceArtifact; byteSize: number }
  | { ok: false; code: "artifact_invalid" | "artifact_too_large"; detail: string };

const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

function validatePoint(p: unknown, where: string): string | null {
  if (!isRecord(p)) return `${where}: point must be an object`;
  if (!isNum(p.x) || !isNum(p.y)) return `${where}: x and y must be finite numbers`;
  if (Math.abs(p.x) > 100_000 || Math.abs(p.y) > 100_000) return `${where}: coordinate out of range`;
  if (p.p !== undefined && (!isNum(p.p) || p.p < 0 || p.p > 1)) return `${where}: pressure must be 0..1`;
  return null;
}

/** Structural validation of an inbound or stored artifact payload. */
export function validateArtifact(raw: unknown): ArtifactValidation {
  if (!isRecord(raw)) return { ok: false, code: "artifact_invalid", detail: "artifact must be an object" };
  if (raw.schemaVersion !== MATH_SURFACE_ARTIFACT_SCHEMA) {
    return { ok: false, code: "artifact_invalid", detail: `schemaVersion must be ${MATH_SURFACE_ARTIFACT_SCHEMA}` };
  }
  if (typeof raw.complete !== "boolean") return { ok: false, code: "artifact_invalid", detail: "complete must be a boolean" };
  if (!Array.isArray(raw.strokes)) return { ok: false, code: "artifact_invalid", detail: "strokes must be an array" };
  if (raw.strokes.length > MAX_STROKES) return { ok: false, code: "artifact_too_large", detail: `more than ${MAX_STROKES} strokes` };
  const strokes: ArtifactStroke[] = [];
  for (let i = 0; i < raw.strokes.length; i++) {
    const s = raw.strokes[i];
    if (!isRecord(s)) return { ok: false, code: "artifact_invalid", detail: `strokes[${i}] must be an object` };
    if (s.tool !== "pen" && s.tool !== "highlighter" && s.tool !== "eraser") {
      return { ok: false, code: "artifact_invalid", detail: `strokes[${i}].tool must be pen|highlighter|eraser` };
    }
    if (!Array.isArray(s.points)) return { ok: false, code: "artifact_invalid", detail: `strokes[${i}].points must be an array` };
    if (s.points.length > MAX_POINTS_PER_STROKE) return { ok: false, code: "artifact_too_large", detail: `strokes[${i}] has more than ${MAX_POINTS_PER_STROKE} points` };
    const points: ArtifactPoint[] = [];
    for (let j = 0; j < s.points.length; j++) {
      const err = validatePoint(s.points[j], `strokes[${i}].points[${j}]`);
      if (err) return { ok: false, code: "artifact_invalid", detail: err };
      const p = s.points[j] as ArtifactPoint;
      points.push(p.p === undefined ? { x: p.x, y: p.y } : { x: p.x, y: p.y, p: p.p });
    }
    if (s.width !== undefined && (!isNum(s.width) || s.width <= 0 || s.width > 200)) {
      return { ok: false, code: "artifact_invalid", detail: `strokes[${i}].width out of range` };
    }
    if (s.color !== undefined && (typeof s.color !== "string" || s.color.length > 32 || /[<>]/.test(s.color))) {
      return { ok: false, code: "artifact_invalid", detail: `strokes[${i}].color invalid` };
    }
    const stroke: ArtifactStroke = { tool: s.tool, points };
    if (s.width !== undefined) stroke.width = s.width;
    if (s.color !== undefined) stroke.color = s.color as string;
    strokes.push(stroke);
  }
  const artifact: MathSurfaceArtifact = { schemaVersion: MATH_SURFACE_ARTIFACT_SCHEMA, complete: raw.complete, strokes };

  if (raw.ruler !== undefined) {
    const r = raw.ruler;
    if (!isRecord(r) || !isNum(r.x1) || !isNum(r.y1) || !isNum(r.x2) || !isNum(r.y2) || typeof r.visible !== "boolean") {
      return { ok: false, code: "artifact_invalid", detail: "ruler must carry numeric x1,y1,x2,y2 and boolean visible" };
    }
    artifact.ruler = { x1: r.x1, y1: r.y1, x2: r.x2, y2: r.y2, visible: r.visible };
  }
  if (raw.drawing !== undefined) {
    const d = raw.drawing;
    if (!isRecord(d)) return { ok: false, code: "artifact_invalid", detail: "drawing must be an object" };
    const drawing: NonNullable<MathSurfaceArtifact["drawing"]> = {};
    if (d.selectedTick !== undefined) {
      if (d.selectedTick !== null && (!Number.isInteger(d.selectedTick) || (d.selectedTick as number) < 0 || (d.selectedTick as number) > 1000)) {
        return { ok: false, code: "artifact_invalid", detail: "drawing.selectedTick must be null or a small integer" };
      }
      drawing.selectedTick = d.selectedTick as number | null;
    }
    if (d.expression !== undefined) {
      if (typeof d.expression !== "string" || d.expression.length > 200) return { ok: false, code: "artifact_invalid", detail: "drawing.expression too long" };
      drawing.expression = d.expression;
    }
    if (d.marks !== undefined) {
      if (!Array.isArray(d.marks)) return { ok: false, code: "artifact_invalid", detail: "drawing.marks must be an array" };
      if (d.marks.length > MAX_MARKS) return { ok: false, code: "artifact_too_large", detail: `more than ${MAX_MARKS} marks` };
      const marks: ArtifactMark[] = [];
      for (let i = 0; i < d.marks.length; i++) {
        const m = d.marks[i];
        if (!isRecord(m) || (m.kind !== "point" && m.kind !== "arc" && m.kind !== "label") || !isNum(m.x)) {
          return { ok: false, code: "artifact_invalid", detail: `drawing.marks[${i}] invalid` };
        }
        if (m.y !== undefined && !isNum(m.y)) return { ok: false, code: "artifact_invalid", detail: `drawing.marks[${i}].y invalid` };
        if (m.text !== undefined && (typeof m.text !== "string" || m.text.length > 80)) {
          return { ok: false, code: "artifact_invalid", detail: `drawing.marks[${i}].text invalid` };
        }
        const mark: ArtifactMark = { kind: m.kind, x: m.x };
        if (m.y !== undefined) mark.y = m.y as number;
        if (m.text !== undefined) mark.text = m.text as string;
        marks.push(mark);
      }
      drawing.marks = marks;
    }
    artifact.drawing = drawing;
  }
  if (raw.canvas !== undefined) {
    const c = raw.canvas;
    if (!isRecord(c) || !isNum(c.width) || !isNum(c.height) || c.width <= 0 || c.height <= 0 || c.width > 20_000 || c.height > 20_000) {
      return { ok: false, code: "artifact_invalid", detail: "canvas must carry positive width and height" };
    }
    artifact.canvas = { width: c.width, height: c.height };
  }

  const byteSize = Buffer.byteLength(JSON.stringify(artifact), "utf8");
  if (byteSize > MAX_ARTIFACT_BYTES) {
    return { ok: false, code: "artifact_too_large", detail: `artifact is ${byteSize} bytes; limit ${MAX_ARTIFACT_BYTES}` };
  }
  return { ok: true, artifact, byteSize };
}

/** The reload view: a stored payload that fails validation is `unreadable`, never dropped. */
export function readStoredArtifact(payload: unknown): { state: ArtifactState; artifact: MathSurfaceArtifact | null; detail?: string } {
  const v = validateArtifact(payload);
  if (!v.ok) return { state: "unreadable", artifact: null, detail: v.detail };
  return { state: v.artifact.complete ? "complete" : "incomplete", artifact: v.artifact };
}

/** Parse `If-Match: "3"` / `If-Match: W/"3"` / `3` into a version integer, or null when absent / unparseable. */
export function parseIfMatch(header: unknown): number | null | "invalid" {
  const raw = Array.isArray(header) ? header[0] : header;
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== "string") return "invalid";
  const m = /^\s*(?:W\/)?"?(\d{1,9})"?\s*$/.exec(raw);
  if (!m) return "invalid";
  return Number(m[1]);
}
