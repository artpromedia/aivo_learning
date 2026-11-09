/**
 * Deterministic Main Brain monitor rules (ADR 0011 §4, Phase 5).
 *
 * Pure, versioned classification of learner × subject × skill state.
 * Thresholds are subject-specific, grade-band aware, configuration-
 * controlled (AIVO_MONITOR_THRESHOLDS JSON), and stamped on every finding
 * via MONITOR_POLICY_VERSION so a threshold change is a visible policy
 * revision, not a silent behavior shift.
 *
 * The regression rule extends brain-svc's assess_skill_regression
 * (services/regression.py) with the Phase 5 requirements: enough distinct
 * sessions, a meaningful drop relative to uncertainty, no dominant
 * access-barrier explanation, and a hard guarantee that a single session
 * can never produce a regression classification.
 */

export const MONITOR_MODEL_VERSION = "main-brain-monitor-v1";
export const MONITOR_POLICY_VERSION = "monitor-policy-v1";

export type MonitorClassification =
  | "insufficient_evidence"
  | "not_assessed"
  | "progressing"
  | "mastered_with_support"
  | "mastered_independent"
  | "plateau"
  | "volatile"
  | "access_barrier"
  | "prerequisite_gap"
  | "sustained_regression"
  | "stale_evidence"
  | "rebaseline_due";

export interface MonitorThresholds {
  /** Minimum observations before any non-insufficient classification. */
  minObservations: number;
  /** Minimum DISTINCT sessions before regression/plateau may fire. */
  minSessions: number;
  /** Minimum relative drop (vs window max) for regression. */
  minRelDrop: number;
  /** Posterior at/above which a skill counts as mastered. */
  masteryThreshold: number;
  /** Window with < this much absolute movement counts as plateau. */
  plateauMaxMovement: number;
  /** Std-dev of recent posteriors above which the series is volatile. */
  volatilityStd: number;
  /** Days without evidence after which the subject state is stale. */
  staleEvidenceDays: number;
  /** Baseline age (days) that triggers rebaseline_due. */
  rebaselineDueDays: number;
  /** Fraction of window observations that are access-barrier-classified
   *  above which a barrier — not ability — explains poor performance. */
  accessBarrierDominance: number;
}

export const DEFAULT_THRESHOLDS: MonitorThresholds = {
  minObservations: 5,
  minSessions: 3,
  minRelDrop: 0.15,
  masteryThreshold: 0.8,
  plateauMaxMovement: 0.03,
  volatilityStd: 0.18,
  staleEvidenceDays: 21,
  rebaselineDueDays: 90,
  accessBarrierDominance: 0.4,
};

/** Per-subject / per-grade-band overrides, e.g.
 *  {"math":{"minRelDrop":0.12},"grade_band:K-2":{"staleEvidenceDays":14}} */
type ThresholdOverrides = Record<string, Partial<MonitorThresholds>>;

let cachedOverrides: ThresholdOverrides | null = null;
function overrides(): ThresholdOverrides {
  if (cachedOverrides) return cachedOverrides;
  try {
    cachedOverrides = JSON.parse(process.env.AIVO_MONITOR_THRESHOLDS ?? "{}");
  } catch {
    cachedOverrides = {};
  }
  return cachedOverrides!;
}
/** Test hook: reset the config cache. */
export function _resetThresholdOverrides(): void {
  cachedOverrides = null;
}

export function thresholdsFor(
  subjectKey: string,
  gradeBand?: string | null,
): MonitorThresholds {
  const o = overrides();
  return {
    ...DEFAULT_THRESHOLDS,
    ...(gradeBand ? (o[`grade_band:${gradeBand}`] ?? {}) : {}),
    ...(o[subjectKey] ?? {}),
  };
}

/**
 * Where a window's numbers came from: the knowledge-tracing model
 * (`learner_skill_mastery`), a baseline anchor seed in that table, or —
 * when the model has no real row for the skill — the per-session lesson
 * evidence (`adaptive_mastery_evidence`, see lesson-evidence-window.ts).
 * Provenance only: the rules and thresholds are identical for every source.
 */
export type MonitorEvidenceSource = "mastery_model" | "lesson_evidence" | "baseline_seed";

