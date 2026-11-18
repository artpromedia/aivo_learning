/**
 * Vector stroke model — validation, normalization, and stats.
 *
 * Strokes are stored as structured data (points with time/pressure/tilt),
 * never as a flat screenshot. The preview raster is generated separately;
 * these helpers keep the vector source of truth clean and bounded.
 */
import type { ScratchPadPoint, ScratchPadStroke, ScratchPadCanvasSnapshot, ScratchPadPointerType } from "./types.js";
export declare const MAX_POINTS_PER_STROKE = 4000;
export declare const MAX_STROKES_PER_PAGE = 2000;
export declare const MAX_STROKE_WIDTH = 64;
export declare const MIN_STROKE_WIDTH = 1;
export interface StrokeValidationIssue {
    strokeId: string;
    code: string;
    detail: string;
}
export declare function validateStroke(stroke: ScratchPadStroke): StrokeValidationIssue[];
export declare function validateStrokes(strokes: ScratchPadStroke[]): StrokeValidationIssue[];
/**
 * Point thinning for wire/storage efficiency: drops points closer than
 * `minDistance` canvas units to their predecessor (always keeps first/last).
 * Rendering keeps the full-resolution buffer; this runs on autosave payloads.
 */
export declare function simplifyPoints(points: ScratchPadPoint[], minDistance?: number): ScratchPadPoint[];
export interface StrokeStats {
    strokeCount: number;
    pointCount: number;
    durationMs: number;
    erasureCount: number;
    pointerTypes: ScratchPadPointerType[];
    usedPressure: boolean;
    bounds: {
        minX: number;
        minY: number;
        maxX: number;
        maxY: number;
    } | null;
}
export declare function computeStrokeStats(strokes: ScratchPadStroke[]): StrokeStats;
/**
 * Accessibility description of a snapshot for screen readers and audit
 * descriptions. Educational language only — never clinical claims, and no
 * raw learner content.
 */
export declare function describeSnapshot(snapshot: ScratchPadCanvasSnapshot): string;
/**
 * G7: Normalize inbound stroke points so both tuple `[x, y, t?, pressure?]` and
 * structured `{ x, y, t, pointerType, pressure? }` payloads round-trip without
 * coordinate corruption while preserving validation guarantees.
 */
export declare function normalizeStrokePoint(raw: unknown, fallbackPointerType?: ScratchPadPointerType): ScratchPadPoint | null;
export declare function normalizeStroke(raw: unknown): ScratchPadStroke;
export declare function normalizeStrokes(raw: unknown[]): ScratchPadStroke[];
/**
 * G7: Resolve chronological `write -> erase -> rewrite` sequences into the
 * remaining visible ink strokes. Earlier ink strokes intersected by a later
 * `eraser` stroke are removed, and `eraser` strokes themselves are omitted.
 */
export declare function effectiveInkStrokes(strokes: ScratchPadStroke[]): ScratchPadStroke[];
//# sourceMappingURL=stroke-model.d.ts.map