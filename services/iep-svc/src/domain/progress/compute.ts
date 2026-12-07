/**
 * Measurement-grade goal-progress computation (pure domain core).
 *
 * Replaces the retired generic engine (apps/web progressSync.ts): no
 * subject-substring matching, no universal 50/80% bands, no cross-source
 * percentage blending. Every computation runs a team-approved measurement
 * plan's decision rule over exactly-linked observations, keeps the metric's
 * native unit, and separates independent from supported performance.
 *
 * Pure functions only: no I/O, no clock reads (caller supplies `asOf`), so
 * every status is reproducible from (plan, observations, asOf).
 */

import type {
  IepGoalMeasurementPlan,
  IepGoalObservation,
} from "@aivo/iep-contracts";
import type {
  GoalProgressStatus,
  MetricType,
  ObservationChannel,
} from "@aivo/iep-contracts";
import {
  DECISION_RULE_KINDS,
  LEGACY_DECISION_RULE_ALIASES,
  LEGACY_DECISION_RULES_NEEDING_CHOICE,
} from "@aivo/iep-contracts";

export interface ChannelLevel {
  value: number;
  asOf: string;
}

export interface ChannelTrend {
  /** Least-squares slope in plan units per week over the rule window. */
  slopePerWeek: number;
  observationCount: number;
}

export interface ProgressComputation {
  status: GoalProgressStatus;
  currentLevel: Partial<Record<ObservationChannel, ChannelLevel>>;
  trend: Partial<Record<ObservationChannel, ChannelTrend | null>>;
  expectedValueNow?: number;
  /** Worded sufficiency — never a bare score. */
  sufficiency: string;
  observationCount: number;
  includedObservationIds: string[];
  excludedObservationIds: string[];
  dataFreshAsOf?: string;
  decisionTrace: { rule: string; fired: string[] };
  /**
   * Set when a signed plan holds a legacy rule name with no faithful
   * canonical equivalent: the case manager must choose one of `options`.
   */
  decisionRuleChoiceRequired?: { legacyKind: string; options: readonly string[] };
}

/**
 * Metric types whose numerator/denominator admit a mathematically valid
 * normalization to a proportion. Everything else keeps its raw unit and is
 * never converted to a percentage.
 */
const PROPORTION_METRICS: ReadonlySet<MetricType> = new Set([
  "percent_correct",
  "trials_correct",
  "task_analysis_steps",
  "interval_recording",
]);

/** Observation value in the plan's native unit. */
export function observationValue(plan: IepGoalMeasurementPlan, obs: IepGoalObservation): number {
  if (
    PROPORTION_METRICS.has(plan.metricType) &&
    typeof obs.value.numerator === "number" &&
    typeof obs.value.denominator === "number" &&
    obs.value.denominator > 0
  ) {
    // percent_correct plans express the unit as %, the rest as a proportion
    // of steps/trials/intervals; both derive from numerator/denominator.
    const ratio = obs.value.numerator / obs.value.denominator;
    return plan.metricType === "percent_correct" ? ratio * 100 : ratio;
  }
  // raw === null is an EXPLICIT unknown (no measurement reported) — NaN here
  // so the Number.isFinite filter in toPoints excludes it from every
  // level/trend computation; an unknown is never treated as a 0.
  return obs.value.raw ?? Number.NaN;
}

interface Point {
  t: number; // epoch ms
  v: number;
  id: string;
}

function toPoints(
  plan: IepGoalMeasurementPlan,
  observations: IepGoalObservation[],
  channel: ObservationChannel,
): Point[] {
  return observations
    .filter((o) => o.channel === channel)
    .map((o) => ({ t: Date.parse(o.observedAt), v: observationValue(plan, o), id: o.id }))
    .filter((p) => Number.isFinite(p.t) && Number.isFinite(p.v))
    .sort((a, b) => a.t - b.t);
}

const WEEK_MS = 7 * 24 * 3600 * 1000;

/** Least-squares slope (units/week). Requires >= 2 distinct time points. */
export function slopePerWeek(points: Point[]): number | null {
  if (points.length < 2) return null;
  const n = points.length;
  const t0 = points[0].t;
  const xs = points.map((p) => (p.t - t0) / WEEK_MS);
  const ys = points.map((p) => p.v);
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let den = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i] - mx) * (ys[i] - my);
    den += (xs[i] - mx) ** 2;
  }
  if (den === 0) return null;
  return num / den;
}

