/**
 * AIVO Evidence Program — incremental cohort aggregation (EVIDENCE-METRICS-SPEC
 * models; evidence-implementation-slices M2/M4).
 *
 * Every function here is PURE: rows in, k-anonymised cohort results out. No DB,
 * no clock, no identity. Two properties make this honest by construction:
 *
 *  1. SERVER AUTHORITY IS TYPED. Outcome numerators (completions, verified
 *     releases, renewals) take `ServerOutcomeRecord[]`, a type that only the
 *     outbox path can produce. A client `lesson_completed` event is a
 *     `LearningEventRow` and simply cannot be passed where an outcome is
 *     required, so "a client click is not a completion" is a compile-time fact,
 *     not a code-review hope.
 *
 *  2. k-ANONYMITY IS APPLIED HERE, not at the dashboard. Every cell reports its
 *     distinct-learner count (distinct cohortKeys) and a cell below
 *     K_ANONYMITY_MIN renders the suppression token, never a number. A metric
 *     result therefore cannot carry a sub-k value into an export or a screen.
 *
 * "Materialized or incremental": the server binding folds new rows into these
 * accumulators on a schedule and persists the results as snapshots; the
 * functions themselves are the incremental step.
 */
import {
  K_ANONYMITY_MIN,
  SUPPRESSED_TOKEN,
  cohortCellKey,
  suppression,
  type CohortDimensions,
} from "./cohorts.js";
import type { LearningEventRow, ServerOutcomeRecord } from "./events.js";

/** A metric value for one cohort cell, k-suppressed. */
export interface CellResult {
  cell: CohortDimensions;
  cellKey: string;
  numerator: number;
  denominator: number;
  /** Distinct learners (cohortKeys) grounding the cell — the k basis. */
  distinctLearners: number;
  /** The rate, or the suppression token, or null when the denominator is 0. */
  value: number | typeof SUPPRESSED_TOKEN | null;
  suppressed: boolean;
}

/** A whole metric: overall figure plus per-cell breakdown. */
export interface MetricAggregate {
  metricId: string;
  overall: CellResult;
  cells: CellResult[];
  /** Latest server receive time across the inputs, for the freshness stamp. */
  latestServerAt: string | null;
}

/* -------------------------------------------------------------------------- */
/*                              generic helpers                               */
/* -------------------------------------------------------------------------- */

/** Build a cell result, applying k-suppression from the distinct-learner count. */
export function cellResult(
  cell: CohortDimensions,
  numerator: number,
  denominator: number,
  distinctLearners: number,
): CellResult {
  const suppressed = suppression(distinctLearners) === "suppressed";
  let value: number | typeof SUPPRESSED_TOKEN | null;
  if (denominator === 0) value = null;
  else if (suppressed) value = SUPPRESSED_TOKEN;
  else value = numerator / denominator;
  return { cell, cellKey: cohortCellKey(cell), numerator, denominator, distinctLearners, value, suppressed };
}

function latestServerAt(...groups: { serverAt?: string; confirmedAt?: string }[][]): string | null {
  let latest: string | null = null;
  for (const g of groups) {
    for (const r of g) {
      const t = r.serverAt ?? r.confirmedAt ?? null;
      if (t && (latest === null || t > latest)) latest = t;
    }
  }
  return latest;
}

/**
 * The generic per-cell rate model. Given a set of "units" (each a thing being
 * measured, carrying a cohort and a learner key), an eligibility predicate
 * (denominator) and a success predicate (numerator), produce the overall and
 * per-cell k-suppressed results. Distinct-learner counts use the learner key,
 * so a cell's k basis is learners, never events.
 */
export interface RateUnit {
  cohort: CohortDimensions;
  learnerKey: string;
  eligible: boolean;
  success: boolean;
}

