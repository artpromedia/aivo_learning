/**
 * LearnerGoalProgressState producer (Workstream A6, GL-A6-2).
 *
 * Speech/SEL/EF/life/PE goals are measured by recorded observations, not
 * item scoring. This module computes the contract state from the structured
 * `goal_progress_measurements` rows (migration 0206):
 *
 *  - one state per (goal, evidence channel) — supported and independent
 *    evidence never blend, exactly like academic evidence;
 *  - status is DERIVED from the measurement series against the row-explicit
 *    improvement direction (never inferred from a measure kind);
 *  - legacy free-text progress (therapy_goals.current_progress) is NOT
 *    parsed — prose stays honestly absent from machine state rather than
 *    being guessed into numbers.
 */
import {
  GOAL_DOMAINS,
  GOAL_MEASURE_KINDS,
  type GoalDomain,
  type GoalMeasureKind,
  type LearnerGoalProgressState,
} from "@aivo/aivo-intelligence-contracts";

export const GOAL_EVIDENCE_CHANNELS = ["independent", "supported"] as const;
export type GoalEvidenceChannel = (typeof GOAL_EVIDENCE_CHANNELS)[number];

export const GOAL_DIRECTIONS = ["increase", "decrease"] as const;
export type GoalDirection = (typeof GOAL_DIRECTIONS)[number];

export interface MeasurementRow {
  goalId: string;
  tenantId: string;
  learnerId: string;
  domain: string;
  measureKind: string;
  value: number;
  unit: string;
  direction: string;
  evidenceChannel: string;
  isBaseline: boolean;
  isTarget: boolean;
  occurredAt: Date;
}

/** Issue-list validation for one incoming measurement (route-level gate). */
export function validateMeasurementInput(input: {
  domain?: unknown;
  measureKind?: unknown;
  value?: unknown;
  unit?: unknown;
  direction?: unknown;
  evidenceChannel?: unknown;
}): string[] {
  const issues: string[] = [];
  if (!GOAL_DOMAINS.includes(input.domain as GoalDomain)) {
    issues.push(`domain: must be one of ${GOAL_DOMAINS.join(", ")}`);
  }
  if (!GOAL_MEASURE_KINDS.includes(input.measureKind as GoalMeasureKind)) {
    // The closed vocabulary IS the compliance-proxy guard: eye contact,
    // stillness, masking and their kin have no representable kind.
    issues.push(`measureKind: must be one of ${GOAL_MEASURE_KINDS.join(", ")}`);
  }
  if (typeof input.value !== "number" || !Number.isFinite(input.value)) {
    issues.push("value: must be a finite number");
  }
  if (typeof input.unit !== "string" || input.unit.length === 0 || input.unit.length > 40) {
    issues.push("unit: required string (max 40 chars)");
  }
  if (!GOAL_DIRECTIONS.includes(input.direction as GoalDirection)) {
    issues.push('direction: must be "increase" or "decrease"');
  }
  if (!GOAL_EVIDENCE_CHANNELS.includes(input.evidenceChannel as GoalEvidenceChannel)) {
    issues.push('evidenceChannel: must be "independent" or "supported"');
  }
  return issues;
}

function better(a: number, b: number, direction: GoalDirection): boolean {
  return direction === "increase" ? a > b : a < b;
}

function atOrBeyond(value: number, target: number, direction: GoalDirection): boolean {
  return direction === "increase" ? value >= target : value <= target;
}

/**
 * Status from a measurement series (oldest→newest), the derivation rule the
 * contract's vocabulary implies:
 *   met         — latest observation crosses the target
 *   maintained  — latest AND previous both cross the target (sustained)
 *   regressing  — latest strictly worse than previous, target not met
 *   progressing — latest strictly better than baseline (or than previous
 *                 when no baseline exists)
 *   emerging    — observations exist but none of the above holds
 *   not-started — no observations at all
 */
