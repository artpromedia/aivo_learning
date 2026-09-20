/**
 * TutorOutcomeUpdater (14-Tutor Agentic Completeness, Prompt 0A §C).
 *
 * Post-session composition of the `TutorOutcomeRecordV1`: skill-node and
 * misconception-level evidence, supported vs independent channels kept
 * separate at capture time, modality effectiveness, supports used, the
 * anchored retention schedule, and human-gated adult recommendations.
 *
 * The updater NEVER writes mastery. It aggregates what the deterministic
 * scorers and the guarded evidence ledger already recorded, keyed to the
 * plan's segments, and validates the bundle against the frozen contract
 * before anything persists. Mastery movement continues to flow only
 * through the approved scoring path — an outcome record explains it, it
 * never causes it.
 */
import { randomUUID } from "node:crypto";
import {
  validateTutorOutcomeRecordV1,
  transferSatisfiesMastery,
  type TutorEvidenceChannel,
  type TutorLearningPlanV2,
  type TutorMasteryEvidence,
  type TutorMisconceptionEvidence,
  type TutorModalityEffectiveness,
  type TutorOutcomeRecordV1,
  type TutorPlanSegment,
  type TutorTransferEvidence,
} from "@aivo/aivo-intelligence-contracts";

/** Where an observation's verdict came from — the honest origin label. */
export type SegmentObservationOrigin = "deterministic_scorer" | "adult_observation";

/** One scored observation attributed to a plan segment. */
export interface SegmentObservationInput {
  segmentId: string;
  /**
   * F13: `deterministic_scorer` REQUIRES `receiptId` — the server scoring
   * receipt (or lesson-shell event) the route resolved the verdict from.
   * `adult_observation` is an adult's unscored report; it lands in the
   * supported channel and never certifies independent mastery.
   */
  origin: SegmentObservationOrigin;
  /** Server receipt/event id backing a deterministic_scorer verdict. */
  receiptId?: string;
  /** Correct under the deterministic scorer (server-derived, never client). */
  isCorrect: boolean;
  /** Hints/scaffolds consumed on this observation. */
  hintsUsed?: number;
  scaffoldsUsed?: number;
  /** The response method the learner actually used, when known. */
  responseMethod?: string;
  /** Deterministic score in [0,1] when the scorer produced one. */
  score?: number;
  observationDigest: string;
  observedAt: string;
}

/** A misconception signal recorded during the session. */
export interface MisconceptionObservationInput {
  misconceptionId: string;
  /** Error-source class from the tutor's taxonomy entry. */
  misconceptionClass?: TutorMisconceptionEvidence["misconceptionClass"];
  skillId: string;
  segmentId?: string;
  /** Honest origin: a bare model hypothesis is clamped to `suspected`. */
  origin: SegmentObservationOrigin | "model_hypothesis";
  observationDigest: string;
  confidence: number;
  status: "suspected" | "confirmed" | "remediated" | "ruled_out";
  observedAt: string;
}

export interface OutcomeUpdaterInput {
  plan: TutorLearningPlanV2;
  sessionId: string;
  observations: SegmentObservationInput[];
  misconceptions: MisconceptionObservationInput[];
  /** Supports the session actually rendered (adaptation kinds + scaffolds). */
  supportsUsed: string[];
  /** Clock override for tests. */
  now?: () => Date;
  /** Id factory override for tests. */
  idFactory?: () => string;
}

export class OutcomeError extends Error {
  constructor(
    message: string,
    public readonly issues: Array<{ code: string; detail: string; path?: string }> = [],
  ) {
    super(message);
    this.name = "OutcomeError";
  }
}

/**
 * The channel an observation's evidence lands in. Segment channel is the
 * baseline; an "independent" segment where the learner consumed hints or
 * scaffolds DOWNGRADES to supported — support used is support recorded,
 * and a downgrade is the only direction that exists.
 */
export function effectiveChannel(
  segment: TutorPlanSegment,
  observation: SegmentObservationInput,
): TutorEvidenceChannel {
  if (segment.evidenceChannel === "supported") return "supported";
  const supportConsumed = (observation.hintsUsed ?? 0) + (observation.scaffoldsUsed ?? 0);
  return supportConsumed > 0 ? "supported" : "independent";
}

/**
 * Compose (and validate) the session's `TutorOutcomeRecordV1`. Pure —
 * the caller persists the result and emits any events.
 */
