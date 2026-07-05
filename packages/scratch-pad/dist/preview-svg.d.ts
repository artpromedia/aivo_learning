/**
 * Pure SVG preview/export rendering from vector scratch pad snapshots.
 *
 * The preview is generated server-side from structured stroke data — the
 * vector source of truth — so review surfaces load a small image without
 * shipping full stroke history. All markup is generated here from validated
 * numeric data; text values are XML-escaped. No learner-provided markup ever
 * passes through (stroke colors are #hex-validated upstream, and re-checked
 * here).
 */
import type { ScratchPadObject, ScratchPadStroke } from "./types.js";
export type PreviewBackground = "plain" | "lines" | "grid" | "dots" | "custom_svg";
export interface RenderPreviewOptions {
    width: number;
    height: number;
    background?: PreviewBackground;
    guideSpacing?: number;
    highContrast?: boolean;
}
export declare function renderPreviewSvg(snapshot: {
    strokes: ScratchPadStroke[];
    objects: ScratchPadObject[];
}, opts: RenderPreviewOptions): string;
//# sourceMappingURL=preview-svg.d.ts.map