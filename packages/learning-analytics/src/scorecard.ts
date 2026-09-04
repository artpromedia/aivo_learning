/**
 * AIVO Evidence Program — PMF decision scorecard (EVIDENCE-RUBRICS §2/§3).
 *
 * This is the M6 launch-scorecard contract: one evaluation per metric, grouped
 * into the six PMF gates, with the honest four-state verdict. The rules that
 * make it non-gameable:
 *
 *  - A metric with any suppressed-but-recruitable cell is `insufficient-data`,
 *    never green. Missing evidence is never passing evidence (RUBRICS §3).
 *  - A per-cell threshold is judged on ITS WEAKEST CELL, never an average.
 *  - Overall gate status = worst metric in the gate.
 *  - Overall verdict = worst gate; a G3 red or any open sev-0 forces red,
 *    regardless of averages.
 *  - There is no code path that turns "not enough data" into a pass.
 */
import { SUPPRESSED_TOKEN } from "./cohorts.js";
import type { MetricAggregate, CellResult } from "./aggregate.js";
import { METRICS, metricById, type MetricDefinition, type MetricGate } from "./metrics.js";

export type MetricStatus = "green" | "amber" | "red" | "insufficient-data";

export interface MetricEvaluation {
  metricId: string;
  title: string;
  gate: MetricGate;
  status: MetricStatus;
  /** Overall value, or null when undetermined. */
  value: number | null;
  threshold: string;
  /** The named weakest cohort cell (RUBRICS §3 "weakest cohort cell"). */
  weakestCell: string | null;
  weeksObserved: number;
  /** True when a recruitable cohort exists but is below k — forces insufficient-data. */
  hasRecruitableSuppressedCell: boolean;
}

/**
 * Does a value clear a bar in the metric's direction? `bar` is the overall bar
 * (threshold.value) or the per-cell bar (threshold.min, when a metric sets a
 * different floor for individual cohort cells — e.g. M2 ≥70% overall but ≥50%
 * per cell; M3 ≤25% overall but ≤40% per cell).
 */
function passesBar(def: MetricDefinition, value: number, bar: number): boolean {
  switch (def.threshold.direction) {
    case "gte":
      return value >= bar;
    case "lte":
    case "band":
      return value <= bar;
    case "zero_tolerance":
      return value >= 1; // honored = 100%
  }
}

/** The bar applied to an individual cohort cell (the per-cell floor if set). */
function cellBar(def: MetricDefinition): number {
  return def.threshold.min ?? def.threshold.value;
}

export interface EvaluateOptions {
  /** Weeks of data behind this metric (for the minimum-evidence gate). */
  weeksObserved: number;
  /**
   * True when at least one cohort cell is suppressed AND that cohort is
   * recruitable (learners exist but < k). Such a metric is insufficient-data.
   */
  hasRecruitableSuppressedCell: boolean;
}

/**
 * Evaluate one metric from its aggregate. `insufficient-data` wins over a
 * green/red verdict whenever the evidence floor is not met — never the reverse.
 */
export function evaluateMetric(
  aggregate: MetricAggregate,
  opts: EvaluateOptions,
): MetricEvaluation {
  const def = metricById(aggregate.metricId);
  const base = {
    metricId: def.id,
    title: def.title,
    gate: def.gate,
    threshold: def.threshold.note,
    weeksObserved: opts.weeksObserved,
    hasRecruitableSuppressedCell: opts.hasRecruitableSuppressedCell,
  };

  // Evidence floor: too few weeks, or a recruitable-but-suppressed cell, or no
  // determinable overall value → insufficient-data. This branch is checked
  // FIRST and there is no way past it into green.
  const overallValue = typeof aggregate.overall.value === "number" ? aggregate.overall.value : null;
  if (
    opts.weeksObserved < def.minEvidenceWeeks ||
    opts.hasRecruitableSuppressedCell ||
    aggregate.overall.value === SUPPRESSED_TOKEN ||
    overallValue === null
  ) {
    return { ...base, status: "insufficient-data", value: overallValue, weakestCell: null };
  }

  // Per-cell metrics are judged on the weakest reportable cell against the
  // per-cell bar, AND the overall figure against the overall bar.
  if (def.threshold.perCell) {
    const bar = cellBar(def);
    const reportable = aggregate.cells.filter((c) => typeof c.value === "number") as (CellResult & { value: number })[];
    let weakest: { key: string; value: number } | null = null;
    for (const c of reportable) {
      if (!passesBar(def, c.value, bar)) {
        if (weakest === null || worse(def, c.value, weakest.value)) weakest = { key: c.cellKey, value: c.value };
      }
    }
    if (weakest) {
      return { ...base, status: "red", value: overallValue, weakestCell: weakest.key };
    }
    // overall must also clear the overall bar
    return {
      ...base,
      status: passesBar(def, overallValue, def.threshold.value) ? "green" : "amber",
      value: overallValue,
      weakestCell: null,
    };
  }

  // Aggregate-only metric.
  return {
    ...base,
    status: passesBar(def, overallValue, def.threshold.value) ? "green" : def.releaseBlocking ? "red" : "amber",
    value: overallValue,
    weakestCell: null,
  };
}

