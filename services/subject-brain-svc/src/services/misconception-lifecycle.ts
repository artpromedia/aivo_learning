/**
 * Learner-specific misconception hypothesis lifecycle — PURE transition
 * engine (Day-One Workstream 4).
 *
 * Every function here is a pure function of its inputs: no I/O, no clock
 * reads (the caller passes `now`), no randomness. This matches
 * subject-brain-svc's existing house style (`MathSubjectBrain.context()`
 * and friends are pure, unit-tested without booting Fastify or a DB —
 * `src/__tests__/contract.test.ts` header). The persistence layer
 * (`misconception-repository.ts`) loads a snapshot + its evidence history,
 * calls into this engine, and persists exactly what the engine returns.
 *
 * Rules enforced structurally (see docs/aivo-day-one-intelligence and the
 * Workstream 4 packet):
 *   - topic match alone may create/refresh `considered`, NEVER an
 *     evidence-backed confirmation (`refreshFromTopicMatch` never touches
 *     status/evidence on an existing hypothesis);
 *   - `supported-by-evidence` requires >=2 INDEPENDENT evidence points
 *     (distinct evidence ids from distinct sessions/sources) OR one
 *     high-specificity deterministic reason code from the closed
 *     `HIGH_SPECIFICITY_REASON_CODES` allowlist;
 *   - access-barrier-flagged evidence is rejected structurally — it never
 *     enters an evidence-id array and never influences status;
 *   - contradicting evidence moves ANY status to `refuted`;
 *   - `remediation-active` requires a remediationRecipeId + version + a
 *     future verificationDueAt, and is only reachable from an
 *     evidence-backed status;
 *   - `resolved` is only reachable from `remediation-active`, only at/after
 *     `verificationDueAt`, and only via an explicit delayed-verification
 *     evidence id (never a side effect of ordinary evidence ingestion);
 *   - re-observation (new supporting evidence) after `resolved` moves
 *     straight to `recurring` — it does not restart the suspected ladder;
 *   - confidence is honest: this workstream ships no calibration model, so
 *     confidence/calibrationVersion stay `null` forever here (never a
 *     fabricated number).
 */
import {
  HIGH_SPECIFICITY_REASON_CODES,
  type EvidencePoint,
  type HypothesisSnapshot,
  type MisconceptionHypothesisStatus,
  freshHypothesis,
} from "./misconception-types.js";

export interface TransitionRecord {
  fromStatus: MisconceptionHypothesisStatus | null;
  toStatus: MisconceptionHypothesisStatus;
  reasonCodes: string[];
  evidenceIds: string[];
  detectorVersion: string | null;
  occurredAt: Date;
}

export interface TopicMatchRefreshResult {
  snapshot: HypothesisSnapshot;
  created: boolean;
  transition: TransitionRecord | null;
}

export interface EvidenceIngestResult {
  /** Null only when barrier evidence arrives with no prior hypothesis to attach it to. */
  snapshot: HypothesisSnapshot | null;
  created: boolean;
  accepted: boolean;
  rejectionReason: "access_barrier_excluded" | null;
  transition: TransitionRecord | null;
}

export interface RemediationStartInput {
  remediationRecipeId: string;
  remediationVersion: string;
  verificationDueAt: Date;
  now: Date;
}

export type RemediationStartResult =
  | { ok: true; snapshot: HypothesisSnapshot; transition: TransitionRecord }
  | { ok: false; error: string };

export type DelayedVerificationResult =
  | { ok: true; snapshot: HypothesisSnapshot; transition: TransitionRecord }
  | { ok: false; error: string };

function dedupe(values: string[]): string[] {
  return [...new Set(values)];
}

/**
 * Topic/skill adjacency only, no learner evidence. Creates a `considered`
 * hypothesis when none exists; otherwise ONLY bumps `lastObservedAt` — it
 * must never move status, confidence, or evidence on an already-evidenced
 * hypothesis (a topic match is not learner evidence).
 */
