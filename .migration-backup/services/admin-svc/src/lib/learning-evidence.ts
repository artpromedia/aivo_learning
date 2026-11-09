/**
 * Platform-scoped learner evidence (redesign B1).
 *
 * A server-side port of apps/web's EVIDENCE E1 pipeline
 * (apps/web/src/server/services/analytics/learningModels.ts +
 * evidenceDashboard.ts) so platform-admin can read the board through
 * admin-svc instead of the district console. The wire result is the SAME
 * `EvidenceDashboardVM` shape; tests/platform-learning-evidence.test.ts runs
 * both implementations over identical rows and asserts deep equality, so
 * the two cannot drift silently. If apps/web changes its model, that test
 * fails and this file follows in the same change.
 *
 * Everything here is PURE: the route reads raw rows from the web database
 * (lib/web-learner-evidence.ts) and hands them in. Privacy properties carried
 * over unchanged:
 *   - the projection keeps the pseudonymous session key and cohort key,
 *     never the learner id, and the VM carries aggregates only;
 *   - k-threshold suppression is applied inside @aivo/learning-analytics;
 *   - server-confirmed metrics stay insufficient-data until their outbox
 *     outcomes are wired: a client event is never an outcome.
 */
import {
  K_ANONYMITY_MIN,
  METRICS,
  OVERALL_CELL,
  accessibilityOutcomes,
  buildScorecard,
  evaluateMetric,
  firstSessionAdultRescue,
  focusSafety,
  helpUse,
  interestOptOutHonored,
  isValidCohort,
  metricById,
  returnFromBreak,
  voluntaryReturn,
  type AccessibilityOutcome,
  type CohortDimensions,
  type LearningEventRow,
  type MetricAggregate,
  type MetricEvaluation,
  type MetricStatus,
  type Scorecard,
} from "@aivo/learning-analytics";

/** Cohort dimensions the query accepts as filters (same set as web). */
export const EVIDENCE_COHORT_KEYS = [
  "ageBand",
  "profile",
  "inputMethod",
  "locale",
  "deviceClass",
  "context",
] as const;

export const EVIDENCE_DEFAULT_DAYS = 42;
export const EVIDENCE_MAX_DAYS = 400;

/** One raw row as read from web_learner_events ⟕ learning_cohort_keys. */
export interface RawLearnerEventRow {
  name: string;
  occurredAt: Date | string;
  createdAt: Date | string;
  props: string;
  sessionKey: string | null;
  ageBand: string | null;
  profile: string | null;
  inputMethod: string | null;
  reportLocale: string | null;
  deviceClass: string | null;
  context: string | null;
  cohortKey: string | null;
}

export interface EvidenceProjection {
  rows: LearningEventRow[];
  excludedIncompleteCohort: number;
  totalEvents: number;
  latestServerAt: string | null;
}

export interface EvidenceModels {
  scorecard: Scorecard;
  evaluations: MetricEvaluation[];
  accessibility: AccessibilityOutcome[];
  dataQuality: {
    totalEvents: number;
    excludedIncompleteCohort: number;
    latestServerAt: string | null;
    weeksObserved: number;
  };
  awaitingServerOutcomes: string[];
}

/** ISO week bucket "YYYY-Www" for retention linkage (identical to web). */
export function isoWeek(iso: string): string {
  const d = new Date(iso);
  const target = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  const dayNum = (target.getUTCDay() + 6) % 7;
  target.setUTCDate(target.getUTCDate() - dayNum + 3);
  const firstThursday = new Date(Date.UTC(target.getUTCFullYear(), 0, 4));
  const week =
    1 +
    Math.round(
      ((target.getTime() - firstThursday.getTime()) / 86_400_000 - 3 + ((firstThursday.getUTCDay() + 6) % 7)) / 7,
    );
  return `${target.getUTCFullYear()}-W${String(week).padStart(2, "0")}`;
}

const toIso = (v: Date | string): string => (v instanceof Date ? v : new Date(v)).toISOString();

/**
 * Project raw rows into identity-free analytics rows. Rows without a session
 * key, a cohort key or a complete cohort are counted as excluded (an honest
 * data-quality signal); rows outside an optional cohort filter are simply
 * out of scope.
 */
export function projectRawLearnerEvents(
  raw: readonly RawLearnerEventRow[],
  cohortFilter?: Partial<CohortDimensions>,
): EvidenceProjection {
  const rows: LearningEventRow[] = [];
  let excluded = 0;
  let latest: string | null = null;
  for (const r of raw) {
    const serverAt = toIso(r.createdAt);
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
    if (cohortFilter) {
      let matches = true;
      for (const [k, v] of Object.entries(cohortFilter)) {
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
      occurredAt: toIso(r.occurredAt),
      serverAt,
      sessionKey: r.sessionKey,
      cohortKey: r.cohortKey,
      cohort,
      props,
    });
  }
  return { rows, excludedIncompleteCohort: excluded, totalEvents: raw.length, latestServerAt: latest };
}

function emptyAggregate(metricId: string, latestServerAt: string | null): MetricAggregate {
  return {
    metricId,
    overall: {
      cell: OVERALL_CELL,
      cellKey: "overall",
      numerator: 0,
      denominator: 0,
      distinctLearners: 0,
      value: null,
      suppressed: false,
    },
    cells: [],
    latestServerAt,
  };
}

