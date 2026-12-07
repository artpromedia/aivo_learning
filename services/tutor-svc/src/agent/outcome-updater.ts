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
  type TutorCriterionResult,
  type TutorEvidenceChannel,
  type TutorEvidenceLinkage,
  type TutorLearningPlanV2,
  type TutorMasteryEvidence,
  type TutorMasterySummaryV2,
  type TutorMisconceptionEvidence,
  type TutorModalityEffectiveness,
  type TutorOutcomeRecordV1,
  type TutorPlanSegment,
  type TutorRepresentationKind,
  type TutorSupportedContextObservation,
  type TutorTransferEvidence,
} from "@aivo/aivo-intelligence-contracts";
import type { Activity, ContentPack } from "@aivo/content-pack";
import { activityContextFamily, activityRepresentation } from "./planner.js";
import { servedScoring } from "@aivo/tutor-runtime";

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
  /**
   * PF04: how the route bound this observation to its origin. Absent =
   * unverified (adult observations, legacy callers): raw evidence is kept,
   * no skill-specific criterion counts it.
   */
  linkage?: Omit<TutorEvidenceLinkage, "objectiveRole" | "representationSource">;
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
  /**
   * PF05: the pinned content pack the plan was composed from. Needed to
   * read the scored activity's real representation and context family;
   * without it those facts stay unverified (never assumed).
   */
  contentPack?: ContentPack;
  /** PF05: activity ids the learner saw in EARLIER sessions (exposure history). */
  priorExposedActivityIds?: readonly string[];
  /** PF06: `provisional` at session close, `final` at the explicit boundary. */
  completeness?: "provisional" | "final";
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
  // A support that exposed the answer makes the item guided practice.
  if (observation.linkage?.answerExposed === true) return "supported";
  const supportConsumed = (observation.hintsUsed ?? 0) + (observation.scaffoldsUsed ?? 0);
  return supportConsumed > 0 ? "supported" : "independent";
}

/** PF04/PF05: the linkage recorded on an evidence row. */
function evidenceLinkage(
  segment: TutorPlanSegment,
  observation: SegmentObservationInput,
  activity: Activity | undefined,
): TutorEvidenceLinkage {
  const base = observation.linkage;
  const reasons = [...(base?.unverifiedReasons ?? [])];
  if (!base) reasons.push(observation.origin === "adult_observation" ? "adult_observation_unscored" : "no_linkage_recorded");
  if (!segment.objectiveRole) reasons.push("segment_role_unknown_legacy_plan");
  return {
    linkStatus: base?.linkStatus === "verified" && reasons.length === 0 ? "verified" : "unverified",
    unverifiedReasons: reasons,
    ...(base?.activityRef ? { activityRef: base.activityRef } : {}),
    ...(base?.contentPackRef ? { contentPackRef: base.contentPackRef } : {}),
    ...(segment.objectiveRole ? { objectiveRole: segment.objectiveRole } : {}),
    representationSource: activity ? "activity_metadata" : (segment.representationSource ?? "phase_ladder"),
    supportRecord: base?.supportRecord ?? "unrecorded",
    answerExposed: base?.answerExposed === true,
    ...(base?.receiptKey ? { receiptKey: base.receiptKey } : {}),
  };
}

/**
 * Compose (and validate) the session's `TutorOutcomeRecordV1`. Pure —
 * the caller persists the result and emits any events.
 */
/** The scoring mode the learner was actually served under at this level. */
function activityScoringAtLevel(activity: Activity, level: string, subject: string | undefined) {
  const variant = (activity.adaptations?.variants as Record<string, { scoring?: string } | undefined> | undefined)?.[level];
  return variant?.scoring ?? servedScoring(activity, String(subject ?? ""));
}