export function refreshFromTopicMatch(
  current: HypothesisSnapshot | null,
  now: Date,
): TopicMatchRefreshResult {
  if (!current) {
    const snapshot = freshHypothesis(now, "considered");
    return {
      snapshot,
      created: true,
      transition: {
        fromStatus: null,
        toStatus: "considered",
        reasonCodes: ["topic_match"],
        evidenceIds: [],
        detectorVersion: null,
        occurredAt: now,
      },
    };
  }
  return {
    snapshot: { ...current, lastObservedAt: now > current.lastObservedAt ? now : current.lastObservedAt },
    created: false,
    transition: null,
  };
}

/** Evidence points from DISTINCT sessions/sources, deduped by evidenceId. */
export function countIndependentPoints(points: EvidencePoint[]): number {
  const byEvidenceId = new Map<string, EvidencePoint>();
  for (const p of points) {
    if (p.isAccessBarrier || p.isContradiction) continue;
    byEvidenceId.set(p.evidenceId, p);
  }
  const groups = new Set<string>();
  for (const p of byEvidenceId.values()) {
    groups.add(p.sessionId ?? p.sourceService ?? `evidence:${p.evidenceId}`);
  }
  return groups.size;
}

function isHighSpecificityProof(evidence: EvidencePoint): boolean {
  return (
    evidence.specificity === "high" &&
    evidence.reasonCode !== null &&
    (HIGH_SPECIFICITY_REASON_CODES as readonly string[]).includes(evidence.reasonCode)
  );
}

/**
 * Ingest one detector-reported evidence point against the current snapshot
 * (and its full prior evidence history, needed for the independence count).
 * `priorEvidence` must already exclude the evidence being ingested now
 * (the repository dedupes on evidenceId before calling this).
 */
export function ingestEvidence(
  current: HypothesisSnapshot | null,
  priorEvidence: EvidencePoint[],
  evidence: EvidencePoint,
): EvidenceIngestResult {
  // Access barriers are rejected structurally: never counted, never stored
  // in an evidence-id array, never allowed to spawn a hypothesis.
  if (evidence.isAccessBarrier) {
    return { snapshot: current, created: false, accepted: false, rejectionReason: "access_barrier_excluded", transition: null };
  }

  const now = evidence.observedAt;
  const fromStatus = current?.status ?? null;

  if (evidence.isContradiction) {
    const base = current ?? freshHypothesis(now, "considered");
    const snapshot: HypothesisSnapshot = {
      ...base,
      status: "refuted",
      contradictingEvidenceIds: dedupe([...base.contradictingEvidenceIds, evidence.evidenceId]),
      lastObservedAt: now > base.lastObservedAt ? now : base.lastObservedAt,
      detectorVersions: evidence.detectorVersion
        ? dedupe([...base.detectorVersions, evidence.detectorVersion])
        : base.detectorVersions,
      reasonCodes: evidence.reasonCode ? dedupe([...base.reasonCodes, evidence.reasonCode]) : base.reasonCodes,
    };
    return {
      snapshot,
      created: current === null,
      accepted: true,
      rejectionReason: null,
      transition: {
        fromStatus,
        toStatus: "refuted",
        reasonCodes: evidence.reasonCode ? [evidence.reasonCode] : [],
        evidenceIds: [evidence.evidenceId],
        detectorVersion: evidence.detectorVersion,
        occurredAt: now,
      },
    };
  }

  // Real supporting evidence.
  const base = current ?? freshHypothesis(now, "considered");
  const supportingEvidenceIds = dedupe([...base.supportingEvidenceIds, evidence.evidenceId]);
  const detectorVersions = evidence.detectorVersion
    ? dedupe([...base.detectorVersions, evidence.detectorVersion])
    : base.detectorVersions;
  const reasonCodes = evidence.reasonCode ? dedupe([...base.reasonCodes, evidence.reasonCode]) : base.reasonCodes;
  const lastObservedAt = now > base.lastObservedAt ? now : base.lastObservedAt;

  const highSpecificityProof = isHighSpecificityProof(evidence);
  const independentCount = countIndependentPoints([...priorEvidence, evidence]);
  const sufficientEvidence = highSpecificityProof || independentCount >= 2;

  let nextStatus: MisconceptionHypothesisStatus;
  switch (fromStatus) {
    case null:
    case "considered":
    case "suspected":
    case "refuted":
      nextStatus = sufficientEvidence ? "supported-by-evidence" : "suspected";
      break;
    case "supported-by-evidence":
    case "remediation-active":
      // Accumulates; an in-flight remediation or an already-confirmed
      // hypothesis is not re-litigated by ordinary evidence ingestion.
      nextStatus = fromStatus;
      break;
    case "resolved":
      // Re-observation after resolution is recurrence, never a restart of
      // the suspected ladder.
      nextStatus = "recurring";
      break;
    case "recurring":
      nextStatus = "recurring";
      break;
    default:
      nextStatus = "suspected";
  }

  const snapshot: HypothesisSnapshot = {
    ...base,
    status: nextStatus,
    supportingEvidenceIds,
    detectorVersions,
    reasonCodes,
    lastObservedAt,
  };

  const transition: TransitionRecord | null =
    nextStatus !== fromStatus
      ? {
          fromStatus,
          toStatus: nextStatus,
          reasonCodes: evidence.reasonCode ? [evidence.reasonCode] : [],
          evidenceIds: [evidence.evidenceId],
          detectorVersion: evidence.detectorVersion,
          occurredAt: now,
        }
      : null;

  return { snapshot, created: current === null, accepted: true, rejectionReason: null, transition };
}