export function deriveStatus(args: {
  series: number[];
  direction: GoalDirection;
  baseline?: number;
  target?: number;
}): LearnerGoalProgressState["status"] {
  const { series, direction, baseline, target } = args;
  if (series.length === 0) return "not-started";
  const latest = series[series.length - 1]!;
  const previous = series.length > 1 ? series[series.length - 2]! : undefined;
  if (target !== undefined && atOrBeyond(latest, target, direction)) {
    return previous !== undefined && atOrBeyond(previous, target, direction)
      ? "maintained"
      : "met";
  }
  if (previous !== undefined && better(previous, latest, direction)) {
    return "regressing";
  }
  const reference = baseline ?? previous;
  if (reference !== undefined && better(latest, reference, direction)) {
    return "progressing";
  }
  return "emerging";
}

/**
 * Compute the contract states from a goal's measurement rows. Returns one
 * state per evidence channel that has at least one observation. Rows whose
 * domain/kind/direction fall outside the closed vocabularies are excluded
 * and reported (honest absence + a visible issue, never silent coercion).
 */
export function computeGoalProgressStates(
  rows: MeasurementRow[],
  computedAt: string,
): { states: LearnerGoalProgressState[]; excluded: string[] } {
  const states: LearnerGoalProgressState[] = [];
  const excluded: string[] = [];

  const valid = rows.filter((r) => {
    const issues = validateMeasurementInput(r);
    if (issues.length > 0) {
      excluded.push(`${r.goalId}: ${issues.join("; ")}`);
      return false;
    }
    return true;
  });

  const byGoal = new Map<string, MeasurementRow[]>();
  for (const row of valid) {
    const key = JSON.stringify([row.tenantId, row.learnerId, row.goalId]);
    const list = byGoal.get(key) ?? [];
    list.push(row);
    byGoal.set(key, list);
  }

  for (const goalRows of byGoal.values()) {
    goalRows.sort((a, b) => a.occurredAt.getTime() - b.occurredAt.getTime());
    for (const channel of GOAL_EVIDENCE_CHANNELS) {
      const observations = goalRows.filter(
        (r) => r.evidenceChannel === channel && !r.isBaseline && !r.isTarget,
      );
      if (observations.length === 0) continue;
      const latest = observations[observations.length - 1]!;
      // A goal can change units or direction. Never claim improvement by
      // comparing, for example, counts per session to counts per day.
      const comparable = (r: MeasurementRow) =>
        r.domain === latest.domain && r.measureKind === latest.measureKind &&
        r.unit === latest.unit && r.direction === latest.direction;
      // Goal-wide reference rows can come from either channel, but must
      // describe this scale and exist at the time of this observation.
      const references = goalRows.filter((r) => comparable(r) && r.occurredAt <= latest.occurredAt);
      const baselineRow = references.find((r) => r.isBaseline);
      const targetRow = references.find((r) => r.isTarget);
      const direction = latest.direction as GoalDirection;
      const status = deriveStatus({
        series: observations.filter(comparable).map((r) => r.value),
        direction,
        baseline: baselineRow?.value,
        target: targetRow?.value,
      });
      states.push({
        tenantId: latest.tenantId,
        learnerId: latest.learnerId,
        goalId: latest.goalId,
        domain: latest.domain as GoalDomain,
        current: {
          kind: latest.measureKind as GoalMeasureKind,
          value: latest.value,
          unit: latest.unit,
        },
        ...(baselineRow
          ? {
              baseline: {
                kind: baselineRow.measureKind as GoalMeasureKind,
                value: baselineRow.value,
                unit: baselineRow.unit,
              },
            }
          : {}),
        ...(targetRow
          ? {
              target: {
                kind: targetRow.measureKind as GoalMeasureKind,
                value: targetRow.value,
                unit: targetRow.unit,
              },
            }
          : {}),
        status,
        evidenceChannel: channel,
        computedAt,
      });
    }
  }
  return { states, excluded };
}