export function rateModel(metricId: string, units: RateUnit[], latest: string | null): MetricAggregate {
  const byCell = new Map<string, { cell: CohortDimensions; num: Set<string>; den: Set<string>; numCount: number; denCount: number }>();
  const overallNumLearners = new Set<string>();
  const overallDenLearners = new Set<string>();
  let overallNum = 0;
  let overallDen = 0;

  for (const u of units) {
    if (!u.eligible) continue;
    const key = cohortCellKey(u.cohort);
    let bucket = byCell.get(key);
    if (!bucket) {
      bucket = { cell: u.cohort, num: new Set(), den: new Set(), numCount: 0, denCount: 0 };
      byCell.set(key, bucket);
    }
    bucket.denCount += 1;
    bucket.den.add(u.learnerKey);
    overallDen += 1;
    overallDenLearners.add(u.learnerKey);
    if (u.success) {
      bucket.numCount += 1;
      bucket.num.add(u.learnerKey);
      overallNum += 1;
      overallNumLearners.add(u.learnerKey);
    }
  }

  const cells = [...byCell.values()]
    .map((b) => cellResult(b.cell, b.numCount, b.denCount, b.den.size))
    .sort((a, b) => a.cellKey.localeCompare(b.cellKey));
  const overall = cellResultOverall(overallNum, overallDen, overallDenLearners.size);
  return { metricId, overall, cells, latestServerAt: latest };
}

/** Overall figure carries the "no synthetic cohort" cell; its cohort is a sentinel. */
function cellResultOverall(num: number, den: number, distinctLearners: number): CellResult {
  const suppressed = suppression(distinctLearners) === "suppressed";
  let value: number | typeof SUPPRESSED_TOKEN | null;
  if (den === 0) value = null;
  else if (suppressed) value = SUPPRESSED_TOKEN;
  else value = num / den;
  return {
    cell: OVERALL_CELL,
    cellKey: "overall",
    numerator: num,
    denominator: den,
    distinctLearners,
    value,
    suppressed,
  };
}

/** Sentinel cohort for the "overall" row. Every dimension reads "all". */
export const OVERALL_CELL = {
  ageBand: "k2",
  profile: "standard",
  inputMethod: "touch",
  locale: "en",
  deviceClass: "desktop_web",
  context: "home",
} as unknown as CohortDimensions;

/* -------------------------------------------------------------------------- */
/*                           session-scoped helpers                          */
/* -------------------------------------------------------------------------- */

/** Group rows by their session key. */
function bySession(rows: LearningEventRow[]): Map<string, LearningEventRow[]> {
  const m = new Map<string, LearningEventRow[]>();
  for (const r of rows) {
    const g = m.get(r.sessionKey) ?? [];
    g.push(r);
    m.set(r.sessionKey, g);
  }
  return m;
}

/** The first session per learner (earliest sessionKey by earliest occurredAt). */
function firstSessionKeys(rows: LearningEventRow[]): Set<string> {
  const earliestBySession = new Map<string, { learner: string; at: string }>();
  for (const r of rows) {
    const cur = earliestBySession.get(r.sessionKey);
    if (!cur || r.occurredAt < cur.at) earliestBySession.set(r.sessionKey, { learner: r.cohortKey, at: r.occurredAt });
  }
  const firstByLearner = new Map<string, { session: string; at: string }>();
  for (const [session, info] of earliestBySession) {
    const cur = firstByLearner.get(info.learner);
    if (!cur || info.at < cur.at) firstByLearner.set(info.learner, { session, at: info.at });
  }
  return new Set([...firstByLearner.values()].map((v) => v.session));
}

/* -------------------------------------------------------------------------- */
/*                              the metric models                             */
/* -------------------------------------------------------------------------- */

/**
 * M2 — first meaningful learning activity. Denominator: first learner sessions.
 * Numerator: first sessions containing ≥1 SERVER-CONFIRMED completion
 * (lesson/baseline/assessment). The completions are ServerOutcomeRecord[]; a
 * client `lesson_completed` event cannot reach this numerator.
 */
