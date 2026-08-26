/**
 * Activation v2 accessibility helpers — the enforcement half of the A2
 * "Accessibility contract" board. Everything here is used by the screens;
 * nothing is advisory-only.
 */
import * as React from "react";
import {
  AccessibilityInfo,
  findNodeHandle,
  Platform,
  useWindowDimensions,
} from "react-native";

/** Minimum interactive target (44pt iOS / 48dp Android) — used as minHeight/minWidth. */
export const MIN_TARGET = Platform.select({ ios: 44, default: 48 }) as number;

/** Learner-surface targets scale by functioning level (Standard→Pre-Symbolic). */
export function learnerTargetFor(level: 1 | 2 | 3 | 4 | 5): number {
  return [62, 68, 76, 86, 96][level - 1];
}

/** Announce via the platform live region (validation errors, state changes). */
export function announce(message: string): void {
  AccessibilityInfo.announceForAccessibility(message);
}

/** Move screen-reader focus to a ref'd element (first invalid field, step headings). */
export function focusOn(ref: React.RefObject<unknown>): void {
  const node = ref.current ? findNodeHandle(ref.current as never) : null;
  if (node != null) AccessibilityInfo.setAccessibilityFocus(node);
}

/**
 * Combined reduced-motion: OS setting OR the family's C3 "calm motion" pref.
 * Screens must not run decorative animation when this returns true.
 */
export function useReducedMotion(prefCalmMotion: boolean): boolean {
  const [os, setOs] = React.useState(false);
  React.useEffect(() => {
    let live = true;
    AccessibilityInfo.isReduceMotionEnabled().then((v) => live && setOs(Boolean(v)));
    const sub = AccessibilityInfo.addEventListener("reduceMotionChanged", (v) => setOs(Boolean(v)));
    return () => {
      live = false;
      sub.remove();
    };
  }, []);
  return os || prefCalmMotion;
}

/** Window-size classes (A2 "Responsive" board): compact <600, medium 600–839, expanded ≥840. */
export function useWindowClass(): "compact" | "medium" | "expanded" {
  const { width } = useWindowDimensions();
  if (width >= 840) return "expanded";
  if (width >= 600) return "medium";
  return "compact";
}

/** Content column width for activation steps: full on phones, 560dp centered on tablets. */
export function useFlowColumnWidth(): number | "100%" {
  const wc = useWindowClass();
  return wc === "compact" ? "100%" : 560;
}
