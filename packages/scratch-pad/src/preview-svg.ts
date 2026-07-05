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

const SAFE_COLOR_RE = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function safeColor(color: string | undefined, fallback: string): string {
  return color && SAFE_COLOR_RE.test(color) ? color : fallback;
}

function round(n: number): number {
  return Math.round(n * 100) / 100;
}

function strokePath(stroke: ScratchPadStroke): string {
  if (stroke.points.length === 0) return "";
  const [first, ...rest] = stroke.points;
  let d = `M ${round(first.x)} ${round(first.y)}`;
  for (const p of rest) d += ` L ${round(p.x)} ${round(p.y)}`;
  return d;
}

export type PreviewBackground = "plain" | "lines" | "grid" | "dots" | "custom_svg";

export interface RenderPreviewOptions {
  width: number;
  height: number;
  background?: PreviewBackground;
  guideSpacing?: number;
  highContrast?: boolean;
}

function backgroundLayer(opts: RenderPreviewOptions): string {
  const spacing = Math.max(8, opts.guideSpacing ?? 48);
  const guide = opts.highContrast ? "#4b5563" : "#d1d5db";
  const parts: string[] = [];
  if (opts.background === "lines") {
    for (let y = spacing; y < opts.height; y += spacing) {
      parts.push(
        `<line x1="0" y1="${y}" x2="${opts.width}" y2="${y}" stroke="${guide}" stroke-width="1"/>`,
      );
    }
  } else if (opts.background === "grid") {
    for (let y = spacing; y < opts.height; y += spacing) {
      parts.push(
        `<line x1="0" y1="${y}" x2="${opts.width}" y2="${y}" stroke="${guide}" stroke-width="1"/>`,
      );
    }
    for (let x = spacing; x < opts.width; x += spacing) {
      parts.push(
        `<line x1="${x}" y1="0" x2="${x}" y2="${opts.height}" stroke="${guide}" stroke-width="1"/>`,
      );
    }
  } else if (opts.background === "dots") {
    for (let y = spacing; y < opts.height; y += spacing) {
      for (let x = spacing; x < opts.width; x += spacing) {
        parts.push(`<circle cx="${x}" cy="${y}" r="1.5" fill="${guide}"/>`);
      }
    }
  }
  return parts.join("");
}

export function renderPreviewSvg(
  snapshot: { strokes: ScratchPadStroke[]; objects: ScratchPadObject[] },
  opts: RenderPreviewOptions,
): string {
  const bg = opts.highContrast ? "#111827" : "#ffffff";
  const defaultInk = opts.highContrast ? "#f9fafb" : "#1f2937";
  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${opts.width}" height="${opts.height}" viewBox="0 0 ${opts.width} ${opts.height}" role="img">`,
    `<rect width="100%" height="100%" fill="${bg}"/>`,
    backgroundLayer(opts),
  ];

  for (const stroke of snapshot.strokes) {
    if (!Array.isArray(stroke.points) || stroke.points.length === 0) continue;
    if (stroke.tool === "eraser") continue;
    const width = Math.max(1, Math.min(64, Number(stroke.width) || 4));
    const color = safeColor(stroke.color, defaultInk);
    const opacity = stroke.tool === "highlighter" ? 0.4 : 1;
    if (stroke.points.length === 1) {
      const p = stroke.points[0];
      parts.push(
        `<circle cx="${round(p.x)}" cy="${round(p.y)}" r="${width / 2}" fill="${color}" fill-opacity="${opacity}"/>`,
      );
    } else {
      parts.push(
        `<path d="${strokePath(stroke)}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="${opacity}"/>`,
      );
    }
  }

  for (const object of snapshot.objects) {
    const x = round(Number(object.x) || 0);
    const y = round(Number(object.y) || 0);
    const color = safeColor(object.color, defaultInk);
    if (object.kind === "shape") {
      const w = round(Number(object.width) || 40);
      const h = round(Number(object.height) || 40);
      parts.push(
        `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="${color}" stroke-width="2"/>`,
      );
    } else {
      const label = escapeXml(String(object.value ?? "").slice(0, 120));
      parts.push(
        `<text x="${x}" y="${y}" font-family="sans-serif" font-size="16" fill="${color}">${label}</text>`,
      );
    }
  }

  parts.push("</svg>");
  return parts.join("");
}
