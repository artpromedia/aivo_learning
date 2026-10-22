/**
 * Render palette + WCAG contrast verification. Every text/background pair
 * the scene layout uses is listed here and checked by the QC stage, so a
 * palette edit that drops below 4.5:1 for text fails the render instead of
 * shipping an unreadable frame.
 */

export const RENDER_PALETTE = {
  background: "#FFFFFF",
  surface: "#F5F3FF",
  ink: "#1F1147",
  inkMuted: "#3F3A5A",
  accent: "#5B21B6",
  accentInk: "#FFFFFF",
  fill: "#6D28D9",
  empty: "#E9E5F5",
  border: "#4C1D95",
  good: "#065F46",
  warn: "#7C2D12",
  warnSurface: "#FFF7ED",
} as const;

export type PaletteColor = keyof typeof RENDER_PALETTE;

/** Text-on-surface pairs the layout uses (foreground, background). */
export const TEXT_PAIRS: ReadonlyArray<readonly [PaletteColor, PaletteColor]> = [
  ["ink", "background"],
  ["ink", "surface"],
  ["inkMuted", "background"],
  ["inkMuted", "surface"],
  ["accent", "background"],
  ["accentInk", "accent"],
  ["accentInk", "fill"],
  ["good", "background"],
  ["warn", "warnSurface"],
  ["ink", "warnSurface"],
  ["ink", "empty"],
];

function channel(hex: string, offset: number): number {
  const v = parseInt(hex.slice(offset, offset + 2), 16) / 255;
  return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}

/** WCAG 2.x relative luminance of a #RRGGBB color. */
export function relativeLuminance(hex: string): number {
  return 0.2126 * channel(hex, 1) + 0.7152 * channel(hex, 3) + 0.0722 * channel(hex, 5);
}

/** WCAG contrast ratio between two #RRGGBB colors (1–21). */
export function contrastRatio(a: string, b: string): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const [hi, lo] = la > lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

export interface ContrastFinding {
  foreground: PaletteColor;
  background: PaletteColor;
  ratio: number;
  passes: boolean;
}

/** Every text pair at ≥ 4.5:1 (WCAG AA body text). */
export function auditPaletteContrast(minimum = 4.5): ContrastFinding[] {
  return TEXT_PAIRS.map(([fg, bg]) => {
    const ratio = contrastRatio(RENDER_PALETTE[fg], RENDER_PALETTE[bg]);
    return { foreground: fg, background: bg, ratio: Math.round(ratio * 100) / 100, passes: ratio >= minimum };
  });
}
