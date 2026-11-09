/**
 * AIVO Evidence Program — operator dashboard view model (EVIDENCE E1 boards).
 *
 * A PURE projection of the evidence models into a render-ready view model. It
 * carries, as DATA, every property the launch dashboards must show honestly:
 *
 *  - EXACT metric definitions (numerator / denominator / exclusions / threshold
 *    / owner / corrective action), straight from the catalogue;
 *  - the applied cohort filter, echoed back;
 *  - sample-size warnings (suppressed cells, insufficient-data, excluded events);
 *  - privacy suppression (the k floor is part of provenance; values are the
 *    package's suppression token, never a fabricated number);
 *  - data freshness (server read time vs generated-at, never conflated);
 *  - missing-data states (insufficient-data, awaiting server outcomes);
 *  - source provenance (which plane, k, retention);
 *  - release SHA / build filters;
 *  - NO fabricated defaults: an undetermined value is null, never 0 or green.
 *
 * The page renders this object; it invents nothing of its own.
 */
import {
  K_ANONYMITY_MIN,
  METRICS,
  SUPPRESSED_TOKEN,
  metricById,
  type MetricEvaluation,
  type MetricStatus,
  type Scorecard,
} from "@aivo/learning-analytics";
import type { EvidenceModels } from "./learningModels";

export interface MetricRowVM {
  id: string;
  title: string;
  gate: string;
  authority: string;
  status: MetricStatus;
  /** The overall value, or null (never a fabricated 0). */
  value: number | null;
  /** Exact definition, verbatim from the catalogue. */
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
  /** The reason this row is not green, if it isn't. */
  note: string | null;
}

export interface EvidenceDashboardVM {
  release: { gitSha: string | null; buildNumber: string | null };
  /** When the server assembled this view (never conflated with source time). */
  generatedAt: string;
  /** Latest server-receive time across the evidence (data freshness). */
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
    /** True when a sample-size warning should show (insufficient weeks or excluded events). */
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
      sampleSizeWarning:
        models.dataQuality.weeksObserved < 4 || models.dataQuality.excludedIncompleteCohort > 0,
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

/** The suppression token, re-exported for the renderer. */
export { SUPPRESSED_TOKEN };
