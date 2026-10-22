/**
 * Deterministic scene layout → SVG (1280×720). Text, numbers and diagrams
 * are drawn from the scene's typed visual spec — never from generated
 * pixels — so the frame carries exactly the validated facts the storyboard
 * carries, and the QC stage can prove it (`renderedStrings`).
 *
 * The bottom 18% of every frame is left empty for the player's caption
 * overlay (captions are a separate, toggleable track, never burned in).
 * Frames are static: there is no motion to reduce, so the rendition is
 * reduced-motion safe by construction.
 *
 * Text measurement is a conservative per-glyph-class advance model for
 * DejaVu Sans (wider than real glyphs), so wrapping errs early; a block that
 * still does not fit at 70% of its base size is reported as an overflow and
 * fails QC — text is never silently clipped.
 */
import type { ExplainerScene } from "@aivo/lesson-media";
import { RENDER_PALETTE as P } from "./palette.js";
import { DEJAVU_SANS_ADVANCE, DEJAVU_SANS_BOLD_ADVANCE, UNKNOWN_GLYPH_ADVANCE } from "./metrics.js";

export const FRAME_WIDTH = 1280;
export const FRAME_HEIGHT = 720;
/** Caption-safe area starts here (bottom 18%). */
export const CAPTION_SAFE_TOP = Math.round(FRAME_HEIGHT * 0.82);
export const FONT_FAMILY = "DejaVu Sans";

export interface LayoutFinding {
  sceneId: string;
  kind: "overflow" | "invalid_visual";
  detail: string;
}

export interface SceneLayout {
  sceneId: string;
  svg: string;
  /** Every string drawn into the frame (fidelity audit). */
  renderedStrings: string[];
  findings: LayoutFinding[];
}

/** Real advance width of `text` at `fontSize` (+3% safety margin). */
export function measureText(text: string, fontSize: number, weight: "normal" | "bold" = "normal"): number {
  const table = weight === "bold" ? DEJAVU_SANS_BOLD_ADVANCE : DEJAVU_SANS_ADVANCE;
  let w = 0;
  for (const ch of text) w += table[ch] ?? UNKNOWN_GLYPH_ADVANCE;
  return w * fontSize * 1.03;
}