/**
 * Aim-line value at `asOf`: linear interpolation between the plan's baseline,
 * expected-trajectory checkpoints, and target. This interpolates the PLAN
 * (the team's stated expectation), never the observed data.
 */
export function expectedValueAt(plan: IepGoalMeasurementPlan, asOfMs: number): number | undefined {
  const anchors: { t: number; v: number }[] = [
    { t: Date.parse(plan.baseline.asOf), v: plan.baseline.value },
    ...plan.expectedTrajectory.map((c) => ({ t: Date.parse(c.at), v: c.value })),
    { t: Date.parse(plan.target.by), v: plan.target.value },
  ]
    .filter((a) => Number.isFinite(a.t))
    .sort((a, b) => a.t - b.t);
  if (anchors.length === 0) return undefined;
  if (asOfMs <= anchors[0].t) return anchors[0].v;
  const last = anchors[anchors.length - 1];
  if (asOfMs >= last.t) return last.v;
  for (let i = 1; i < anchors.length; i++) {
    if (asOfMs <= anchors[i].t) {
      const a = anchors[i - 1];
      const b = anchors[i];
      const f = b.t === a.t ? 0 : (asOfMs - a.t) / (b.t - a.t);
      return a.v + f * (b.v - a.v);
    }
  }
  return last.v;
}

/** Directional comparison: is `actual` at-or-better-than `expected`? */
function meetsOrExceeds(plan: IepGoalMeasurementPlan, actual: number, expected: number): boolean {
  return plan.direction === "decrease" ? actual <= expected : actual >= expected;
}

/** Directional gap in plan units, positive when behind expectation. */
function behindBy(plan: IepGoalMeasurementPlan, actual: number, expected: number): number {
  return plan.direction === "decrease" ? actual - expected : expected - actual;
}

export interface DecisionRuleContext {
  plan: IepGoalMeasurementPlan;
  /** Independent-channel points, time-sorted (the legal progress channel). */
  independent: Point[];
  supported: Point[];
  asOfMs: number;
  expectedNow?: number;
  indepTrend: number | null;
  fired: string[];
}

type RuleEvaluator = (ctx: DecisionRuleContext) => GoalProgressStatus;

function num(params: Record<string, number | string | boolean>, key: string, dflt: number): number {
  const v = params[key];
  return typeof v === "number" && Number.isFinite(v) ? v : dflt;
}

/**
 * Closed decision-rule registry. An unknown rule kind is a plan defect
 * (`measurement_plan_invalid`), never a silent default.
 */