export interface SkillWindow {
  skillId: string;
  subjectKey: string;
  /** Latest posterior (0..1). */
  p: number;
  /** Total model observations. */
  nObs: number;
  independentObs: number;
  supportedObs: number;
  accessBarrierCount: number;
  /** Chronological recent posteriors (oldest → newest). */
  recentP: number[];
  /** rising | stable | declining (model-reported). */
  trend: string;
  /** Distinct lesson sessions contributing evidence in the window. */
  distinctSessions: number;
  /** Posterior credible width when the model reports one. */
  uncertainty?: number | null;
  /** Newest evidence timestamp for the skill. */
  lastEvidenceAt?: Date | null;
  /** True when the skill is a prerequisite (bridge) skill with low p. */
  prerequisiteGapSignal?: boolean;
  /** Unresolved evidence-quality flags (bad clocks, duplicate storms…). */
  dataQualityIssues?: string[];
  /** Provenance of the window (stamped on findings + checkpoints). */
  evidenceSource?: MonitorEvidenceSource;
  /** Lesson-evidence windows: sessions with ≥ 1 independent observation
   *  (0 ⇒ no independent estimate exists; `p` is then an inert input). */
  independentSessions?: number;
}

export interface RegressionAssessment {
  flag: boolean;
  reason:
    | "regression_detected"
    | "insufficient_observations"
    | "insufficient_sessions"
    | "trend_not_declining"
    | "below_threshold"
    | "within_uncertainty"
    | "access_barrier_dominant"
    | "data_quality";
  drop: number;
  rel: number;
  confidence: number;
}

/**
 * Sustained-regression rule. Mirrors brain-svc's assess_skill_regression
 * semantics (rel drop vs window max, confidence ramp) and adds:
 * distinct-session minimum (a single bad session NEVER fires), an
 * uncertainty gate, an access-barrier dominance gate, and a data-quality
 * gate.
 */
export function assessRegression(
  window: SkillWindow,
  t: MonitorThresholds,
): RegressionAssessment {
  const base = { drop: 0, rel: 0, confidence: 0 };
  if (window.dataQualityIssues && window.dataQualityIssues.length > 0) {
    return { flag: false, reason: "data_quality", ...base };
  }
  if (window.nObs < t.minObservations || window.recentP.length < 2) {
    return { flag: false, reason: "insufficient_observations", ...base };
  }
  if (window.distinctSessions < t.minSessions) {
    return { flag: false, reason: "insufficient_sessions", ...base };
  }
  if (window.trend !== "declining") {
    return { flag: false, reason: "trend_not_declining", ...base };
  }
  const totalWindowObs = Math.max(
    1,
    window.independentObs + window.supportedObs + window.accessBarrierCount,
  );
  if (window.accessBarrierCount / totalWindowObs >= t.accessBarrierDominance) {
    return { flag: false, reason: "access_barrier_dominant", ...base };
  }
  const peak = Math.max(...window.recentP);
  const drop = peak - window.p;
  const rel = peak > 0 ? drop / peak : 0;
  if (rel < t.minRelDrop) {
    return { flag: false, reason: "below_threshold", drop, rel, confidence: 0 };
  }
  // The drop must be meaningful relative to the posterior's own
  // uncertainty — a decline inside the credible interval is noise.
  const uncertainty = window.uncertainty ?? 0.1;
  if (drop <= uncertainty) {
    return { flag: false, reason: "within_uncertainty", drop, rel, confidence: 0 };
  }
  const confidence = Math.min(
    0.95,
    0.3 + 0.4 * Math.min(window.nObs / 6, 1) + 0.3 * Math.min(rel / 0.5, 1),
  );
  return { flag: true, reason: "regression_detected", drop, rel, confidence };
}

function stddev(xs: number[]): number {
  if (xs.length < 2) return 0;
  const mean = xs.reduce((a, b) => a + b, 0) / xs.length;
  return Math.sqrt(xs.reduce((a, b) => a + (b - mean) ** 2, 0) / (xs.length - 1));
}

export interface SkillClassification {
  type: MonitorClassification;
  confidence: number;
  detail: Record<string, unknown>;
}

/**
 * Classify one skill window. Order matters: data-sufficiency first, then
 * access-barrier (a barrier explanation beats an ability explanation),
 * then regression, then mastery/progress/plateau.
 */