/** Which of two failing values is further from the bar (the true weakest cell). */
function worse(def: MetricDefinition, a: number, b: number): boolean {
  return def.threshold.direction === "lte" ? a > b : a < b;
}

/* -------------------------------------------------------------------------- */
/*                                   gates                                     */
/* -------------------------------------------------------------------------- */

export interface GateResult {
  gate: MetricGate;
  status: MetricStatus;
  metrics: MetricEvaluation[];
}

export interface Scorecard {
  gates: GateResult[];
  /** worst-gate roll-up, with G3/sev-0 override applied. */
  overall: MetricStatus;
  verdict: "PMF-evidenced" | "Promising" | "Not evidenced" | "insufficient-data";
  openSev0: number;
  openSev1: number;
}

const STATUS_RANK: Record<MetricStatus, number> = {
  green: 0,
  "insufficient-data": 1,
  amber: 2,
  red: 3,
};

function worstStatus(statuses: MetricStatus[]): MetricStatus {
  if (statuses.length === 0) return "insufficient-data";
  return statuses.reduce((acc, s) => (STATUS_RANK[s] > STATUS_RANK[acc] ? s : acc), "green" as MetricStatus);
}

/**
 * Build the whole scorecard from per-metric evaluations plus the open-defect
 * counts. G3 (non-coercive) red or ANY open sev-0 forces overall red — the
 * charter's automatic-fail paths, applied after the worst-gate roll-up.
 */
export function buildScorecard(
  evaluations: MetricEvaluation[],
  defects: { openSev0: number; openSev1: number },
): Scorecard {
  const gateKeys: MetricGate[] = ["G1", "G2", "G3", "G4", "G5", "G6"];
  const gates: GateResult[] = gateKeys.map((gate) => {
    const metrics = evaluations.filter((e) => e.gate === gate);
    return { gate, status: worstStatus(metrics.map((m) => m.status)), metrics };
  });

  let overall = worstStatus(gates.map((g) => g.status));
  const g3 = gates.find((g) => g.gate === "G3");
  if (defects.openSev0 > 0) overall = "red";
  if (g3 && g3.status === "red") overall = "red";

  const verdict = deriveVerdict(gates, overall, defects);
  return { gates, overall, verdict, openSev0: defects.openSev0, openSev1: defects.openSev1 };
}

/**
 * The PMF verdict (RUBRICS §2): all six gates green → PMF-evidenced; G1-G3
 * green with G4-G6 partial → Promising; any G1-G3 fail → Not evidenced. There
 * is no verdict reachable from a demonstration.
 */
function deriveVerdict(
  gates: GateResult[],
  overall: MetricStatus,
  defects: { openSev0: number; openSev1: number },
): Scorecard["verdict"] {
  const foundation = ["G1", "G2", "G3"];
  const foundationGates = gates.filter((g) => foundation.includes(g.gate));
  const foundationFailed = foundationGates.some((g) => g.status === "red") || defects.openSev0 > 0;
  if (foundationFailed) return "Not evidenced";

  const allGreen = gates.every((g) => g.status === "green") && defects.openSev0 === 0 && defects.openSev1 === 0;
  if (allGreen) return "PMF-evidenced";

  const foundationGreen = foundationGates.every((g) => g.status === "green");
  if (foundationGreen) return "Promising";

  return "insufficient-data";
}

/** The full metric roster, for a dashboard that must render a row per metric even with no data. */
export function scorecardSkeleton(): MetricDefinition[] {
  return [...METRICS];
}
