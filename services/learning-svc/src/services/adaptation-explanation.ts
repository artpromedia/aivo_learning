/**
 * Maps the persisted adaptation record of a lesson session — the
 * adaptive_next_action_decisions row, its adaptive_explainability_events, and
 * the adaptive_lesson_plans row — into the shared AdaptationExplanation
 * contract (@aivo/aivo-intelligence-contracts explanation.ts).
 *
 * Honesty rules applied here:
 * - Reason codes are emitted ONLY when the persisted data supports them; the
 *   free-string legacy codes are mapped, never invented.
 * - Pins come from the decision row; NULL stays null (truthfully unknown).
 * - Freshness derives from real evidence timestamps (aging after 6 weeks,
 *   insufficient when no evidence exists), mirroring the EVIDENCE_STALE /
 *   EVIDENCE_LOW design semantics.
 * - Confidence is a text label; numeric confidences never reach learners.
 */
import {
  validateAdaptationExplanation,
  type AdaptationExplanation,
  type EvidenceFreshness,
  type ExplanationConfidenceLabel,
  type ExplanationReasonCode,
} from "@aivo/aivo-intelligence-contracts";

/** Six weeks, the design's "evidence too old" threshold. */
const STALE_MS = 42 * 24 * 60 * 60 * 1000;

export interface DecisionRowLike {
  id: string;
  learnerId: string;
  lessonSessionId: string;
  selectionReasonCodes: string[];
  usedNearestBandFallback: boolean;
  selectedSkillId: string | null;
  sequencerVersion: string;
  plannerVersion: string;
  profileRevisionId: string | null;
  accessPlanVersion: string | null;
  gradeTarget: string;
  decidedAt: Date | string;
}

export interface ExplainabilityEventLike {
  decision: string;
  reason: string;
  evidenceSources: { source?: string; detail?: string; at?: string }[];
  confidence: number;
  learnerFacingSummary: string;
  parentFacingSummary: string;
  createdAt: Date | string;
}

export interface PlanRowLike {
  targetStandard: { standardCode?: string; lessonObjective?: string } | null;
  adaptationsApplied: string[];
  curriculumVersion?: string | null;
}

const toIso = (d: Date | string): string => (d instanceof Date ? d.toISOString() : d);

function freshnessOf(events: ExplainabilityEventLike[], now: Date): { freshness: EvidenceFreshness; staleCount: number } {
  const stamps: number[] = [];
  for (const e of events) {
    for (const s of e.evidenceSources ?? []) {
      if (s.at) {
        const t = Date.parse(s.at);
        if (Number.isFinite(t)) stamps.push(t);
      }
    }
  }
  if (stamps.length === 0) return { freshness: "insufficient", staleCount: 0 };
  const stale = stamps.filter((t) => now.getTime() - t > STALE_MS).length;
  return { freshness: stale > 0 ? "aging" : "fresh", staleCount: stale };
}

function confidenceLabel(events: ExplainabilityEventLike[]): ExplanationConfidenceLabel {
  const max = events.reduce((m, e) => Math.max(m, e.confidence ?? 0), 0);
  if (max >= 0.75) return "high_confidence";
  if (max >= 0.4) return "early_signal";
  return "needs_more_evidence";
}

/**
 * Build the contract record. Returns null when no decision row exists for the
 * session — an honest absence, never a fabricated explanation.
 */