/** Evidence models + PMF scorecard over a projection (identical rules to web). */
export function buildEvidenceModelsFromProjection(proj: EvidenceProjection, sinceDays: number): EvidenceModels {
  const rows = proj.rows;
  const latest = proj.latestServerAt;
  const weeksObserved = Math.max(0, Math.floor(sinceDays / 7));

  const computed: Record<string, MetricAggregate> = {
    M3: firstSessionAdultRescue(rows),
    M8: helpUse(rows).findability,
    M10: returnFromBreak(rows),
    M13: interestOptOutHonored(rows),
    M14: voluntaryReturn(rows, isoWeek),
    M19: focusSafety(rows).exitHonored,
  };

  const awaiting: string[] = [];
  const evaluations: MetricEvaluation[] = METRICS.map((def) => {
    const agg = computed[def.id];
    if (agg) {
      const hasRecruitableSuppressed = agg.cells.some((c) => c.suppressed);
      return evaluateMetric(agg, { weeksObserved, hasRecruitableSuppressedCell: hasRecruitableSuppressed });
    }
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

// ── View model (wire shape: EvidenceDashboardVM, unchanged from web) ───────

export interface MetricRowVM {
  id: string;
  title: string;
  gate: string;
  authority: string;
  status: MetricStatus;
  value: number | null;
  definition: {
    numerator: string;
    denominator: string;
    exclusions: string[];
    threshold: string;
    owner: string;
    correctiveAction: string;
    evidenceChannelSplit: boolean;
    minEvidenceWeeks: number;
  };
  weakestCell: string | null;
  note: string | null;
}

export interface EvidenceDashboardVM {
  release: { gitSha: string | null; buildNumber: string | null };
  generatedAt: string;
  sourceAsOf: string | null;
  cohortFilter: Record<string, string> | null;
  scorecard: {
    overall: MetricStatus;
    verdict: Scorecard["verdict"];
    openSev0: number;
    openSev1: number;
    gates: { gate: string; status: MetricStatus; metricIds: string[] }[];
  };
  metrics: MetricRowVM[];
  accessibility: {
    sha: string | null;
    requiredCombos: number;
    satisfiedCombos: number;
    complete: boolean;
    unsatisfied: { config: string; surface: string; status: string }[];
  };
  dataQuality: {
    totalEvents: number;
    excludedIncompleteCohort: number;
    weeksObserved: number;
    sampleSizeWarning: boolean;
  };
  awaitingServerOutcomes: string[];
  provenance: {
    source: string;
    kAnonymity: number;
    retentionDays: number;
    note: string;
  };
}

function statusNote(ev: MetricEvaluation): string | null {
  if (ev.status === "green") return null;
  if (ev.status === "insufficient-data") {
    return ev.hasRecruitableSuppressedCell
      ? "insufficient data: a recruitable cohort cell is below the privacy threshold"
      : ev.weeksObserved < metricById(ev.metricId).minEvidenceWeeks
        ? `insufficient data: needs >= ${metricById(ev.metricId).minEvidenceWeeks} weeks (have ${ev.weeksObserved})`
        : "insufficient data: no determinable value";
  }
  if (ev.weakestCell) return `weakest cohort cell below threshold: ${ev.weakestCell}`;
  return ev.status === "red" ? "below threshold" : "below threshold (non-blocking)";
}

export interface DashboardInputs {
  models: EvidenceModels;
  accessibility: {
    sha: string;
    total: number;
    satisfied: number;
    complete: boolean;
    unsatisfied: { config: string; surface: string; status: string }[];
  };
  release: { gitSha: string | null; buildNumber: string | null };
  cohortFilter?: Record<string, string> | null;
  generatedAtIso: string;
}

export function buildEvidenceDashboardViewModel(input: DashboardInputs): EvidenceDashboardVM {
  const { models, accessibility, release, generatedAtIso } = input;
  const byId = new Map(models.evaluations.map((e) => [e.metricId, e]));

  const metrics: MetricRowVM[] = METRICS.map((def) => {
    const ev = byId.get(def.id)!;
    return {
      id: def.id,
      title: def.title,
      gate: def.gate,
      authority: def.authority,
      status: ev.status,
      value: ev.value,
      definition: {
        numerator: def.numerator,
        denominator: def.denominator,
        exclusions: [...def.exclusions],
        threshold: def.threshold.note,
        owner: def.owner,
        correctiveAction: def.correctiveAction,
        evidenceChannelSplit: def.evidenceChannelSplit,
        minEvidenceWeeks: def.minEvidenceWeeks,
      },
      weakestCell: ev.weakestCell,
      note: statusNote(ev),
    };
  });

  return {
    release,
    generatedAt: generatedAtIso,
    sourceAsOf: models.dataQuality.latestServerAt,
    cohortFilter: input.cohortFilter ?? null,
    scorecard: {
      overall: models.scorecard.overall,
      verdict: models.scorecard.verdict,
      openSev0: models.scorecard.openSev0,
      openSev1: models.scorecard.openSev1,
      gates: models.scorecard.gates.map((g) => ({
        gate: g.gate,
        status: g.status,
        metricIds: g.metrics.map((m) => m.metricId),
      })),
    },
    metrics,
    accessibility: {
      sha: accessibility.sha,
      requiredCombos: accessibility.total,
      satisfiedCombos: accessibility.satisfied,
      complete: accessibility.complete,
      unsatisfied: accessibility.unsatisfied,
    },
    dataQuality: {
      totalEvents: models.dataQuality.totalEvents,
      excludedIncompleteCohort: models.dataQuality.excludedIncompleteCohort,
      weeksObserved: models.dataQuality.weeksObserved,
      sampleSizeWarning: models.dataQuality.weeksObserved < 4 || models.dataQuality.excludedIncompleteCohort > 0,
    },
    awaitingServerOutcomes: models.awaitingServerOutcomes,
    provenance: {
      source: "learner-analytics (pseudonymous, first-party)",
      kAnonymity: K_ANONYMITY_MIN,
      retentionDays: 180,
      note: "Aggregates only; cells below k are suppressed at the query layer; server-confirmed outcomes remain authoritative.",
    },
  };
}