export const DECISION_RULES: Readonly<Record<string, RuleEvaluator>> = {
  /**
   * Classic CBM rule: N consecutive independent observations below the
   * aim line (beyond tolerance) ⇒ below_expected; N consecutive above ⇒
   * on_track/accelerating; mixed ⇒ monitor.
   */
  consecutive_vs_aimline(ctx) {
    const { plan, independent, fired } = ctx;
    const consecutive = num(plan.decisionRule.params, "consecutive", 3);
    const tolerance = num(plan.decisionRule.params, "tolerance", 0);
    const recent = independent.slice(-consecutive);
    if (recent.length < consecutive || ctx.expectedNow === undefined) {
      fired.push("window-incomplete");
      return "monitor";
    }
    const gaps = recent.map((p) => {
      const exp = expectedValueAt(plan, p.t);
      return exp === undefined ? 0 : behindBy(plan, p.v, exp);
    });
    if (gaps.every((g) => g > tolerance)) {
      fired.push(`all-${consecutive}-below-aimline`);
      return declineIsRegression(ctx) ? "regressing" : "below_expected";
    }
    if (gaps.every((g) => g <= tolerance)) {
      fired.push(`all-${consecutive}-at-or-above-aimline`);
      return aheadOfAimline(ctx) ? "accelerating" : "on_track";
    }
    fired.push("mixed-vs-aimline");
    return "monitor";
  },

  /** Trend-line vs aim-line slope comparison over the full included window. */
  trend_vs_aimline(ctx) {
    const { plan, fired } = ctx;
    const tolerance = num(plan.decisionRule.params, "slopeTolerance", 0);
    if (ctx.indepTrend === null || ctx.expectedNow === undefined) {
      fired.push("trend-unavailable");
      return "monitor";
    }
    const aimSlope = aimlineSlopePerWeek(plan);
    if (aimSlope === null) {
      fired.push("aimline-degenerate");
      return "measurement_plan_invalid";
    }
    const deficit =
      plan.direction === "decrease" ? ctx.indepTrend - aimSlope : aimSlope - ctx.indepTrend;
    if (deficit > tolerance) {
      fired.push("trend-below-aimline-slope");
      return declineIsRegression(ctx) ? "regressing" : "below_expected";
    }
    if (deficit < -tolerance) {
      fired.push("trend-above-aimline-slope");
      return "accelerating";
    }
    fired.push("trend-within-tolerance");
    return "on_track";
  },

  /**
   * Mastery criterion: K consecutive independent observations at or beyond
   * the criterion value ⇒ mastered (maintenance handled by the caller via
   * maintenance checks).
   */
  mastery_criterion(ctx) {
    const { plan, independent, fired } = ctx;
    const criterion = num(plan.decisionRule.params, "criterionValue", plan.target.value);
    const k = num(plan.decisionRule.params, "consecutiveAtCriterion", 3);
    const recent = independent.slice(-k);
    if (recent.length >= k && recent.every((p) => meetsOrExceeds(plan, p.v, criterion))) {
      fired.push(`mastered-${k}-consecutive-at-criterion`);
      return "mastered";
    }
    // Fall through to aim-line behavior for non-mastered state.
    fired.push("criterion-not-met");
    return DECISION_RULES.consecutive_vs_aimline(ctx);
  },

  /** Goal-attainment scaling: median of recent GAS levels vs expected level 0. */
  gas_scale(ctx) {
    const { plan, independent, fired } = ctx;
    const window = num(plan.decisionRule.params, "window", 4);
    const recent = independent.slice(-window);
    if (recent.length === 0) {
      fired.push("gas-empty-window");
      return "monitor";
    }
    const sorted = [...recent.map((p) => p.v)].sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)];
    fired.push(`gas-median-${median}`);
    if (median >= 2) return "mastered";
    if (median >= 1) return "accelerating";
    if (median >= 0) return "on_track";
    if (median >= -1) return "below_expected";
    return "regressing";
  },
};

function aimlineSlopePerWeek(plan: IepGoalMeasurementPlan): number | null {
  const t0 = Date.parse(plan.baseline.asOf);
  const t1 = Date.parse(plan.target.by);
  if (!Number.isFinite(t0) || !Number.isFinite(t1) || t1 <= t0) return null;
  return ((plan.target.value - plan.baseline.value) / (t1 - t0)) * WEEK_MS;
}

/** A negative independent trend against the direction of improvement. */
function declineIsRegression(ctx: DecisionRuleContext): boolean {
  if (ctx.indepTrend === null) return false;
  const regressionSlope = num(ctx.plan.decisionRule.params, "regressionSlope", 0);
  return ctx.plan.direction === "decrease"
    ? ctx.indepTrend > Math.abs(regressionSlope)
    : ctx.indepTrend < -Math.abs(regressionSlope);
}

function aheadOfAimline(ctx: DecisionRuleContext): boolean {
  if (ctx.indepTrend === null) return false;
  const aim = aimlineSlopePerWeek(ctx.plan);
  if (aim === null) return false;
  return ctx.plan.direction === "decrease" ? ctx.indepTrend < aim : ctx.indepTrend > aim;
}

export interface ComputeInput {
  plan: IepGoalMeasurementPlan;
  /** ALL observations exactly linked to this plan (excluded rows included). */
  observations: IepGoalObservation[];
  /** RFC3339 computation time (caller-supplied — no clock reads here). */
  asOf: string;
  /** Marks a goal already `mastered` in a prior period (maintenance mode). */
  previouslyMastered?: boolean;
  /** Internal: the legacy rule name a signed plan stored, when read through an alias. */
  legacyKind?: string;
}

/**
 * Signed versions keep the rule name they were signed with. A legacy name
 * with a faithful canonical equivalent is evaluated as that rule; the
 * team's own params win over the alias defaults.
 */
export function resolveLegacyDecisionRule(
  plan: IepGoalMeasurementPlan,
): { plan: IepGoalMeasurementPlan } | null {
  const kind = plan.decisionRule?.kind ?? "";
  if (!Object.prototype.hasOwnProperty.call(LEGACY_DECISION_RULE_ALIASES, kind)) return null;
  const alias = LEGACY_DECISION_RULE_ALIASES[kind as keyof typeof LEGACY_DECISION_RULE_ALIASES];
  return {
    plan: {
      ...plan,
      decisionRule: { kind: alias.kind, params: { ...alias.params, ...plan.decisionRule.params } },
    },
  };
}