export function classifySkill(
  window: SkillWindow,
  t: MonitorThresholds,
  now: Date = new Date(),
): SkillClassification {
  if (window.nObs === 0) {
    return { type: "not_assessed", confidence: 1, detail: {} };
  }
  const evidenceAgeDays = window.lastEvidenceAt
    ? (now.getTime() - window.lastEvidenceAt.getTime()) / 86_400_000
    : null;
  if (evidenceAgeDays != null && evidenceAgeDays > t.staleEvidenceDays) {
    return {
      type: "stale_evidence",
      confidence: 0.9,
      detail: { evidenceAgeDays: Math.round(evidenceAgeDays) },
    };
  }
  if (window.nObs < t.minObservations) {
    return {
      type: "insufficient_evidence",
      confidence: 0.9,
      detail: { nObs: window.nObs, required: t.minObservations },
    };
  }
  const totalWindowObs = Math.max(
    1,
    window.independentObs + window.supportedObs + window.accessBarrierCount,
  );
  if (window.accessBarrierCount / totalWindowObs >= t.accessBarrierDominance) {
    return {
      type: "access_barrier",
      confidence: Math.min(0.95, 0.5 + window.accessBarrierCount / totalWindowObs),
      detail: {
        accessBarrierCount: window.accessBarrierCount,
        windowObservations: totalWindowObs,
      },
    };
  }
  if (window.prerequisiteGapSignal) {
    return {
      type: "prerequisite_gap",
      confidence: 0.7,
      detail: { skillId: window.skillId },
    };
  }
  const regression = assessRegression(window, t);
  if (regression.flag) {
    return {
      type: "sustained_regression",
      confidence: regression.confidence,
      detail: {
        drop: regression.drop,
        rel: regression.rel,
        recentP: window.recentP,
        distinctSessions: window.distinctSessions,
      },
    };
  }
  const vol = stddev(window.recentP);
  if (vol >= t.volatilityStd) {
    return { type: "volatile", confidence: 0.6, detail: { stddev: vol } };
  }
  if (window.p >= t.masteryThreshold) {
    // Supported vs independent mastery MUST stay distinct: mastery counts
    // as independent only with recent unaided success.
    const independent =
      window.independentObs >= 2 && window.independentObs >= window.supportedObs;
    return {
      type: independent ? "mastered_independent" : "mastered_with_support",
      confidence: Math.min(0.95, window.p),
      detail: {
        p: window.p,
        independentObs: window.independentObs,
        supportedObs: window.supportedObs,
      },
    };
  }
  const movement =
    window.recentP.length >= 2
      ? Math.abs(window.recentP[window.recentP.length - 1] - window.recentP[0])
      : 0;
  if (
    window.recentP.length >= t.minSessions &&
    movement < t.plateauMaxMovement &&
    window.trend === "stable"
  ) {
    return {
      type: "plateau",
      confidence: 0.7,
      detail: { movement, windowLength: window.recentP.length },
    };
  }
  if (window.trend === "rising" || movement > 0) {
    return { type: "progressing", confidence: 0.7, detail: { movement, p: window.p } };
  }
  return { type: "insufficient_evidence", confidence: 0.5, detail: { p: window.p } };
}

/** Severity ladder for finding types. */
export function severityFor(type: MonitorClassification): "info" | "notice" | "warning" | "critical" {
  switch (type) {
    case "sustained_regression":
      return "critical";
    case "access_barrier":
    case "prerequisite_gap":
      return "warning";
    case "plateau":
    case "stale_evidence":
    case "rebaseline_due":
    case "volatile":
      return "notice";
    default:
      return "info";
  }
}

/**
 * Audience-specific explanations (Phase 14). Deterministic templates that
 * answer: what changed, compared with what, over what period, how much
 * evidence, independent or supported, barriers present, model/policy,
 * confidence — in plain language, without diagnosis, without causation
 * claims, and without rendering unavailable numbers as zero.
 */
