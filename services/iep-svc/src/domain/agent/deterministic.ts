/**
 * Deterministic fallback (pure domain core).
 *
 * When ai-svc is unavailable (or a tenant's AI policy disables model turns),
 * the agent still answers: template summaries rendered from structured data
 * only, labeled `deterministic_fallback`, with every material line cited to
 * the record it came from. No generation, no interpretation, no invented
 * text — segments carry `verified`/`team` provenance exclusively, and modes
 * that REQUIRE generation (drafting) are refused honestly instead of faked.
 */

import type {
  AgentAnswerSegment,
  AgentMode,
  EvidenceRef,
  IepGoalMeasurementPlan,
  IepGoalObservation,
} from "@aivo/iep-contracts";
import type { GoalProgressStatus, ObservationChannel } from "@aivo/iep-contracts";
import type { ProgressComputation } from "../progress/compute.js";

/** Modes the fallback can serve from structured data alone. */
export const DETERMINISTIC_MODES: readonly AgentMode[] = [
  "learner_summary",
  "progress_review",
  "missing_evidence_review",
  "recommendation_review",
  "compliance_check",
  "migration_review",
] as const;

export function supportsDeterministic(mode: AgentMode): boolean {
  return (DETERMINISTIC_MODES as readonly string[]).includes(mode);
}

const STATUS_WORDING: Record<GoalProgressStatus, string> = {
  insufficient_data: "does not yet have enough data to evaluate",
  on_track: "is on track against its measurement plan",
  accelerating: "is progressing faster than its expected trajectory",
  monitor: "shows mixed signals and is marked for monitoring",
  below_expected: "is below its expected trajectory",
  regressing: "shows regression against its measurement plan",
  mastered: "has met its mastery criterion",
  maintaining: "is maintaining a previously mastered level",
  access_barrier: "cannot be interpreted because access barriers were recorded",
  measurement_plan_invalid: "cannot be computed because its measurement plan is invalid",
};

export interface GoalFacts {
  goalId: string;
  statement: string;
  plan: IepGoalMeasurementPlan;
  computation: ProgressComputation;
  /** Refs to the observation rows backing the computation. */
  evidence: EvidenceRef[];
}

function channelLine(
  computation: ProgressComputation,
  channel: ObservationChannel,
  unit: string,
): string | null {
  const level = computation.currentLevel[channel];
  if (!level) return null;
  const label = channel === "independent" ? "Independent" : "Supported";
  return `${label}: ${level.value} ${unit} (as of ${level.asOf.slice(0, 10)})`;
}

/**
 * Per-goal progress summary from computed structured data. Every segment
 * cites the observations behind it; channels are reported separately and
 * never merged.
 */
export function progressReviewSegments(goals: GoalFacts[]): AgentAnswerSegment[] {
  const segments: AgentAnswerSegment[] = [];
  for (const g of goals) {
    const { computation, plan } = g;
    const lines = [
      `Goal "${g.statement}" ${STATUS_WORDING[computation.status]}.`,
      channelLine(computation, "independent", plan.unit),
      channelLine(computation, "supported", plan.unit),
      computation.expectedValueNow !== undefined
        ? `Expected level now per the team's plan: ${computation.expectedValueNow} ${plan.unit}.`
        : null,
      `${computation.sufficiency}`,
    ].filter((l): l is string => l !== null);
    segments.push({
      text: lines.join(" "),
      label: "verified",
      cites: g.evidence,
      material: true,
    });
    if (computation.excludedObservationIds.length > 0) {
      segments.push({
        text: `${computation.excludedObservationIds.length} observation(s) are excluded from this computation; each remains visible with its exclusion reason.`,
        label: "verified",
        cites: g.evidence,
        material: false,
      });
    }
  }
  if (segments.length === 0) {
    segments.push({
      text: "No goals with approved measurement plans were found for this learner and version.",
      label: "verified",
      cites: [],
      material: false,
    });
  }
  return segments;
}

export interface MissingEvidenceFact {
  requirement: string;
  state: "missing" | "stale" | "waived" | "conflicting";
  responsibleRole?: string;
  detail?: string;
  evidence: EvidenceRef[];
}

export function missingEvidenceSegments(facts: MissingEvidenceFact[]): AgentAnswerSegment[] {
  if (facts.length === 0) {
    return [
      {
        text: "Every required evidence source for this learner is present and current.",
        label: "verified",
        cites: [],
        material: false,
      },
    ];
  }
  return facts.map((f) => ({
    text:
      `${f.requirement} is ${f.state}` +
      (f.responsibleRole ? ` (responsible: ${f.responsibleRole})` : "") +
      (f.detail ? ` — ${f.detail}` : "") +
      ".",
    label: "verified" as const,
    cites: f.evidence,
    material: true,
  }));
}

/**
 * Observation-level detail table rows (used by the fallback when a caller
 * asks for the raw record behind a goal).
 */
export function observationSegments(
  plan: IepGoalMeasurementPlan,
  observations: IepGoalObservation[],
): AgentAnswerSegment[] {
  return observations.map((o) => ({
    text:
      // A null raw is an explicit unknown — say so instead of printing a value.
      `${o.observedAt.slice(0, 10)} · ${o.channel} · ${o.value.raw != null ? `${o.value.raw} ${plan.unit}` : "value not reported"}` +
      (o.excluded ? ` · excluded: ${o.excluded.reason}` : "") +
      (o.accessBarriers.length ? ` · access barriers: ${o.accessBarriers.join(", ")}` : ""),
    label: "verified" as const,
    cites: [{ evidenceId: o.id, kind: "goal_observation" as const }],
    material: true,
  }));
}

/** Honest refusal text for modes the fallback cannot serve. */
export function unsupportedModeText(mode: AgentMode): string {
  return (
    `The AI drafting service is unavailable, and "${mode}" requires generation, ` +
    `so no draft can be produced right now. Reading the record, progress review, ` +
    `and evidence review remain available. This state is shown truthfully — ` +
    `nothing here is AI-generated.`
  );
}
