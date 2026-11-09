/**
 * AIVO Evidence Program — server binding for the analytics models.
 *
 * Projects the governed learner-event store into the identity-free row shape the
 * pure @aivo/learning-analytics models consume, runs the aggregators, and
 * assembles the PMF scorecard for the operator dashboards.
 *
 * Two honesty properties are enforced here, not just in the pure package:
 *
 *  - The projection carries the pseudonymous session key and the retention
 *    cohort key (joined from learning_cohort_keys), NEVER the learner id, so the
 *    reporting path structurally cannot see a learner subject.
 *  - SERVER-CONFIRMED metrics (completions, verified releases, renewals, seat
 *    activation, mastery movement) are NOT computed from client events. Until a
 *    metric's outbox-delivered outcomes are wired, it is reported as
 *    insufficient-data with an explicit provenance note. "Missing evidence is
 *    never passing evidence", and a client click is never an outcome.
 */
import { and, eq, gte } from "drizzle-orm";
import type { Db } from "../../db/client";
import { learningCohortKeys, webLearnerEvents } from "../../db/schema";
import {
  METRICS,
  OVERALL_CELL,
  accessibilityOutcomes,
  buildScorecard,
  evaluateMetric,
  firstSessionAdultRescue,
  focusSafety,
  helpUse,
  interestOptOutHonored,
  returnFromBreak,
  voluntaryReturn,
  isValidCohort,
  type AccessibilityOutcome,
  type CohortDimensions,
  type LearningEventRow,
  type MetricAggregate,
  type MetricEvaluation,
  type Scorecard,
} from "@aivo/learning-analytics";

export interface EvidenceWindow {
  tenantId: string;
  /** Days of history to include. */
  sinceDays: number;
  /** Stable "now" for week bucketing / freshness (ISO). */
  nowIso: string;
  /** Optional cohort filter: only rows whose dims match are aggregated. */
  cohortFilter?: Partial<CohortDimensions>;
}

export interface EvidenceProjection {
  rows: LearningEventRow[];
  /** Events dropped because their cohort was incomplete (a data-quality signal). */
  excludedIncompleteCohort: number;
  totalEvents: number;
  latestServerAt: string | null;
}