/**
 * The single computation pathway. Precedence:
 * measurement_plan_invalid → access_barrier → insufficient_data →
 * maintenance (`maintaining`) → decision rule.
 */
export function computeGoalProgress(input: ComputeInput): ProgressComputation {
  const { plan, asOf } = input;
  const asOfMs = Date.parse(asOf);
  const fired: string[] = [];
  const ruleKind = plan.decisionRule?.kind ?? "";
  const trace = (status: GoalProgressStatus, extra?: Partial<ProgressComputation>) =>
    finalize(input, status, fired, extra);

  // Exactly-linked inclusion: matching plan id + version, inside the plan's
  // effective period, and observed on or before `asOf` (IEP-04: future
  // observations must never contaminate historical progress calculations).
  const linked = input.observations.filter(
    (o) =>
      o.measurementPlanId === plan.id &&
      o.measurementPlanVersion === plan.planVersion &&
      inEffectivePeriod(plan, o.observedAt) &&
      onOrBeforeAsOf(o.observedAt, asOfMs),
  );
  const excludedRows = linked.filter((o) => o.excluded);
  const included = linked.filter((o) => !o.excluded);

  if ((LEGACY_DECISION_RULES_NEEDING_CHOICE as readonly string[]).includes(ruleKind)) {
    fired.push(`legacy-decision-rule-needs-choice:${ruleKind}`);
    return trace("measurement_plan_invalid", {
      includedObservationIds: included.map((o) => o.id),
      excludedObservationIds: excludedRows.map((o) => o.id),
      decisionRuleChoiceRequired: { legacyKind: ruleKind, options: DECISION_RULE_KINDS },
    });
  }
  const alias = resolveLegacyDecisionRule(plan);
  if (alias) {
    return computeGoalProgress({ ...input, plan: alias.plan, legacyKind: ruleKind });
  }

  const evaluator = DECISION_RULES[ruleKind];
  if (!evaluator) {
    fired.push(`unknown-decision-rule:${ruleKind || "(empty)"}`);
    return trace("measurement_plan_invalid", {
      includedObservationIds: included.map((o) => o.id),
      excludedObservationIds: excludedRows.map((o) => o.id),
    });
  }

  const independent = toPoints(plan, included, "independent");
  const supported = toPoints(plan, included, "supported");
  const indepTrend = slopePerWeek(independent);
  const expectedNow = expectedValueAt(plan, asOfMs);

  const base: Partial<ProgressComputation> = {
    currentLevel: currentLevels(independent, supported),
    trend: {
      independent:
        indepTrend === null
          ? null
          : { slopePerWeek: round(indepTrend), observationCount: independent.length },
      supported: trendOf(supported),
    },
    expectedValueNow: expectedNow === undefined ? undefined : round(expectedNow),
    observationCount: included.length,
    includedObservationIds: included.map((o) => o.id),
    excludedObservationIds: excludedRows.map((o) => o.id),
    dataFreshAsOf: included.length
      ? included.map((o) => o.observedAt).sort()[included.length - 1]
      : undefined,
  };

  // Access barriers: when a configured share of the recent window carries
  // barrier flags, progress cannot be interpreted as skill change.
  const barrierWindow = Math.max(plan.minimumObservations, 3);
  const recentIncluded = [...included]
    .sort((a, b) => Date.parse(a.observedAt) - Date.parse(b.observedAt))
    .slice(-barrierWindow);
  const barrierCount = recentIncluded.filter((o) => o.accessBarriers.length > 0).length;
  if (recentIncluded.length > 0 && barrierCount / recentIncluded.length >= 0.5) {
    fired.push(`access-barriers-${barrierCount}-of-${recentIncluded.length}`);
    return trace("access_barrier", base);
  }

  // The legal progress channel is independent performance.
  if (independent.length < plan.minimumObservations) {
    fired.push(
      `independent-observations-${independent.length}-of-${plan.minimumObservations}-required`,
    );
    return trace("insufficient_data", base);
  }

  if (input.previouslyMastered) {
    const status = maintenanceStatus(plan, independent, asOfMs, fired);
    if (status) return trace(status, base);
  }

  const ctx: DecisionRuleContext = {
    plan,
    independent,
    supported,
    asOfMs,
    expectedNow,
    indepTrend,
    fired,
  };
  fired.push(`rule:${ruleKind}`);
  return trace(evaluator(ctx), base);
}

