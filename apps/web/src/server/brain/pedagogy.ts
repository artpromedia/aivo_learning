/**
 * Pure pedagogy + scoring algorithms ported from the legacy AIVO-LMS packages
 * (packages/pedagogy, packages/scoring, packages/adaptive-baseline). All pure: inputs in,
 * decision out, no side effects — so a session can be deterministically replayed for tests.
 */

export type MasteryLevel = "not_started" | "emerging" | "approaching" | "on_grade_level" | "stretching";

/** 5-level mastery bucketing (scoring/src/mastery.ts). */
export function masteryLevel(score: number): MasteryLevel {
  if (score < 0.15) return "not_started";
  if (score < 0.4) return "emerging";
  if (score < 0.65) return "approaching";
  if (score < 0.9) return "on_grade_level";
  return "stretching";
}

export interface OutcomeInput {
  checksCorrect: number;
  checksTotal: number;
  hints: number;
  scaffolds: number;
  abandoned?: boolean;
}

/** EWMA mastery update — moves 25% toward the support-penalized accuracy target. */
export function moveMastery(before: number, o: OutcomeInput): number {
  const accuracy = o.checksTotal > 0 ? o.checksCorrect / o.checksTotal : 0.5;
  const supportPenalty = Math.min(0.15, 0.04 * o.hints + 0.05 * o.scaffolds);
  const adjusted = Math.max(0, accuracy - supportPenalty);
  const target = o.abandoned ? Math.min(before, 0.5) : adjusted;
  return Math.round((before + (target - before) * 0.25) * 1000) / 1000;
}

// ---- Scaffolding strategy (pedagogy/strategies/scaffolding.ts) ----
export type ScaffoldLevel = "none" | "hint" | "model" | "simplify";
export function scaffold(recentWrong: number): { level: ScaffoldLevel; rationale: string } {
  if (recentWrong <= 0) return { level: "none", rationale: "On track — no scaffold." };
  if (recentWrong === 1) return { level: "hint", rationale: "One miss — offer a hint." };
  if (recentWrong === 2) return { level: "model", rationale: "Two misses — model the step." };
  return { level: "simplify", rationale: "3+ misses — simplify the task." };
}

// ---- Error classification (pedagogy/strategies/errorCorrection.ts) ----
export type ErrorKind = "guess" | "near_miss" | "category_error" | "process_error";
function bigrams(s: string): Set<string> {
  const t = s.toLowerCase().trim();
  const out = new Set<string>();
  for (let i = 0; i < t.length - 1; i++) out.add(t.slice(i, i + 2));
  return out;
}
function jaccard(a: string, b: string): number {
  const A = bigrams(a), B = bigrams(b);
  if (A.size === 0 && B.size === 0) return 1;
  let inter = 0;
  for (const x of A) if (B.has(x)) inter++;
  return inter / (A.size + B.size - inter || 1);
}
export function classifyError(answer: string, correct: string, latencyMs: number): ErrorKind {
  if (latencyMs < 1500) return "guess";
  if (jaccard(answer, correct) >= 0.5) return "near_miss";
  if (answer.length > 0 && /\d/.test(correct) && !/\d/.test(answer)) return "category_error";
  return "process_error";
}

// ---- Spaced repetition (SM-2 variant, pedagogy/strategies/spacedRepetition.ts) ----
export interface SrsState { ease: number; intervalDays: number; reps: number; }
export function reviewSrs(state: SrsState, quality: number): SrsState {
  const q = Math.max(0, Math.min(5, quality));
  const ease = Math.max(1.3, state.ease + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02)));
  const reps = q < 3 ? 0 : state.reps + 1;
  const intervalDays = reps === 0 ? 1 : reps === 1 ? 6 : Math.round(state.intervalDays * ease);
  return { ease, intervalDays, reps };
}

// ---- Adaptive baseline (2-PL IRT, adaptive-baseline/src/index.ts) ----
/** P(correct | theta, item). */
export function irtProbability(theta: number, difficulty: number, discrimination = 1): number {
  return 1 / (1 + Math.exp(-discrimination * (theta - difficulty)));
}
/** Elo-style theta update (K = 0.4). */
export function updateTheta(theta: number, item: { difficulty: number; discrimination?: number }, correct: boolean): number {
  const a = item.discrimination ?? 1;
  const p = irtProbability(theta, item.difficulty, a);
  return Math.round((theta + 0.4 * a * ((correct ? 1 : 0) - p)) * 100) / 100;
}

// ---- CBM analytics (the genuinely missing piece — Prompt 2) ----
/** Least-squares slope of probe scores over week index (points/week). */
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
/** Aim-line target at a given week (linear from baseline to goal across `weeks`). */
export function aimLineValue(baseline: number, goal: number, weeks: number, atWeek: number): number {
  if (weeks <= 0) return goal;
  return Math.round((baseline + ((goal - baseline) / weeks) * atWeek) * 100) / 100;
}
/**
 * 4-point decision rule: compare the last 4 probes to the aim line at their weeks.
 * all above → raise goal; all below → revise instruction; else continue.
 */
export function fourPointRule(scores: number[], baseline: number, goal: number, totalWeeks: number): "raise_goal" | "revise_instruction" | "continue" {
  if (scores.length < 4) return "continue";
  const last4 = scores.slice(-4);
  const startWeek = scores.length - 4 + 1;
  const aboves = last4.map((s, i) => s - aimLineValue(baseline, goal, totalWeeks, startWeek + i));
  if (aboves.every((d) => d > 0)) return "raise_goal";
  if (aboves.every((d) => d < 0)) return "revise_instruction";
  return "continue";
}
/** Project whether the current trend meets the goal by the end of the monitoring window. */
export function projectGoal(scores: number[], goal: number, totalWeeks: number): { onPace: boolean; projected: number } {
  const slope = leastSquaresSlope(scores);
  const last = scores[scores.length - 1] ?? 0;
  const weeksLeft = Math.max(0, totalWeeks - scores.length);
  const projected = Math.round((last + slope * weeksLeft) * 10) / 10;
  return { onPace: projected >= goal, projected };
}