export function composeOutcomeRecord(input: OutcomeUpdaterInput): TutorOutcomeRecordV1 {
  const now = (input.now ?? (() => new Date()))();
  const newId = input.idFactory ?? randomUUID;
  const { plan } = input;
  const segmentsById = new Map(plan.segments.map((s) => [s.segmentId, s]));

  const masteryEvidence: TutorMasteryEvidence[] = [];
  const transferEvidence: TutorTransferEvidence[] = [];
  const supportedContextObservations: TutorSupportedContextObservation[] = [];
  const modalityTally = new Map<string, { correct: number; total: number; representation: string; responseMethod: string }>();
  const activitiesById = new Map((input.contentPack?.activities ?? []).map((a) => [a.id, a]));
  // Context families the objective was TAUGHT in (non-transfer target
  // segments' reviewed activities) — transfer novelty is measured against them.
  const taughtFamilies = new Set<string>();
  for (const segment of plan.segments) {
    if (segment.phase === "transfer" || segment.objectiveRole === "prerequisite_bridge") continue;
    for (const ref of segment.activityRefs) {
      const activity = activitiesById.get(ref);
      const family = activity ? activityContextFamily(activity) : undefined;
      if (family) taughtFamilies.add(family);
    }
  }
  const priorExposed = new Set(input.priorExposedActivityIds ?? []);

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
    // PF05: the representation is the SCORED activity's real one when the
    // pinned pack tells us; otherwise the segment label, marked as such.
    const activity = observation.linkage?.activityRef
      ? activitiesById.get(observation.linkage.activityRef)
      : undefined;
    const linkage = evidenceLinkage(segment, observation, activity);

    // CC6/DV5: an activity scored by observation or prompt level produces no
    // accuracy figure and no mastery from accuracy. What was seen is kept as
    // a supported-context observation; it never enters the modality tally.
    const scoring = activity ? activityScoringAtLevel(activity, plan.functioningLevel, input.contentPack?.subject) : undefined;
    if (scoring === "observational" || scoring === "prompt_level") {
      supportedContextObservations.push({
        observationId: newId(),
        skillId: segment.skillId,
        planId: plan.planId,
        planVersion: plan.planVersion,
        segmentId: segment.segmentId,
        phase: segment.phase,
        evidenceChannel: "supported",
        result,
        signalSources: [`scoring:${scoring}`, observation.origin],
        observedAt: observation.observedAt,
        ...(segment.objectiveRole ? { objectiveRole: segment.objectiveRole } : {}),
      });
      continue;
    }
    const representation: TutorRepresentationKind = activity
      ? activityRepresentation(activity)
      : segment.representation;

    // D-10: an adult observation on a segment with NO masterySignal (e.g. a
    // prerequisite_check, concept, or reflection segment) is recorded honestly
    // as supportedContextObservations rather than failing mastery validation.
    if (observation.origin === "adult_observation" && !segment.masterySignal) {
      supportedContextObservations.push({
        observationId: newId(),
        skillId: segment.skillId,
        planId: plan.planId,
        planVersion: plan.planVersion,
        segmentId: segment.segmentId,
        phase: segment.phase,
        evidenceChannel: "supported",
        result,
        signalSources: ["adult_observation"],
        observedAt: observation.observedAt,
        ...(segment.objectiveRole ? { objectiveRole: segment.objectiveRole } : {}),
      });
    } else if (segment.phase === "transfer" && observation.origin === "deterministic_scorer") {
      // Transfer evidence carries no signalSources, so it stays
      // receipt-backed by construction: adult observations on a transfer
      // segment are recorded as (supported) mastery evidence instead.
      const family = activity ? activityContextFamily(activity) : undefined;
      const novelty = !activity
        ? { verified: false, basis: "activity_metadata_unavailable" }
        : !family
          ? { verified: false, basis: "context_metadata_missing" }
          : taughtFamilies.has(family)
            ? { verified: false, basis: "context_family_taught" }
            : priorExposed.has(activity.id)
              ? { verified: false, basis: "activity_previously_exposed" }
              : { verified: true, basis: "context_family_unexposed" };
      transferEvidence.push({
        evidenceId: newId(),
        skillId: segment.skillId,
        planId: plan.planId,
        planVersion: plan.planVersion,
        segmentId: segment.segmentId,
        sourceContextFamily:
          [...taughtFamilies][0] ?? plan.transferCriteria.contextFamilies[0] ?? plan.contextAnchor.label,
        novelContextFamily: family ?? segment.novelContextDescriptor ?? "a materially new context",
        evidenceChannel: channel,
        result,
        responseMethod,
        observedAt: observation.observedAt,
        linkage,
        novelty,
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
        representation,
        responseMethod,
        result,
        score: observation.score,
        signalSources,
        observedAt: observation.observedAt,
        linkage,
      });
    }

    const key = `${representation}|${responseMethod}`;
    const tally = modalityTally.get(key) ?? {
      correct: 0,
      total: 0,
      representation,
      responseMethod,
    };
    tally.total += 1;
    if (observation.isCorrect) tally.correct += 1;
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

  // PF05: modality rows are OBSERVATIONS (different tasks, sparse data) —
  // never a causal "this helped" claim and never a reason to drop methods.
  const modalityEffectiveness: TutorModalityEffectiveness[] = [...modalityTally.values()].map(
    (t) => ({
      representation: t.representation as TutorModalityEffectiveness["representation"],
      responseMethod: t.responseMethod as TutorModalityEffectiveness["responseMethod"],
      effect: "neutral",
      correct: t.correct,
      total: t.total,
      qualifier: t.total < MODALITY_MIN_OBSERVATIONS ? "provisional_sparse" : "observed_confounded",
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
  const comparable = modalityEffectiveness.filter((m) => (m.total ?? 0) >= MODALITY_MIN_OBSERVATIONS);
  if (comparable.length >= 2) {
    const rate = (m: TutorModalityEffectiveness) => (m.correct ?? 0) / Math.max(1, m.total ?? 0);
    const sorted = [...comparable].sort((a, b) => rate(b) - rate(a));
    const hi = sorted[0]!;
    const lo = sorted[sorted.length - 1]!;
    if (rate(hi) > rate(lo)) {
      adultRecommendations.push({
        proposalId: newId(),
        kind: "representation_change",
        summary:
          `Answers were correct more often with ${hi.representation}/${hi.responseMethod} (${hi.correct}/${hi.total}) ` +
          `than with ${lo.representation}/${lo.responseMethod} (${lo.correct}/${lo.total}) this session. ` +
          "These were different tasks, so this is an observation to review, not evidence that one way works better — keep offering every way.",
        requiresHumanApproval: true,
      });
    }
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
    ...(supportedContextObservations.length > 0 ? { supportedContextObservations } : {}),
    modalityEffectiveness,
    supportsUsed: [...new Set(input.supportsUsed)],
    retentionSchedule: { ...plan.retentionSchedule, anchoredAt: now.toISOString() },
    adultRecommendations,
    computedAt: now.toISOString(),
    completeness: input.completeness ?? "final",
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

/** PF05: below this many observations a modality row is "provisional_sparse". */
export const MODALITY_MIN_OBSERVATIONS = 3;

export interface SummarizeMasteryOptions {
  /** Later verified retrieval evidence (e.g. a scheduled review's record). */
  laterEvidence?: readonly TutorMasteryEvidence[];
  /** Clock override (when is "now" relative to the review schedule). */
  now?: Date;
}

const INDEPENDENT_PHASES = new Set(["independent_practice", "application"]);

function criterion(status: TutorCriterionResult["status"], required: number, observed: number, reason: string): TutorCriterionResult {
  return { status, required, observed, reason };
}

/**
 * Mastery summary against the plan's criteria — what the arc PROVED, per
 * objective skill and per criterion. A REPORT, not a write: the learner
 * model moves only through the approved scoring path.
 *
 * PF05: only VERIFIED, target-role evidence about each objective skill
 * counts; prerequisite/bridge evidence and other skills are listed as
 * excluded. Independent success requires server-recorded support context
 * (absence of telemetry is not independence) and no answer exposure;
 * representations count only from rendered-activity metadata, one per
 * activity; transfer needs `minTransferItems` distinct novel items;
 * explanation accepts any scored response method (speech never imposed);
 * a scheduled review stays `pending` until real retrieval evidence lands.
 */
export function summarizeMastery(
  record: TutorOutcomeRecordV1,
  plan: TutorLearningPlanV2,
  options: SummarizeMasteryOptions = {},
): TutorMasterySummaryV2 {
  const now = options.now ?? new Date();
  const criteria = plan.masteryCriteria;
  const excluded: TutorMasterySummaryV2["excludedEvidence"] = [];
  const objective = new Set(plan.objective.skillIds);

  const counts = (e: { linkage?: TutorEvidenceLinkage; skillId: string; evidenceId: string }): boolean => {
    if (!objective.has(e.skillId)) {
      excluded.push({ evidenceId: e.evidenceId, reason: "skill_outside_objective" });
      return false;
    }
    if (e.linkage?.objectiveRole === "prerequisite_bridge" || e.linkage?.objectiveRole === "prerequisite_probe") {
      excluded.push({ evidenceId: e.evidenceId, reason: "prerequisite_evidence_not_target" });
      return false;
    }
    if (e.linkage?.linkStatus !== "verified") {
      excluded.push({
        evidenceId: e.evidenceId,
        reason: `unverified_link:${(e.linkage?.unverifiedReasons ?? ["legacy_record"]).join("+")}`,
      });
      return false;
    }
    return true;
  };
  const mastery = record.masteryEvidence.filter(counts);
  const transfer = record.transferEvidence.filter(counts);
  const later = (options.laterEvidence ?? []).filter(counts);

  const anchoredAt = record.retentionSchedule.anchoredAt ? new Date(record.retentionSchedule.anchoredAt) : null;
  const firstInterval = record.retentionSchedule.intervals[0];
  const reviewDue =
    anchoredAt && firstInterval ? new Date(anchoredAt.getTime() + firstInterval.afterDays * 86_400_000) : null;

  const skills: TutorMasterySummaryV2["skills"] = plan.objective.skillIds.map((skillId) => {
    const own = mastery.filter((e) => e.skillId === skillId);
    const scored = own.filter((e) => e.signalSources.includes("deterministic_scorer"));

    // Independent successes.
    const independentPhase = scored.filter((e) => INDEPENDENT_PHASES.has(e.phase) && e.evidenceChannel === "independent");
    const counted = independentPhase.filter(
      (e) =>
        e.result === "demonstrated" &&
        e.linkage?.supportRecord === "server_recorded" &&
        e.linkage.answerExposed !== true,
    );
    const distinctIndependent = new Set(counted.map((e) => e.linkage?.receiptKey ?? e.evidenceId)).size;
    const independent =
      distinctIndependent >= criteria.independentSuccessesRequired
        ? criterion("met", criteria.independentSuccessesRequired, distinctIndependent, "independent_successes_observed")
        : independentPhase.some((e) => e.result !== "demonstrated" && e.linkage?.supportRecord === "server_recorded")
          ? criterion("unmet", criteria.independentSuccessesRequired, distinctIndependent, "independent_attempts_not_yet_successful")
          : independentPhase.some((e) => e.linkage?.supportRecord !== "server_recorded")
            ? criterion("unavailable", criteria.independentSuccessesRequired, distinctIndependent, "support_use_unrecorded")
            : criterion("pending", criteria.independentSuccessesRequired, distinctIndependent, "no_independent_evidence_yet");

    // Representations: one per rendered activity, metadata-sourced only.
    const byActivity = new Map<string, TutorRepresentationKind>();
    let unlinkedRepresentation = false;
    for (const e of counted) {
      if (e.linkage?.representationSource !== "activity_metadata" || !e.linkage.activityRef) {
        unlinkedRepresentation = true;
        continue;
      }
      if (!byActivity.has(e.linkage.activityRef)) byActivity.set(e.linkage.activityRef, e.representation);
    }
    const distinctRepresentations = new Set(byActivity.values()).size;
    const representations =
      distinctRepresentations >= criteria.representationsRequired
        ? criterion("met", criteria.representationsRequired, distinctRepresentations, "distinct_rendered_representations")
        : counted.length === 0
          ? criterion("pending", criteria.representationsRequired, 0, "no_independent_evidence_yet")
          : unlinkedRepresentation && distinctRepresentations === 0
            ? criterion("unavailable", criteria.representationsRequired, 0, "representation_not_linked_to_rendered_content")
            : criterion("unmet", criteria.representationsRequired, distinctRepresentations, "fewer_distinct_rendered_representations");

    // Transfer: distinct novel items, verified novelty only.
    const ownTransfer = transfer.filter((t) => t.skillId === skillId);
    const satisfying = ownTransfer.filter(transferSatisfiesMastery);
    const distinctTransfer = new Set(satisfying.map((t) => t.linkage?.activityRef ?? t.evidenceId)).size;
    const minTransfer = plan.transferCriteria.minTransferItems;
    const noveltyUnverified = ownTransfer.find(
      (t) => t.result === "demonstrated" && t.evidenceChannel === "independent" && t.novelty?.verified !== true,
    );
    const transferResult =
      distinctTransfer >= minTransfer
        ? criterion("met", minTransfer, distinctTransfer, "novel_transfer_items_observed")
        : distinctTransfer > 0
          ? criterion("unmet", minTransfer, distinctTransfer, "fewer_transfer_items_than_configured")
          : noveltyUnverified
            ? criterion("unavailable", minTransfer, 0, `novelty_unverified:${noveltyUnverified.novelty?.basis ?? "no_novelty_record"}`)
            : ownTransfer.length > 0
              ? criterion("unmet", minTransfer, 0, "transfer_not_demonstrated_independently")
              : criterion("pending", minTransfer, 0, "no_transfer_evidence_yet");

    // Explanation / reasoning: any SCORED response method counts.
    const reflection = own.filter((e) => e.phase === "reflection");
    const explanation = !criteria.explanationRequired
      ? criterion("not_applicable", 0, 0, "not_required_by_plan")
      : reflection.some((e) => e.result === "demonstrated" && e.signalSources.includes("deterministic_scorer"))
        ? criterion("met", 1, 1, "scored_explanation_observed")
        : reflection.some((e) => e.signalSources.includes("deterministic_scorer"))
          ? criterion("unmet", 1, 0, "explanation_not_yet_demonstrated")
          : criterion("pending", 1, 0, "no_scored_explanation_evidence_yet");

    // Delayed retrieval: only real later evidence after the review is due.
    const retrievalRows = later.filter(
      (e) =>
        e.skillId === skillId &&
        e.phase === "retrieval" &&
        e.evidenceChannel === "independent" &&
        (!reviewDue || new Date(e.observedAt) >= reviewDue),
    );
    const retrieval = !criteria.retrievalRequired
      ? criterion("not_applicable", 0, 0, "not_required_by_plan")
      : retrievalRows.some((e) => e.result === "demonstrated")
        ? criterion("met", 1, 1, "delayed_retrieval_observed")
        : retrievalRows.length > 0
          ? criterion("unmet", 1, 0, "delayed_retrieval_not_yet_successful")
          : reviewDue && now < reviewDue
            ? criterion("pending", 1, 0, "scheduled_review_not_yet_due")
            : criterion("pending", 1, 0, "review_due_not_completed");

    const supportedDemonstrated = own.filter((e) => e.evidenceChannel === "supported" && e.result === "demonstrated").length;
    return {
      skillId,
      criteria: { independentSuccesses: independent, representations, transfer: transferResult, explanation, retrieval },
      performance: {
        immediateIndependent: distinctIndependent,
        supported: supportedDemonstrated,
        transfer: distinctTransfer,
        retained: retrieval.status === "met" ? 1 : 0,
      },
    };
  });

  const ok = (c: TutorCriterionResult) => c.status === "met" || c.status === "not_applicable";
  const allMet = (key: keyof TutorMasterySummaryV2["skills"][number]["criteria"]) =>
    skills.length > 0 && skills.every((s) => ok(s.criteria[key]));
  const criteriaMet = skills.length > 0 && skills.every((s) => Object.values(s.criteria).every(ok));
  const anyEvidence = mastery.length + transfer.length > 0;
  const progress: TutorMasterySummaryV2["progress"] = !anyEvidence
    ? "no_evidence"
    : criteriaMet
      ? "retained"
      : allMet("transfer") && allMet("independentSuccesses")
        ? "transfer_demonstrated"
        : allMet("independentSuccesses")
          ? "independent_demonstration"
          : skills.some((s) => s.performance.supported > 0 || s.performance.immediateIndependent > 0)
            ? "supported_progress"
            : "not_yet";

  return {
    summaryVersion: "tutor-mastery-summary/2",
    criteriaMet,
    progress,
    skills,
    excludedEvidence: excluded,
    modalityObservations: record.modalityEffectiveness.map((m) => ({
      representation: m.representation,
      responseMethod: m.responseMethod,
      correct: m.correct ?? 0,
      total: m.total ?? 0,
      qualifier: m.qualifier ?? "provisional_sparse",
    })),
    independentSuccesses: skills.reduce((n, s) => n + s.performance.immediateIndependent, 0),
    representationsDemonstrated: skills.length > 0 ? Math.min(...skills.map((s) => s.criteria.representations.observed)) : 0,
    transferDemonstrated: allMet("transfer"),
  };
}