export function buildExplanation(input: {
  type: MonitorClassification;
  subjectKey: string;
  skillId?: string | null;
  detail: Record<string, unknown>;
  confidence: number;
  windowDays: number;
  independentObs: number;
  supportedObs: number;
  accessBarrierCount: number;
}): Record<string, string> {
  const where = input.skillId
    ? `the ${input.skillId} skill in ${input.subjectKey}`
    : input.subjectKey;
  const evidenceLine =
    `${input.independentObs} independent and ${input.supportedObs} supported ` +
    `observations over the last ${input.windowDays} days`;
  const confidencePct = Math.round(input.confidence * 100);
  switch (input.type) {
    case "sustained_regression":
      return {
        parent:
          `AIVO has seen ${where} decline across several separate sessions — not just one ` +
          `hard day (${evidenceLine}). This is a pattern worth reviewing together; possible ` +
          `contributing factors are listed alongside, but AIVO cannot tell which, if any, ` +
          `is the cause. Confidence: ${confidencePct}%.`,
        teacher:
          `Sustained decline detected for ${where}: relative drop ` +
          `${Math.round(((input.detail.rel as number) ?? 0) * 100)}% vs the window peak across ` +
          `${String(input.detail.distinctSessions ?? "several")} distinct sessions (${evidenceLine}). ` +
          `No dominant access-barrier explanation was found. Confidence ${confidencePct}%.`,
        learner: `Let's take another look at ${input.subjectKey} together — practice makes progress.`,
        districtAggregate: "sustained_regression",
      };
    case "access_barrier":
      return {
        parent:
          `Recent misses in ${where} track with how answers had to be given, not with what ` +
          `your learner knows (${String(input.detail.accessBarrierCount ?? "several")} of the ` +
          `recent attempts hit an access barrier). AIVO has NOT lowered any ability estimate; ` +
          `it suggests adjusting how the material is presented.`,
        teacher:
          `Access-barrier pattern for ${where}: ${String(input.detail.accessBarrierCount ?? "?")} ` +
          `of ${String(input.detail.windowObservations ?? "?")} recent observations were ` +
          `barrier-classified. Mastery estimates were not downgraded; an access adjustment is proposed.`,
        learner: `We're going to make ${input.subjectKey} easier to interact with.`,
        districtAggregate: "access_barrier",
      };
    case "plateau":
      return {
        parent:
          `Progress in ${where} has been flat recently (movement under ` +
          `${Math.round(((input.detail.movement as number) ?? 0) * 100)}% across the window; ` +
          `${evidenceLine}). This often just means the approach needs a refresh.`,
        teacher: `Plateau in ${where}: ${evidenceLine}, movement ${String(input.detail.movement ?? "n/a")}.`,
        learner: `Time to try ${input.subjectKey} a fresh way.`,
        districtAggregate: "plateau",
      };
    case "mastered_independent":
      return {
        parent:
          `Your learner now handles ${where} on their own — ${evidenceLine}, with recent ` +
          `successes coming without extra support. Great milestone.`,
        teacher: `Independent mastery for ${where} (${evidenceLine}).`,
        learner: `You've mastered ${input.subjectKey} work on your own — amazing!`,
        districtAggregate: "independent_mastery",
      };
    case "mastered_with_support":
      return {
        parent:
          `Your learner succeeds at ${where} with support in place (${evidenceLine}). ` +
          `AIVO will keep fading support gradually — supported success is real progress.`,
        teacher:
          `Mastery with support for ${where} (${evidenceLine}). Independent demonstrations ` +
          `not yet sufficient; scaffold fading in progress.`,
        learner: `You're doing great in ${input.subjectKey} — next step: trying it solo.`,
        districtAggregate: "supported_mastery",
      };
    case "prerequisite_gap":
      return {
        parent:
          `A building-block skill under ${where} needs attention before the grade-level ` +
          `target will click. AIVO is weaving it into upcoming lessons.`,
        teacher: `Prerequisite gap flagged under ${where}; bridge instruction scheduled.`,
        learner: `We'll strengthen one quick building block for ${input.subjectKey}.`,
        districtAggregate: "prerequisite_gap",
      };
    case "stale_evidence":
      return {
        parent:
          `AIVO hasn't seen recent work in ${where} (${String(
            input.detail.evidenceAgeDays ?? "?",
          )} days), so its picture there is out of date rather than negative.`,
        teacher: `Evidence stale for ${where}: ${String(input.detail.evidenceAgeDays ?? "?")} days without observations.`,
        learner: `Let's visit ${input.subjectKey} again soon.`,
        districtAggregate: "stale_evidence",
      };
    case "rebaseline_due":
      return {
        parent: `It's been a while since the last baseline; a short check-in will keep lessons well matched.`,
        teacher: `Baseline age exceeds policy; rebaseline recommended.`,
        learner: `A quick check-in will make lessons fit you even better.`,
        districtAggregate: "rebaseline_due",
      };
    default:
      return {
        parent: `AIVO's current read on ${where}: ${input.type.replace(/_/g, " ")} (${evidenceLine}).`,
        teacher: `${where}: ${input.type} (${evidenceLine}, confidence ${confidencePct}%).`,
        learner: `Keep going in ${input.subjectKey} — every session counts.`,
        districtAggregate: input.type,
      };
  }
}
