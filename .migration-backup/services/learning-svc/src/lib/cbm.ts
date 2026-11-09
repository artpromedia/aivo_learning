/**
 * Pure CBM analytics — ported verbatim from the web BFF pedagogy module so the
 * canonical progress route produces identical monitoring math. No side effects.
 */
export function leastSquaresSlope(scores: number[]): number {
  const n = scores.length;
  if (n < 2) return 0;
  const xs = scores.map((_, i) => i + 1);
  const meanX = xs.reduce((a, b) => a + b, 0) / n;
  const meanY = scores.reduce((a, b) => a + b, 0) / n;
  let num = 0, den = 0;
  for (let i = 0; i < n; i++) { num += (xs[i] - meanX) * (scores[i] - meanY); den += (xs[i] - meanX) ** 2; }
  return den === 0 ? 0 : Math.round((num / den) * 100) / 100;
}
export function aimLineValue(baseline: number, goal: number, weeks: number, atWeek: number): number {
  if (weeks <= 0) return goal;
  return Math.round((baseline + ((goal - baseline) / weeks) * atWeek) * 100) / 100;
}
export function fourPointRule(scores: number[], baseline: number, goal: number, totalWeeks: number): "raise_goal" | "revise_instruction" | "continue" {
  if (scores.length < 4) return "continue";
  const last4 = scores.slice(-4);
  const startWeek = scores.length - 4 + 1;
  const aboves = last4.map((s, i) => s - aimLineValue(baseline, goal, totalWeeks, startWeek + i));
  if (aboves.every((d) => d > 0)) return "raise_goal";
  if (aboves.every((d) => d < 0)) return "revise_instruction";
  return "continue";
}
export function projectGoal(scores: number[], goal: number, totalWeeks: number): { onPace: boolean; projected: number } {
  const slope = leastSquaresSlope(scores);
  const last = scores[scores.length - 1] ?? 0;
  const weeksLeft = Math.max(0, totalWeeks - scores.length);
  const projected = Math.round((last + slope * weeksLeft) * 10) / 10;
  return { onPace: projected >= goal, projected };
}