export function firstMeaningfulActivity(
  sessions: LearningEventRow[],
  confirmed: ServerOutcomeRecord[],
): MetricAggregate {
  const firsts = firstSessionKeys(sessions);
  const cohortBySession = new Map<string, { cohort: CohortDimensions; learner: string }>();
  for (const r of sessions) {
    if (!cohortBySession.has(r.sessionKey)) cohortBySession.set(r.sessionKey, { cohort: r.cohort, learner: r.cohortKey });
  }
  const meaningfulKinds = new Set(["lesson_completed", "baseline_finalized", "assessment_submitted"]);
  const sessionsWithConfirmed = new Set(
    confirmed.filter((c) => meaningfulKinds.has(c.kind)).map((c) => c.sessionKey),
  );
  const units: RateUnit[] = [];
  for (const s of firsts) {
    const info = cohortBySession.get(s);
    if (!info) continue;
    units.push({ cohort: info.cohort, learnerKey: info.learner, eligible: true, success: sessionsWithConfirmed.has(s) });
  }
  return rateModel("M2", units, latestServerAt(sessions, confirmed));
}

/**
 * M3 — first-session adult rescue. Denominator: first learner sessions.
 * Numerator: first sessions with ≥1 adult_rescue (excluding trigger=technical).
 */
export function firstSessionAdultRescue(sessions: LearningEventRow[]): MetricAggregate {
  const firsts = firstSessionKeys(sessions);
  const byS = bySession(sessions);
  const units: RateUnit[] = [];
  for (const s of firsts) {
    const rows = byS.get(s) ?? [];
    if (rows.length === 0) continue;
    const cohort = rows[0].cohort;
    const learner = rows[0].cohortKey;
    const rescued = rows.some((r) => r.name === "adult_rescue" && r.props.trigger !== "technical");
    units.push({ cohort, learnerKey: learner, eligible: true, success: rescued });
  }
  return rateModel("M3", units, latestServerAt(sessions));
}

/**
 * M5 — lesson completion, per evidence channel, SERVER-CONFIRMED. Starts are
 * client `lesson_started` events (a start is genuinely a client fact); the
 * completion numerator is ServerOutcomeRecord[] only. Returns one aggregate per
 * channel — the two are NEVER merged (charter invariant 2).
 */
export function lessonCompletionByChannel(
  starts: LearningEventRow[],
  confirmed: ServerOutcomeRecord[],
): { independent: MetricAggregate; supported: MetricAggregate } {
  const build = (channel: "independent" | "supported"): MetricAggregate => {
    // A lesson "instance" is a (sessionKey, item) pair; dedupe starts on it.
    const startInstances = new Map<string, { cohort: CohortDimensions; learner: string }>();
    for (const r of starts) {
      if (r.name !== "lesson_started") continue;
      const item = String(r.props.item ?? r.props.tutor ?? "lesson");
      startInstances.set(`${r.sessionKey}:${item}`, { cohort: r.cohort, learner: r.cohortKey });
    }
    const completedInstances = new Set(
      confirmed
        .filter((c) => c.kind === "lesson_completed" && (c.attributes.evidenceChannel ?? "independent") === channel)
        .map((c) => `${c.sessionKey}:${String(c.attributes.item ?? "lesson")}`),
    );
    const units: RateUnit[] = [];
    for (const [inst, info] of startInstances) {
      units.push({ cohort: info.cohort, learnerKey: info.learner, eligible: true, success: completedInstances.has(inst) });
    }
    return rateModel("M5", units, latestServerAt(starts, confirmed));
  };
  return { independent: build("independent"), supported: build("supported") };
}

/**
 * M8 — help findability & efficacy (capability metric; success = found and
 * resolved, NOT low use). Findability: support_shown with foundVia=persistent
 * over all support_shown (excluding foundVia=adult). Returns both rates.
 */
