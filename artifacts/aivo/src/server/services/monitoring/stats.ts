/**
 * Pure statistics for model-drift detection (AI-ops). No deps, fully unit-tested. Used by drift.ts to
 * compare a baseline window of predictions against a recent window.
 */
export function mean(xs: number[]): number {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
}

/** Brier score = mean squared error of probabilistic predictions vs binary outcomes (0..1, lower is
 *  better). Our calibration/accuracy signal for the per-learner mastery model. */
export function brier(predicted: number[], actual: number[]): number {
  const n = Math.min(predicted.length, actual.length);
  if (!n) return 0;
  let s = 0;
  for (let i = 0; i < n; i++) s += (predicted[i] - actual[i]) ** 2;
  return Math.round((s / n) * 1000) / 1000;
}

/** Population Stability Index over fixed [0,1] bins — measures distribution shift of predicted
 *  probabilities between two windows. >0.1 = moderate shift, >0.25 = large shift. */
export function psi(baseline: number[], recent: number[], bins = 5): number {
  if (!baseline.length || !recent.length) return 0;
  const eps = 1e-4;
  const hist = (xs: number[]) => {
    const counts = new Array(bins).fill(0);
    for (const x of xs) {
      const idx = Math.min(bins - 1, Math.max(0, Math.floor(x * bins)));
      counts[idx] += 1;
    }
    return counts.map((c) => Math.max(eps, c / xs.length));
  };
  const b = hist(baseline);
  const r = hist(recent);
  let total = 0;
  for (let i = 0; i < bins; i++) total += (r[i] - b[i]) * Math.log(r[i] / b[i]);
  return Math.round(total * 1000) / 1000;
}

export type DriftStatus = "stable" | "warning" | "drift";

/** Classify drift from the calibration-error change and the distribution shift (worst of the two). */
export function classifyDrift(baselineError: number, recentError: number, psiValue: number): DriftStatus {
  const delta = recentError - baselineError;
  if (psiValue >= 0.25 || (recentError >= 0.3 && delta >= 0.1)) return "drift";
  if (psiValue >= 0.1 || delta >= 0.05) return "warning";
  return "stable";
}