export function buildAdaptationExplanation(args: {
  decision: DecisionRowLike | null;
  events: ExplainabilityEventLike[];
  plan: PlanRowLike | null;
  now?: Date;
}): AdaptationExplanation | null {
  const { decision, events, plan } = args;
  const now = args.now ?? new Date();
  if (!decision) return null;

  const codes = new Set<ExplanationReasonCode>();
  const legacy = decision.selectionReasonCodes ?? [];

  if (legacy.includes("no-eligible-skill")) codes.add("CURRICULUM_ASSIGN");
  if (decision.usedNearestBandFallback) codes.add("PREREQ_BRIDGE");
  if (events.some((e) => e.decision === "prerequisite bridge added")) codes.add("PREREQ_BRIDGE");
  if (decision.selectedSkillId && !decision.usedNearestBandFallback && !legacy.includes("no-eligible-skill")) {
    codes.add("MASTERY_GAP");
  }
  if ((plan?.adaptationsApplied?.length ?? 0) > 0 && decision.accessPlanVersion) codes.add("ACCOM_APPROVED");

  const { freshness } = freshnessOf(events, now);
  if (freshness === "aging") codes.add("EVIDENCE_STALE");
  if (freshness === "insufficient") codes.add("EVIDENCE_LOW");
  if (codes.size === 0) codes.add("CURRICULUM_ASSIGN");

  const confidence = confidenceLabel(events);

  const learnerSummary =
    events.map((e) => e.learnerFacingSummary).find((s) => s && s.trim().length > 0) ??
    "This lesson was picked to fit what you're ready for next.";
  const adultParts = events.map((e) => e.parentFacingSummary).filter((s) => s && s.trim().length > 0);
  const adultSummary =
    adultParts.length > 0
      ? adultParts.join(" ")
      : "The engine selected this lesson from the approved curriculum sequence for this learner.";

  const uncertainty =
    confidence === "high_confidence"
      ? null
      : freshness === "insufficient"
        ? "Not enough recent evidence exists for this skill yet, so the plan is exploratory and will firm up as real results come in."
        : "This decision rests on limited or older evidence, so the estimate can move quickly as new results arrive.";

  const explanation: AdaptationExplanation = {
    decisionId: decision.id,
    learnerId: decision.learnerId,
    sessionId: decision.lessonSessionId,
    decisionType: "lesson_selection",
    reasonCodes: [...codes],
    learnerSafeExplanation: learnerSummary,
    adultExplanation: adultSummary,
    evidenceRefs: events.flatMap((e) => (e.evidenceSources ?? []).map((s) => `${s.source ?? "evidence"}:${s.detail ?? ""}`)),
    // The decision walk runs over independent mastery evidence; helped work
    // never raises difficulty. Supported evidence appears only when a
    // prerequisite bridge cites in-lesson (helped) work.
    evidenceChannels: codes.has("PREREQ_BRIDGE") ? ["independent", "supported"] : ["independent"],
    curriculumTarget: plan?.targetStandard?.standardCode ?? null,
    accessPlan: decision.accessPlanVersion,
    masteryOutcome: plan?.targetStandard?.lessonObjective ?? null,
    confidence,
    uncertainty,
    freshness,
    profileRevision: decision.profileRevisionId,
    curriculumVersion: plan?.curriculumVersion ?? null,
    modelVersion: `${decision.sequencerVersion}+${decision.plannerVersion}`,
    fallbackReason: null,
    createdAt: toIso(decision.decidedAt),
  };

  const problems = validateAdaptationExplanation(explanation);
  if (problems.length > 0) {
    // A record that fails its own contract must not be served as truth.
    throw new Error(`adaptation explanation failed contract validation: ${problems.join("; ")}`);
  }
  return explanation;
}

/** The fields of the record a learner's own read keeps: identity, closed vocabularies and the learner-safe sentence. */
export type LearnerAdaptationExplanation = Pick<
  AdaptationExplanation,
  | "decisionId"
  | "learnerId"
  | "sessionId"
  | "decisionType"
  | "reasonCodes"
  | "learnerSafeExplanation"
  | "confidence"
  | "uncertainty"
  | "freshness"
  | "createdAt"
>;

/**
 * The learner register of the record (IX03): what the child's own lesson
 * reads (web WhyLessonPanel / WhyLessonChip, mobile WhyLessonChip render
 * `learnerSafeExplanation` alone). The adult copy and the evidence refs are
 * built from the planner's explainability events, which name the delivery
 * level, the enrolled grade, the break preview band and a grade-gap
 * sentence; the curriculum target, mastery outcome and pins are adult
 * provenance. None of them reaches the child.
 */
export function learnerAdaptationExplanation(explanation: AdaptationExplanation): LearnerAdaptationExplanation {
  return {
    decisionId: explanation.decisionId,
    learnerId: explanation.learnerId,
    sessionId: explanation.sessionId,
    decisionType: explanation.decisionType,
    reasonCodes: explanation.reasonCodes,
    learnerSafeExplanation: explanation.learnerSafeExplanation,
    confidence: explanation.confidence,
    uncertainty: explanation.uncertainty,
    freshness: explanation.freshness,
    createdAt: explanation.createdAt,
  };
}