export function composeOutcomeRecord(input: OutcomeUpdaterInput): TutorOutcomeRecordV1 {
  const now = (input.now ?? (() => new Date()))();
  const newId = input.idFactory ?? randomUUID;
  const { plan } = input;
  const segmentsById = new Map(plan.segments.map((s) => [s.segmentId, s]));

  const masteryEvidence: TutorMasteryEvidence[] = [];
  const transferEvidence: TutorTransferEvidence[] = [];
  const modalityTally = new Map<string, { helped: number; hindered: number; representation: string; responseMethod: string }>();

  for (const observation of input.observations) {
    const segment = segmentsById.get(observation.segmentId);
    if (!segment) continue; // an observation outside the plan proves nothing about it
    // F13: every observation must carry an honest origin — an unlabeled
    // one cannot default into either channel.
    if (observation.origin !== "deterministic_scorer" && observation.origin !== "adult_observation") {
      throw new OutcomeError("observation carries no recognised origin label", [
        {
          code: "unknown_observation_origin",
          detail: `observation on segment "${observation.segmentId}" has origin "${String(observation.origin)}"`,
          path: `observations.${observation.segmentId}`,
        },
      ]);
    }
    // F13: the deterministic label is only ever attached WITH the server
    // receipt it resolved from; a bare label is a fabricated provenance
    // claim and the whole record is refused.
    if (observation.origin === "deterministic_scorer" && !observation.receiptId) {
      throw new OutcomeError(
        "deterministic_scorer observation carries no scoring receipt",
        [
          {
            code: "fabricated_scorer_label",
            detail: `observation on segment "${observation.segmentId}" claims deterministic_scorer without a receiptId`,
            path: `observations.${observation.segmentId}`,
          },
        ],
      );
    }
    // Adult observations are support-context reports by definition —
    // they land in the supported channel regardless of the segment.
    const channel: TutorEvidenceChannel =
      observation.origin === "adult_observation"
        ? "supported"
        : effectiveChannel(segment, observation);
    const responseMethod =
      (observation.responseMethod as TutorMasteryEvidence["responseMethod"]) ??
      segment.responseMethodOptions[0]!;
    const result = observation.isCorrect
      ? ("demonstrated" as const)
      : (observation.score ?? 0) > 0.4
        ? ("partial" as const)
        : ("not_yet" as const);
    const signalSources =
      observation.origin === "deterministic_scorer"
        ? [
            "deterministic_scorer",
            `receipt:${observation.receiptId}`,
            ...(segment.masterySignal ? [`criterion:${segment.masterySignal.criterion}`] : []),
          ]
        : [
            "adult_observation",
            ...(segment.masterySignal ? [`criterion:${segment.masterySignal.criterion}`] : []),
          ];

    // Transfer evidence carries no signalSources, so it stays
    // receipt-backed by construction: adult observations on a transfer
    // segment are recorded as (supported) mastery evidence instead.
    if (segment.phase === "transfer" && observation.origin === "deterministic_scorer") {
      transferEvidence.push({
        evidenceId: newId(),
        skillId: segment.skillId,
        planId: plan.planId,
        planVersion: plan.planVersion,
        segmentId: segment.segmentId,
        sourceContextFamily: plan.transferCriteria.contextFamilies[0] ?? plan.contextAnchor.label,
        novelContextFamily:
          segment.novelContextDescriptor ?? "a materially new context",
        evidenceChannel: channel,
        result,
        responseMethod,
        observedAt: observation.observedAt,
      });
    } else {
      masteryEvidence.push({
        evidenceId: newId(),
        skillId: segment.skillId,
        planId: plan.planId,
        planVersion: plan.planVersion,
        segmentId: segment.segmentId,
        phase: segment.phase,
        evidenceChannel: channel,
        representation: segment.representation,
        responseMethod,
        result,
        score: observation.score,
        signalSources,
        observedAt: observation.observedAt,
      });
    }

    const key = `${segment.representation}|${responseMethod}`;
    const tally = modalityTally.get(key) ?? {
      helped: 0,
      hindered: 0,
      representation: segment.representation,
      responseMethod,
    };
    if (observation.isCorrect) tally.helped += 1;
    else tally.hindered += 1;
    modalityTally.set(key, tally);
  }

  const misconceptionEvidence: TutorMisconceptionEvidence[] = input.misconceptions.map((m) => {
    return {
      evidenceId: newId(),
      misconceptionId: m.misconceptionId,
      misconceptionClass: m.misconceptionClass ?? "conceptual",
      skillId: m.skillId,
      planId: plan.planId,
      planVersion: plan.planVersion,
      segmentId: m.segmentId,
      observationDigest: m.observationDigest,
      confidence: m.confidence,
      // A model hypothesis can never self-confirm: without a scoring
      // receipt or an adult's report its ceiling is "suspected".
      status: m.origin === "model_hypothesis" ? "suspected" : m.status,
      observedAt: m.observedAt,
    };
  });

  const modalityEffectiveness: TutorModalityEffectiveness[] = [...modalityTally.values()].map(
    (t) => ({
      representation: t.representation as TutorModalityEffectiveness["representation"],
      responseMethod: t.responseMethod as TutorModalityEffectiveness["responseMethod"],
      effect:
        t.helped > t.hindered ? "helped" : t.hindered > t.helped ? "hindered" : "neutral",
    }),
  );

  // Adult recommendations — derived, summarized, and ALWAYS human-gated.
  const adultRecommendations: TutorOutcomeRecordV1["adultRecommendations"] = [];
  const confirmed = misconceptionEvidence.filter((m) => m.status === "confirmed");
  if (confirmed.length > 0) {
    adultRecommendations.push({
      proposalId: newId(),
      kind: "review_flag",
      summary: `A recurring mix-up showed up ${confirmed.length} time(s) this session; the next session plans a targeted re-teach.`,
      requiresHumanApproval: true,
    });
  }
  const hindering = modalityEffectiveness.filter((m) => m.effect === "hindered");
  if (hindering.length > 0 && modalityEffectiveness.some((m) => m.effect === "helped")) {
    adultRecommendations.push({
      proposalId: newId(),
      kind: "representation_change",
      summary: "One way of showing the work clearly helped more than another; the plan will lead with what worked.",
      requiresHumanApproval: true,
    });
  }

  // Retention: anchor the plan's schedule at completion time.
  const record: TutorOutcomeRecordV1 = {
    outcomeRecordId: newId(),
    tenantId: plan.tenantId,
    learnerId: plan.learnerId,
    sessionId: input.sessionId,
    tutorKey: plan.tutorKey,
    planId: plan.planId,
    planVersion: plan.planVersion,
    masteryEvidence,
    misconceptionEvidence,
    transferEvidence,
    modalityEffectiveness,
    supportsUsed: [...new Set(input.supportsUsed)],
    retentionSchedule: { ...plan.retentionSchedule, anchoredAt: now.toISOString() },
    adultRecommendations,
    computedAt: now.toISOString(),
  };

  const issues = validateTutorOutcomeRecordV1(record);
  if (issues.length > 0) {
    throw new OutcomeError(
      `outcome record failed contract validation: ${issues.map((i) => i.code).join(", ")}`,
      issues,
    );
  }
  return record;
}