/**
 * Explicit remediation start. Only reachable from an evidence-backed
 * status (`supported-by-evidence` or `recurring`) — remediation is never
 * launched off a bare topic match or a single unconfirmed suspicion.
 * `remediationRecipeId` is structurally required by the input type; this
 * function additionally refuses an empty string so a caller cannot bypass
 * the requirement with a blank value.
 */
export function startRemediation(
  current: HypothesisSnapshot | null,
  input: RemediationStartInput,
): RemediationStartResult {
  if (!current) return { ok: false, error: "no_hypothesis" };
  if (current.status !== "supported-by-evidence" && current.status !== "recurring") {
    return { ok: false, error: `cannot_start_remediation_from_status:${current.status}` };
  }
  if (!input.remediationRecipeId.trim()) return { ok: false, error: "remediation_recipe_id_required" };
  if (!input.remediationVersion.trim()) return { ok: false, error: "remediation_version_required" };
  if (!(input.verificationDueAt.getTime() > input.now.getTime())) {
    return { ok: false, error: "verification_due_at_must_be_future" };
  }
  const snapshot: HypothesisSnapshot = {
    ...current,
    status: "remediation-active",
    remediationRecipeId: input.remediationRecipeId,
    remediationVersion: input.remediationVersion,
    verificationDueAt: input.verificationDueAt,
    lastObservedAt: input.now > current.lastObservedAt ? input.now : current.lastObservedAt,
  };
  return {
    ok: true,
    snapshot,
    transition: {
      fromStatus: current.status,
      toStatus: "remediation-active",
      reasonCodes: [],
      evidenceIds: [],
      detectorVersion: null,
      occurredAt: input.now,
    },
  };
}

/**
 * Delayed verification — the ONLY path to `resolved`. Requires the
 * hypothesis to be actively remediating and `now >= verificationDueAt`;
 * resolution before the due date is structurally impossible (this
 * function is the sole caller of `status: "resolved"` in the engine and
 * enforces the gate itself, not just by convention).
 */
export function applyDelayedVerification(
  current: HypothesisSnapshot | null,
  verificationEvidenceId: string,
  now: Date,
): DelayedVerificationResult {
  if (!current) return { ok: false, error: "no_hypothesis" };
  if (current.status !== "remediation-active") {
    return { ok: false, error: `cannot_resolve_from_status:${current.status}` };
  }
  if (!current.verificationDueAt) return { ok: false, error: "no_verification_due_at" };
  if (now.getTime() < current.verificationDueAt.getTime()) {
    return { ok: false, error: "verification_not_yet_due" };
  }
  const snapshot: HypothesisSnapshot = {
    ...current,
    status: "resolved",
    resolutionEvidenceIds: dedupe([...current.resolutionEvidenceIds, verificationEvidenceId]),
    resolvedAt: now,
    lastObservedAt: now > current.lastObservedAt ? now : current.lastObservedAt,
  };
  return {
    ok: true,
    snapshot,
    transition: {
      fromStatus: current.status,
      toStatus: "resolved",
      reasonCodes: [],
      evidenceIds: [verificationEvidenceId],
      detectorVersion: null,
      occurredAt: now,
    },
  };
}