function wrap(text: string, maxWidth: number, fontSize: number, weight: "normal" | "bold" = "normal"): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (measureText(candidate, fontSize, weight) <= maxWidth || !line) {
      line = candidate;
    } else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function esc(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

interface TextBlockArgs {
  text: string;
  x: number;
  y: number;
  maxWidth: number;
  maxLines: number;
  fontSize: number;
  color: string;
  weight?: "normal" | "bold";
  anchor?: "start" | "middle" | "end";
}

class Frame {
  readonly parts: string[] = [];
  readonly strings: string[] = [];
  readonly findings: LayoutFinding[] = [];
  constructor(readonly sceneId: string) {}

  rect(x: number, y: number, w: number, h: number, fill: string, opts: { rx?: number; stroke?: string } = {}): void {
    this.parts.push(
      `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${opts.rx ?? 0}" fill="${fill}"${opts.stroke ? ` stroke="${opts.stroke}" stroke-width="3"` : ""}/>`,
    );
  }

  /** Draw wrapped text; returns the y below the block. */
  text(a: TextBlockArgs): number {
    const weight = a.weight ?? "normal";
    let size = a.fontSize;
    let lines = wrap(a.text, a.maxWidth, size, weight);
    let tries = 0;
    while ((lines.length > a.maxLines || lines.some((l) => measureText(l, size, weight) > a.maxWidth)) && tries < 3) {
      size = Math.round(size * 0.9);
      lines = wrap(a.text, a.maxWidth, size, weight);
      tries++;
    }
    if (lines.length > a.maxLines || lines.some((l) => measureText(l, size, weight) > a.maxWidth)) {
      this.findings.push({ sceneId: this.sceneId, kind: "overflow", detail: `"${a.text.slice(0, 60)}" needs ${lines.length} lines (max ${a.maxLines}) at ${size}px` });
    }
    const lineHeight = Math.round(size * 1.3);
    lines.forEach((line, i) => {
      this.parts.push(
        `<text x="${a.x}" y="${a.y + i * lineHeight}" font-family="${FONT_FAMILY}" font-size="${size}" font-weight="${a.weight ?? "normal"}" fill="${a.color}" text-anchor="${a.anchor ?? "start"}">${esc(line)}</text>`,
      );
    });
    this.strings.push(a.text);
    return a.y + lines.length * lineHeight;
  }

  svg(): string {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${FRAME_WIDTH}" height="${FRAME_HEIGHT}" viewBox="0 0 ${FRAME_WIDTH} ${FRAME_HEIGHT}">${this.parts.join("")}</svg>`;
  }
}

const CONTENT_LEFT = 120;
const CONTENT_RIGHT = FRAME_WIDTH - 120;
const CONTENT_WIDTH = CONTENT_RIGHT - CONTENT_LEFT;
const VISUAL_TOP = 200;
const VISUAL_BOTTOM = CAPTION_SAFE_TOP - 24;

export function layoutScene(scene: ExplainerScene, ctx: { tutorName: string; chapter?: string | null }): SceneLayout {
  const f = new Frame(scene.id);
  f.rect(0, 0, FRAME_WIDTH, FRAME_HEIGHT, P.background);
  // Header: chapter / scene label + tutor name.
  f.rect(0, 0, FRAME_WIDTH, 96, P.surface);
  f.text({ text: ctx.chapter && ctx.chapter !== scene.label ? `${ctx.chapter} · ${scene.label}` : scene.label, x: 60, y: 62, maxWidth: 900, maxLines: 1, fontSize: 34, color: P.accent, weight: "bold" });
  f.text({ text: ctx.tutorName, x: FRAME_WIDTH - 60, y: 60, maxWidth: 260, maxLines: 1, fontSize: 26, color: P.inkMuted, anchor: "end" });

  // Key words (never essential alone; the narration and captions carry
  // them): up to two rows of chips; a chip that still cannot fit is reported.
  let top = VISUAL_TOP;
  if (scene.onScreenText.length > 0) {
    let x = CONTENT_LEFT;
    let row = 0;
    for (const word of scene.onScreenText.slice(0, 4)) {
      const w = Math.min(CONTENT_WIDTH, measureText(word, 24, "bold") + 40);
      if (x + w > CONTENT_RIGHT) {
        row += 1;
        x = CONTENT_LEFT;
      }
      if (row > 1) {
        f.findings.push({ sceneId: scene.id, kind: "overflow", detail: `key word chip "${word.slice(0, 40)}" does not fit two rows` });
        break;
      }
      const y = 112 + row * 58;
      f.rect(x, y, w, 46, P.accent, { rx: 23 });
      f.text({ text: word, x: x + 20, y: y + 32, maxWidth: w - 40, maxLines: 1, fontSize: 24, color: P.accentInk, weight: "bold" });
      x += w + 16;
    }
    top = row > 0 ? VISUAL_TOP + 50 : VISUAL_TOP;
  }

  const v = scene.visual;
  if (!v) {
    f.text({ text: scene.cues[0]?.text ?? scene.label, x: CONTENT_LEFT, y: 300, maxWidth: CONTENT_WIDTH, maxLines: 4, fontSize: 44, color: P.ink, weight: "bold" });
  } else {
    switch (v.type) {
      case "goalCard": {
        f.rect(CONTENT_LEFT, top, CONTENT_WIDTH, VISUAL_BOTTOM - top, P.surface, { rx: 28, stroke: P.border });
        f.rect(CONTENT_LEFT + 40, top + 50, 64, 64, P.good, { rx: 32 });
        f.text({ text: "Goal", x: CONTENT_LEFT + 130, y: top + 96, maxWidth: 400, maxLines: 1, fontSize: 34, color: P.good, weight: "bold" });
        f.text({ text: v.text, x: CONTENT_LEFT + 40, y: top + 180, maxWidth: CONTENT_WIDTH - 80, maxLines: 4, fontSize: 40, color: P.ink });
        break;
      }
      case "chips":
      case "keyIdeas": {
        const items = v.items.slice(0, v.type === "chips" ? 4 : 3);
        const rowH = Math.floor((VISUAL_BOTTOM - top) / Math.max(items.length, 1)) - 12;
        items.forEach((item, i) => {
          const y = top + i * (rowH + 12);
          f.rect(CONTENT_LEFT, y, CONTENT_WIDTH, rowH, P.surface, { rx: 18 });
          f.text({ text: `${i + 1}.`, x: CONTENT_LEFT + 24, y: y + Math.min(rowH - 18, 54), maxWidth: 60, maxLines: 1, fontSize: 32, color: P.accent, weight: "bold" });
          f.text({ text: item, x: CONTENT_LEFT + 90, y: y + Math.min(rowH - 18, 54), maxWidth: CONTENT_WIDTH - 120, maxLines: Math.max(1, Math.floor(rowH / 42)), fontSize: 32, color: P.ink });
        });
        break;
      }
      case "bars": {
        const bars = v.bars.slice(0, 4);
        const rowH = Math.min(96, Math.floor((VISUAL_BOTTOM - top) / bars.length) - 16);
        bars.forEach((bar, i) => {
          if (bar.fill > bar.den || bar.den < 1) {
            f.findings.push({ sceneId: scene.id, kind: "invalid_visual", detail: `bar ${bar.label} shades ${bar.fill} of ${bar.den} pieces` });
          }
          const y = top + i * (rowH + 16);
          f.text({ text: bar.label, x: CONTENT_LEFT, y: y + Math.round(rowH * 0.65), maxWidth: 200, maxLines: 1, fontSize: 34, color: P.ink, weight: "bold" });
          const cellsLeft = CONTENT_LEFT + 220;
          const cellW = (CONTENT_RIGHT - cellsLeft) / bar.den;
          for (let c = 0; c < bar.den; c++) {
            f.rect(Math.round(cellsLeft + c * cellW), y, Math.round(cellW) - 4, rowH, c < bar.fill ? P.fill : P.empty, { rx: 6, stroke: P.border });
          }
        });
        break;
      }
      case "sentence": {
        const hot = new Set(v.hot ?? []);
        let x = CONTENT_LEFT;
        let y = top + 80;
        const size = 46;
        for (const [i, word] of v.words.entries()) {
          const w = measureText(word, size, hot.has(i) ? "bold" : "normal");
          if (x + w > CONTENT_RIGHT) {
            x = CONTENT_LEFT;
            y += Math.round(size * 1.5);
          }
          if (y > VISUAL_BOTTOM) {
            f.findings.push({ sceneId: scene.id, kind: "overflow", detail: "sentence runs past the visual area" });
            break;
          }
          if (hot.has(i)) f.rect(x - 6, y - size, w + 12, size + 16, P.surface, { rx: 8 });
          f.parts.push(
            `<text x="${x}" y="${y}" font-family="${FONT_FAMILY}" font-size="${size}" font-weight="${hot.has(i) ? "bold" : "normal"}" fill="${hot.has(i) ? P.accent : P.ink}">${esc(word)}</text>`,
          );
          x += w + measureText(" ", size) + 4;
        }
        f.strings.push(v.words.join(" "));
        break;
      }
      case "scene": {
        f.rect(CONTENT_LEFT, top, CONTENT_WIDTH, VISUAL_BOTTOM - top, P.surface, { rx: 28 });
        f.text({ text: v.caption, x: CONTENT_LEFT + 40, y: top + 110, maxWidth: CONTENT_WIDTH - 80, maxLines: 5, fontSize: 40, color: P.ink });
        break;
      }
      case "compare": {
        const half = (CONTENT_WIDTH - 40) / 2;
        f.rect(CONTENT_LEFT, top, half, 220, P.surface, { rx: 22, stroke: P.border });
        f.rect(CONTENT_LEFT + half + 40, top, half, 220, P.surface, { rx: 22, stroke: P.good });
        f.text({ text: v.left, x: CONTENT_LEFT + 30, y: top + 90, maxWidth: half - 60, maxLines: 3, fontSize: 36, color: P.ink });
        f.text({ text: v.right, x: CONTENT_LEFT + half + 70, y: top + 90, maxWidth: half - 60, maxLines: 3, fontSize: 36, color: P.ink });
        f.text({ text: v.verdict, x: CONTENT_LEFT, y: top + 300, maxWidth: CONTENT_WIDTH, maxLines: 2, fontSize: 34, color: P.good, weight: "bold" });
        break;
      }
      case "codeTrace": {
        const blocks = v.blocks.slice(0, 8);
        const cols = blocks.length > 4 ? 2 : 1;
        const colW = (CONTENT_WIDTH - (cols - 1) * 30) / cols;
        blocks.forEach((block, i) => {
          const col = Math.floor(i / 4);
          const row = i % 4;
          const x = CONTENT_LEFT + col * (colW + 30);
          const y = top + row * 78;
          f.rect(x, y, colW, 64, P.surface, { rx: 12, stroke: P.border });
          f.text({ text: `${i + 1}. ${block}`, x: x + 20, y: y + 44, maxWidth: colW - 40, maxLines: 1, fontSize: 28, color: P.ink });
        });
        if (v.runLine) f.text({ text: v.runLine, x: CONTENT_LEFT, y: top + 4 * 78 + 40, maxWidth: CONTENT_WIDTH, maxLines: 1, fontSize: 30, color: P.good, weight: "bold" });
        break;
      }
      case "tutor": {
        f.rect(FRAME_WIDTH / 2 - 110, top + 10, 220, 220, P.accent, { rx: 110 });
        f.text({ text: ctx.tutorName.slice(0, 1).toUpperCase(), x: FRAME_WIDTH / 2 - 30, y: top + 160, maxWidth: 120, maxLines: 1, fontSize: 110, color: P.accentInk, weight: "bold" });
        f.text({ text: `${ctx.tutorName} · your tutor (a recorded, computer-voiced explanation)`, x: CONTENT_LEFT, y: top + 300, maxWidth: CONTENT_WIDTH, maxLines: 2, fontSize: 30, color: P.inkMuted });
        break;
      }
      default:
        break;
    }
  }
  return { sceneId: scene.id, svg: f.svg(), renderedStrings: f.strings, findings: f.findings };
}