/**
 * Mastery summary against the plan's criteria — what the arc PROVED, with
 * transfer counted only per `transferSatisfiesMastery`. This is a report,
 * not a write: the learner model moves through the approved scoring path.
 */
export function summarizeMastery(record: TutorOutcomeRecordV1, plan: TutorLearningPlanV2): {
  independentSuccesses: number;
  representationsDemonstrated: number;
  transferDemonstrated: boolean;
  criteriaMet: boolean;
} {
  // Only receipt-backed deterministic verdicts count as independent
  // demonstrations — adult observations and hypotheses never do (F13).
  const independentDemonstrated = record.masteryEvidence.filter(
    (e) =>
      e.evidenceChannel === "independent" &&
      e.result === "demonstrated" &&
      e.signalSources.includes("deterministic_scorer"),
  );
  const representations = new Set(independentDemonstrated.map((e) => e.representation));
  const transferDemonstrated = record.transferEvidence.some(transferSatisfiesMastery);
  const criteria = plan.masteryCriteria;
  return {
    independentSuccesses: independentDemonstrated.length,
    representationsDemonstrated: representations.size,
    transferDemonstrated,
    criteriaMet:
      independentDemonstrated.length >= criteria.independentSuccessesRequired &&
      representations.size >= criteria.representationsRequired &&
      transferDemonstrated,
  };
}
