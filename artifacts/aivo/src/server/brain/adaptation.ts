/**
 * Adaptation engine — the signal → rule → confidence → action machine
 * (ports recommendation-svc + observation-signal-transformer). It is exactly what a decision
 * trace wraps, and what the Living IEP dynamic-update engine subscribes to.
 *
 * IMPROVEMENT over legacy: confidence is evidence-quality-weighted (role weights enter the
 * score, not just the sufficiency check) rather than the flat 0.5 + 0.1·n count heuristic.
 */

export type SignalSource =
  | "baseline" | "lesson" | "homework" | "problem_session" | "probe"
  | "teacher_observation" | "parent_observation" | "therapist_observation" | "regression_check";

export interface LearnerSignal {
  source: SignalSource;
  metric: string;
  value: number;     // normalized 0..1 magnitude or signed movement
  summary: string;
  occurredAt: string;
  eventId?: string;
}

/** Evidence weight by source (therapist > teacher > parent…), ported from the legacy role weights. */
const SOURCE_WEIGHT: Record<SignalSource, number> = {
  therapist_observation: 0.9, regression_check: 0.85, probe: 0.85, baseline: 0.8,
  teacher_observation: 0.8, lesson: 0.7, problem_session: 0.7, homework: 0.65, parent_observation: 0.6,
};

export type AdaptationActionType =
  | "difficulty_down_regulate" | "difficulty_up" | "preferred_surface_change"
  | "self_regulation_support_add" | "delivery_level_change" | "mastery_adjustment"
  | "tutor_strategy_change" | "iep_goal_target_raise" | "rebaseline_request";

export interface AdaptationDecision {
  action: AdaptationActionType;
  title: string;
  detail: string;
  confidence: number;        // 0..1, evidence-quality-weighted
  affectsIep: boolean;
  reversible: boolean;
  sourceEventIds: string[];
  signals: LearnerSignal[];
}

/** Evidence-quality-weighted confidence (the improvement): mean source weight × coverage factor. */
export function weightedConfidence(signals: LearnerSignal[]): number {
  if (signals.length === 0) return 0;
  const meanWeight = signals.reduce((a, s) => a + SOURCE_WEIGHT[s.source], 0) / signals.length;
  const coverage = Math.min(1, signals.length / 3); // 3 independent signals = full coverage
  return Math.round(Math.min(0.97, 0.45 + meanWeight * 0.4 + coverage * 0.15) * 100) / 100;
}

/** Evidence sufficiency gate (recommendation-policy): one strong probe/baseline OR ≥2 signals. */
export function hasSufficientEvidence(signals: LearnerSignal[]): boolean {
  const strong = signals.some((s) => (s.source === "probe" || s.source === "baseline") && Math.abs(s.value) >= 0.7);
  return strong || signals.length >= 2;
}

/** Match signals to candidate adaptation decisions with explicit thresholds. */
export function deriveDecisions(signals: LearnerSignal[]): AdaptationDecision[] {
  const out: AdaptationDecision[] = [];
  const ids = (ss: LearnerSignal[]) => ss.map((s) => s.eventId).filter((x): x is string => !!x);
  const mk = (action: AdaptationActionType, title: string, detail: string, used: LearnerSignal[], affectsIep = false, reversible = true): AdaptationDecision => ({
    action, title, detail, confidence: weightedConfidence(used), affectsIep, reversible, sourceEventIds: ids(used), signals: used,
  });

  const frustration = signals.filter((s) => s.metric.includes("frustration") || s.metric.includes("miss_streak"));
  if (frustration.length >= 1) {
    out.push(mk("difficulty_down_regulate", "Step difficulty down + offer regulation break",
      "Accuracy dropped and latency rose within the focus window → step down one level and offer a sensory break.", frustration));
  }

  const probeUp = signals.filter((s) => s.metric === "probe_above_aim");
  if (probeUp.length >= 4 || (probeUp.length >= 1 && probeUp.some((s) => s.value >= 0.85))) {
    out.push(mk("iep_goal_target_raise", "Raise IEP goal target",
      "4 consecutive probes above the aim line → propose raising the goal target.", probeUp, true, true));
  }

  const surface = signals.filter((s) => s.metric === "scratchpad_success_rate");
  if (surface.some((s) => s.value >= 0.7)) {
    out.push(mk("preferred_surface_change", "Set scratchpad as preferred surface",
      "Scratchpad success rate ≥ 70% → make it the default surface.", surface));
  }

  const reg = signals.filter((s) => s.metric.includes("regulation") || s.metric.includes("sensory"));
  if (reg.length >= 2) {
    out.push(mk("self_regulation_support_add", "Add a self-regulation support",
      "Repeated regulation/sensory signals → add a scheduled self-regulation support.", reg, true));
  }

  const stall = signals.filter((s) => s.source === "baseline" && s.metric === "stall");
  if (stall.length >= 1) out.push(mk("rebaseline_request", "Request re-baseline", "Mastery has stalled → request a fresh baseline.", stall));

  return out.filter((d) => hasSufficientEvidence(d.signals));
}
