/**
 * Mastery / grade display helpers — the reusable core of the legacy web-teacher grade
 * utilities, ported to the mastery-driven model. Pure functions (UI-agnostic) so they're
 * shared by the gradebook grid, the student detail, and future report surfaces.
 */

/** Color for a 0–100 mastery percentage (4 bands: emerging → advanced). */
export function masteryColor(pct: number): string {
  if (pct >= 80) return "#10B981"; // green — secure
  if (pct >= 65) return "#0EA5E9"; // sky — on grade
  if (pct >= 40) return "#D97706"; // amber — building
  return "#EF4444"; // red — emerging
}

/** Human band label for a 0–100 mastery percentage. */
export function masteryBand(pct: number): "Advanced" | "On grade" | "Building" | "Emerging" {
  if (pct >= 85) return "Advanced";
  if (pct >= 70) return "On grade";
  if (pct >= 40) return "Building";
  return "Emerging";
}

/** Rounded mean of a set of 0–100 values (0 when empty). */
/**
 * Average of the values present, or null when there are none.
 *
 * GL-F09: this returned **0** for an empty list, so a class where nothing had
 * been measured yet displayed a confident "0%" class average in red. An
 * average over no observations is unknown, not zero. Callers render "—".
 */
export function classAverage(values: readonly number[]): number | null {
  if (!values.length) return null;
  return Math.round(values.reduce((a, b) => a + b, 0) / values.length);
}

/** Arrow glyph for a mastery trend. */
export function trendArrow(trend: string): string {
  return trend === "up" ? "↑" : trend === "down" ? "↓" : "→";
}
