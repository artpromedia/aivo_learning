import { TARGET } from "@mobile/theme";
import type { A11ySettings } from "@mobile/tierTheme";

/**
 * Resolve the minimum interactive hit target for a learner control:
 * at least the platform accessibility floor (`TARGET.min` = 44pt) and
 * honoring the learner's configured `a11y.hitTarget` (48..96pt).
 */
export function minTarget(a11y?: Pick<A11ySettings, "hitTarget"> | null): number {
  const configured = typeof a11y?.hitTarget === "number" && Number.isFinite(a11y.hitTarget)
    ? a11y.hitTarget
    : 0;
  return Math.max(TARGET.min, configured);
}
