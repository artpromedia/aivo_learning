import * as React from "react";
import { I18nManager } from "react-native";
import { useLocale } from "@mobile/i18n";

/**
 * RT-35: direction-aware text arrows for controls.
 *
 * Unicode arrows are not bidi-mirrored, so a literal "←" beside a back label
 * still points left in Arabic, where back is to the right. Controls name the
 * MEANING ("back" or "forward") and this helper picks the glyph for the
 * rendered layout, the same signal `Icon` uses to mirror its chevrons.
 *
 * Lesson-content notation (code, equations, target-language text) is not a
 * control and keeps its own glyphs; see the RT-35 lint rule in
 * eslint.config.mjs for where that exemption applies.
 */
export type ArrowDirection = "forward" | "back";
export type ArrowVariant = "arrow" | "chevron";

const GLYPHS: Record<ArrowVariant, Record<ArrowDirection, string>> = {
  arrow: { forward: "→", back: "←" },
  chevron: { forward: "›", back: "‹" },
};

export function arrowGlyph(direction: ArrowDirection, rtl: boolean, variant: ArrowVariant = "arrow"): string {
  const visual: ArrowDirection = rtl ? (direction === "forward" ? "back" : "forward") : direction;
  return GLYPHS[variant][visual];
}

/** Hook form for labels built as strings (button `label` props, joined sequences). */
export function useArrow(): (direction: ArrowDirection, variant?: ArrowVariant) => string {
  const { layoutDirection } = useLocale();
  const rtl = layoutDirection ? layoutDirection === "rtl" : I18nManager.isRTL;
  return React.useCallback((direction, variant = "arrow") => arrowGlyph(direction, rtl, variant), [rtl]);
}

/** Inline form; render it inside a `Text`. */
export function DirArrow({ dir, variant = "arrow" }: { dir: ArrowDirection; variant?: ArrowVariant }) {
  const arrow = useArrow();
  return <>{arrow(dir, variant)}</>;
}