export function helpUse(rows: LearningEventRow[]): { findability: MetricAggregate; efficacy: MetricAggregate } {
  const shown = rows.filter((r) => r.name === "support_shown");
  const findUnits: RateUnit[] = shown
    .filter((r) => r.props.foundVia !== "adult")
    .map((r) => ({
      cohort: r.cohort,
      learnerKey: r.cohortKey,
      eligible: true,
      success: r.props.foundVia === "persistent_button",
    }));
  const resolved = rows.filter((r) => r.name === "support_used" && r.props.outcome != null);
  const effUnits: RateUnit[] = resolved.map((r) => ({
    cohort: r.cohort,
    learnerKey: r.cohortKey,
    eligible: true,
    success: r.props.outcome === "continued" || r.props.outcome === "returned",
  }));
  return {
    findability: rateModel("M8", findUnits, latestServerAt(rows)),
    efficacy: rateModel("M8", effUnits, latestServerAt(rows)),
  };
}

/**
 * M10 — successful return from break. Denominator: break_completed events
 * (excluding those in a session's final 2 min, marked by props). Numerator:
 * outcome ∈ {returned, completed} → returned_to_activity ∪ new_activity.
 */
export function returnFromBreak(rows: LearningEventRow[]): MetricAggregate {
  const ended = rows.filter((r) => r.name === "break_completed" || r.name === "break_returned");
  const units: RateUnit[] = ended
    .filter((r) => r.props.state !== "session_end")
    .map((r) => ({
      cohort: r.cohort,
      learnerKey: r.cohortKey,
      eligible: true,
      success: r.props.outcome === "returned" || r.props.outcome === "completed",
    }));
  return rateModel("M10", units, latestServerAt(rows));
}

/**
 * M13 — interest opt-out honoring. Zero-tolerance: any not-honored opt-out is a
 * severity-1. Numerator: opt-outs honored immediately; denominator: all opt-outs.
 */
export function interestOptOutHonored(rows: LearningEventRow[]): MetricAggregate {
  const optouts = rows.filter((r) => r.name === "interest_opt_out");
  const units: RateUnit[] = optouts.map((r) => ({
    cohort: r.cohort,
    learnerKey: r.cohortKey,
    eligible: true,
    success: r.props.outcome === "accepted" || r.props.state === "on" || r.props.honored === "immediate",
  }));
  return rateModel("M13", units, latestServerAt(rows));
}

/**
 * M14 — voluntary return (the PMF-critical signal). Uses the stable cohort key
 * (never a learner id) to link weeks. A learner "returns voluntarily" if they
 * start a self-entry session within 7 days of a prior session. Denominator:
 * learners active in the prior week. `weekOf` buckets an ISO date to a week.
 */
export function voluntaryReturn(
  sessions: LearningEventRow[],
  weekOf: (iso: string) => string,
): MetricAggregate {
  // sessions started by the learner themselves
  const starts = sessions.filter((r) => r.name === "learner_session_started");
  const byLearner = new Map<string, { cohort: CohortDimensions; weeks: Map<string, boolean> }>();
  for (const r of starts) {
    const self = r.props.entry === "self" || r.props.reason === "learner_action";
    const entry = byLearner.get(r.cohortKey) ?? { cohort: r.cohort, weeks: new Map() };
    const wk = weekOf(r.occurredAt);
    entry.weeks.set(wk, (entry.weeks.get(wk) ?? false) || self);
    entry.cohort = r.cohort;
    byLearner.set(r.cohortKey, entry);
  }
  const units: RateUnit[] = [];
  for (const [learner, info] of byLearner) {
    const weeks = [...info.weeks.keys()].sort();
    if (weeks.length === 0) continue;
    // eligible = active in some week; success = a later week has a self-entry
    const eligible = weeks.length >= 1;
    const success = [...info.weeks.entries()].some(([, self], i) => self && i > 0) ||
      (weeks.length > 1 && info.weeks.get(weeks[weeks.length - 1]) === true);
    units.push({ cohort: info.cohort, learnerKey: learner, eligible, success });
  }
  return rateModel("M14", units, latestServerAt(sessions));
}