function onOrBeforeAsOf(observedAt: string, asOfMs: number): boolean {
  const t = Date.parse(observedAt);
  if (!Number.isFinite(t)) return false;
  if (!Number.isFinite(asOfMs)) return true;
  return t <= asOfMs;
}

function inEffectivePeriod(plan: IepGoalMeasurementPlan, observedAt: string): boolean {
  const t = Date.parse(observedAt);
  if (!Number.isFinite(t)) return false;
  const start = Date.parse(plan.effectivePeriod.start);
  if (Number.isFinite(start) && t < start) return false;
  if (plan.effectivePeriod.end) {
    // The end date is inclusive through the whole calendar day.
    const end = Date.parse(plan.effectivePeriod.end) + 24 * 3600 * 1000;
    if (Number.isFinite(end) && t >= end) return false;
  }
  return true;
}

function currentLevels(
  independent: Point[],
  supported: Point[],
): Partial<Record<ObservationChannel, ChannelLevel>> {
  const out: Partial<Record<ObservationChannel, ChannelLevel>> = {};
  const lastI = independent[independent.length - 1];
  const lastS = supported[supported.length - 1];
  if (lastI) out.independent = { value: round(lastI.v), asOf: new Date(lastI.t).toISOString() };
  if (lastS) out.supported = { value: round(lastS.v), asOf: new Date(lastS.t).toISOString() };
  return out;
}

function trendOf(points: Point[]): ChannelTrend | null {
  const s = slopePerWeek(points);
  return s === null ? null : { slopePerWeek: round(s), observationCount: points.length };
}

function maintenanceStatus(
  plan: IepGoalMeasurementPlan,
  independent: Point[],
  asOfMs: number,
  fired: string[],
): GoalProgressStatus | null {
  const interval = plan.maintenanceIntervalDays;
  if (!interval) return null;
  const cutoff = asOfMs - interval * 24 * 3600 * 1000;
  const recent = independent.filter((p) => p.t >= cutoff && (!Number.isFinite(asOfMs) || p.t <= asOfMs));
  if (recent.length === 0) {
    fired.push("maintenance-window-empty");
    return "monitor";
  }
  const criterion = num(plan.decisionRule.params, "criterionValue", plan.target.value);
  const held = recent.every((p) => meetsOrExceeds(plan, p.v, criterion));
  fired.push(held ? "maintenance-held" : "maintenance-broken");
  return held ? "maintaining" : "regressing";
}

function round(v: number): number {
  return Math.round(v * 1000) / 1000;
}

function finalize(
  input: ComputeInput,
  status: GoalProgressStatus,
  fired: string[],
  extra?: Partial<ProgressComputation>,
): ProgressComputation {
  return {
    status,
    currentLevel: {},
    trend: {},
    sufficiency: sufficiencyWording(input, status, extra),
    observationCount: 0,
    includedObservationIds: [],
    excludedObservationIds: [],
    decisionTrace: {
      rule: input.plan.decisionRule?.kind ?? "",
      fired: input.legacyKind ? [`legacy-decision-rule-alias:${input.legacyKind}`, ...fired] : fired,
    },
    ...extra,
  };
}

/** Worded sufficiency — the contract forbids bare scores. */
function sufficiencyWording(
  input: ComputeInput,
  status: GoalProgressStatus,
  extra?: Partial<ProgressComputation>,
): string {
  const n = extra?.observationCount ?? 0;
  const min = input.plan.minimumObservations;
  if (status === "measurement_plan_invalid" && extra?.decisionRuleChoiceRequired) {
    return `This plan was signed with the decision rule "${extra.decisionRuleChoiceRequired.legacyKind}", which has no exact equivalent the calculator can apply. The case manager needs to choose one of: ${extra.decisionRuleChoiceRequired.options.join(", ")}.`;
  }
  if (status === "measurement_plan_invalid") {
    return "The measurement plan is invalid or its decision rule is not recognized; progress cannot be computed until the team corrects the plan.";
  }
  if (status === "access_barrier") {
    return `Access barriers were recorded on most recent observations; results reflect access conditions, not skill change (${n} observations considered).`;
  }
  if (status === "insufficient_data") {
    return `Not enough independent-channel data to evaluate this goal: the plan requires at least ${min} observations.`;
  }
  if (n >= min * 2) {
    return `Strong data basis: ${n} observations against a minimum of ${min}.`;
  }
  return `Adequate data basis: ${n} observations against a minimum of ${min}.`;
}