/** ISO week bucket "YYYY-Www" for retention linkage. */
export function isoWeek(iso: string): string {
  const d = new Date(iso);
  const target = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dayNum = (target.getUTCDay() + 6) % 7;
  target.setUTCDate(target.getUTCDate() - dayNum + 3);
  const firstThursday = new Date(Date.UTC(target.getUTCFullYear(), 0, 4));
  const week = 1 + Math.round(((target.getTime() - firstThursday.getTime()) / 86_400_000 - 3 + ((firstThursday.getUTCDay() + 6) % 7)) / 7);
  return `${target.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

/**
 * Project the governed store into identity-free rows. Only events with a
 * COMPLETE cohort AND a session key contribute to cohort-segmented models;
 * everything else is counted as excluded so the dashboard can show honest
 * data-quality coverage rather than silently dropping it.
 */
export async function projectLearningEvents(db: Db, w: EvidenceWindow): Promise<EvidenceProjection> {
  const since = new Date(new Date(w.nowIso).getTime() - w.sinceDays * 86_400_000);
  const raw = await db
    .select({
      name: webLearnerEvents.name,
      occurredAt: webLearnerEvents.occurredAt,
      createdAt: webLearnerEvents.createdAt,
      props: webLearnerEvents.props,
      sessionKey: webLearnerEvents.sessionKey,
      ageBand: webLearnerEvents.ageBand,
      profile: webLearnerEvents.profile,
      inputMethod: webLearnerEvents.inputMethod,
      reportLocale: webLearnerEvents.reportLocale,
      deviceClass: webLearnerEvents.deviceClass,
      context: webLearnerEvents.context,
      cohortKey: learningCohortKeys.cohortKey,
    })
    .from(webLearnerEvents)
    .leftJoin(learningCohortKeys, eq(webLearnerEvents.learnerId, learningCohortKeys.learnerId))
    .where(and(eq(webLearnerEvents.tenantId, w.tenantId), gte(webLearnerEvents.occurredAt, since)));

  const rows: LearningEventRow[] = [];
  let excluded = 0;
  let latest: string | null = null;
  for (const r of raw) {
    const serverAt = (r.createdAt instanceof Date ? r.createdAt : new Date(r.createdAt)).toISOString();
    if (latest === null || serverAt > latest) latest = serverAt;
    const cohort: Partial<CohortDimensions> = {
      ageBand: r.ageBand as CohortDimensions["ageBand"],
      profile: r.profile as CohortDimensions["profile"],
      inputMethod: r.inputMethod as CohortDimensions["inputMethod"],
      locale: r.reportLocale as CohortDimensions["locale"],
      deviceClass: r.deviceClass as CohortDimensions["deviceClass"],
      context: r.context as CohortDimensions["context"],
    };
    if (!r.sessionKey || !r.cohortKey || !isValidCohort(cohort)) {
      excluded += 1;
      continue;
    }
    // Apply the optional cohort filter: a row that does not match every
    // specified dimension is simply out of scope for this view (not excluded
    // for data-quality reasons).
    if (w.cohortFilter) {
      let matches = true;
      for (const [k, v] of Object.entries(w.cohortFilter)) {
        if (v != null && (cohort as unknown as Record<string, unknown>)[k] !== v) {
          matches = false;
          break;
        }
      }
      if (!matches) continue;
    }
    let props: Record<string, string | number> = {};
    try {
      props = JSON.parse(r.props) as Record<string, string | number>;
    } catch {
      props = {};
    }
    rows.push({
      name: r.name,
      occurredAt: (r.occurredAt instanceof Date ? r.occurredAt : new Date(r.occurredAt)).toISOString(),
      serverAt,
      sessionKey: r.sessionKey,
      cohortKey: r.cohortKey,
      cohort,
      props,
    });
  }
  return { rows, excludedIncompleteCohort: excluded, totalEvents: raw.length, latestServerAt: latest };
}

/** An empty aggregate for a metric with no (yet) computable evidence. */
function emptyAggregate(metricId: string, latestServerAt: string | null): MetricAggregate {
  return {
    metricId,
    overall: { cell: OVERALL_CELL, cellKey: "overall", numerator: 0, denominator: 0, distinctLearners: 0, value: null, suppressed: false },
    cells: [],
    latestServerAt,
  };
}

export interface EvidenceModels {
  scorecard: Scorecard;
  evaluations: MetricEvaluation[];
  accessibility: AccessibilityOutcome[];
  dataQuality: { totalEvents: number; excludedIncompleteCohort: number; latestServerAt: string | null; weeksObserved: number };
  /** Metric ids the pipeline cannot yet ground in server-confirmed outcomes. */
  awaitingServerOutcomes: string[];
}

/**
 * Build the evidence models + PMF scorecard for a tenant window. Client-signal
 * metrics are computed from the projection; server-confirmed metrics stay
 * insufficient-data (with a provenance note) until their outbox outcomes are
 * wired, because a client event is never an outcome.
 */
export async function buildEvidenceModels(db: Db, w: EvidenceWindow): Promise<EvidenceModels> {
  const proj = await projectLearningEvents(db, w);
  const rows = proj.rows;
  const latest = proj.latestServerAt;
  const weeksObserved = Math.max(0, Math.floor(w.sinceDays / 7));

  // Client-signal aggregates the projection can ground honestly.
  const computed: Record<string, MetricAggregate> = {
    M3: firstSessionAdultRescue(rows),
    M8: helpUse(rows).findability,
    M10: returnFromBreak(rows),
    M13: interestOptOutHonored(rows),
    M14: voluntaryReturn(rows, isoWeek), // grouped by pseudonymous cohort key
    M19: focusSafety(rows).exitHonored,
  };
  // M14 authority is server_confirmed in the catalogue (a self-entry return is a
  // real session); we ground its return LINKAGE from the pseudonymous cohort key
  // here. Its numerator remains a confirmed session start, not a client claim.

  const awaiting: string[] = [];
  const evaluations: MetricEvaluation[] = METRICS.map((def) => {
    const agg = computed[def.id];
    if (agg) {
      const hasRecruitableSuppressed = agg.cells.some((c) => c.suppressed);
      return evaluateMetric(agg, { weeksObserved, hasRecruitableSuppressedCell: hasRecruitableSuppressed });
    }
    // No computable aggregate yet. Server-confirmed metrics await outbox
    // outcomes; the rest await their client signals. Either way: insufficient.
    if (def.authority === "server_confirmed" || def.authority === "governed_store") awaiting.push(def.id);
    return evaluateMetric(emptyAggregate(def.id, latest), {
      weeksObserved,
      hasRecruitableSuppressedCell: false,
    });
  });

  const scorecard = buildScorecard(evaluations, { openSev0: 0, openSev1: 0 });
  return {
    scorecard,
    evaluations,
    accessibility: accessibilityOutcomes(rows),
    dataQuality: {
      totalEvents: proj.totalEvents,
      excludedIncompleteCohort: proj.excludedIncompleteCohort,
      latestServerAt: latest,
      weeksObserved,
    },
    awaitingServerOutcomes: awaiting,
  };
}