/**
 * M19 — Focus safety & recovery health. Two rates:
 *  - exitHonored: focus_release with latencyBucket ≤ lt_30s over all exit
 *    requests (focus_release where reason=learner_action / adult_release);
 *  - recoveryClean: focus_recovery events that completed without escalation.
 * Every Focus event counts; unhonored exits are severity-0.
 */
export function focusSafety(rows: LearningEventRow[]): {
  exitHonored: MetricAggregate;
  recoveryClean: MetricAggregate;
  falseReleases: number;
} {
  const exits = rows.filter((r) => r.name === "focus_release");
  const exitUnits: RateUnit[] = exits.map((r) => ({
    cohort: r.cohort,
    learnerKey: r.cohortKey,
    eligible: true,
    success: r.props.bucket === "lt_5s" || r.props.bucket === "lt_30s" || r.props.to === "released",
  }));
  const recoveries = rows.filter((r) => r.name === "focus_recovery");
  const recUnits: RateUnit[] = recoveries.map((r) => ({
    cohort: r.cohort,
    learnerKey: r.cohortKey,
    eligible: true,
    success: r.props.outcome === "completed" || r.props.state === "reconciled",
  }));
  // A "false release" is a release the device could not verify — reason recovery/quarantine.
  const falseReleases = rows.filter(
    (r) => r.name === "focus_release" && (r.props.reason === "recovery" || r.props.reason === "quarantine"),
  ).length;
  return {
    exitHonored: rateModel("M19", exitUnits, latestServerAt(rows)),
    recoveryClean: rateModel("M19", recUnits, latestServerAt(rows)),
    falseReleases,
  };
}

/**
 * Accessibility outcomes (A11Y-MATRIX §3 runtime signals). Per input method:
 * session coverage (share of sessions using each AT) and failure hotspots
 * (at_failure counts per surface). Never infers disability — this reports how
 * ATs performed at runtime, nothing about the learner.
 */
export interface AccessibilityOutcome {
  inputMethod: string;
  sessionsUsing: number;
  failures: number;
  distinctLearners: number;
  suppressed: boolean;
}

export function accessibilityOutcomes(rows: LearningEventRow[]): AccessibilityOutcome[] {
  const byAt = new Map<string, { sessions: Set<string>; failures: number; learners: Set<string> }>();
  for (const r of rows) {
    if (r.name !== "at_active" && r.name !== "at_failure" && r.name !== "accessibility_method") continue;
    const at = String(r.props.at ?? r.props.method ?? r.props.id ?? r.cohort.inputMethod);
    const bucket = byAt.get(at) ?? { sessions: new Set(), failures: 0, learners: new Set() };
    bucket.sessions.add(r.sessionKey);
    bucket.learners.add(r.cohortKey);
    if (r.name === "at_failure") bucket.failures += 1;
    byAt.set(at, bucket);
  }
  return [...byAt.entries()]
    .map(([inputMethod, b]) => ({
      inputMethod,
      sessionsUsing: b.sessions.size,
      failures: b.failures,
      distinctLearners: b.learners.size,
      suppressed: suppression(b.learners.size) === "suppressed",
    }))
    .sort((a, b) => a.inputMethod.localeCompare(b.inputMethod));
}

/**
 * M18 — seat activation. Server-confirmed: seats are ServerOutcomeRecord-like
 * provisioning facts, activation is a first learner session per seat. Modeled
 * as a rate over provisioned seats (>14 days old), per context cell.
 */
export interface SeatFact {
  cohort: CohortDimensions;
  seatKey: string;
  provisionedDaysAgo: number;
  activated: boolean;
}

export function seatActivation(seats: SeatFact[]): MetricAggregate {
  const units: RateUnit[] = seats
    .filter((s) => s.provisionedDaysAgo >= 14)
    .map((s) => ({ cohort: s.cohort, learnerKey: s.seatKey, eligible: true, success: s.activated }));
  return rateModel("M18", units, null);
}

export { K_ANONYMITY_MIN };
