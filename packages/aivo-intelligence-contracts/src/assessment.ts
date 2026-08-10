/**
 * Assessment evidence and access-barrier contracts (Workstream A5).
 *
 * Invariants enforced by shape:
 * - Supported and independent evidence remain separate end to end: every
 *   evidence record carries exactly one immutable `channel`.
 * - Access barriers, AAC use, sensory regulation, motor latency, language
 *   difference, or device failure are not incorrect answers: a barrier is its
 *   own event type with no score fields, and evidence excluded by a barrier
 *   carries the barrier ids plus `scoringEligible: false`.
 * - Scored items come only from immutable, reviewed, versioned banks: scored
 *   evidence must reference a bank item by exact (bankId, itemId, itemVersion).
 * - Diagnoses, disability categories, IEP status, AAC use, and protected
 *   traits are not ability-estimation features: none of them appear here, and
 *   the schema layer rejects unknown keys so they cannot be smuggled in.
 */

import type {
  EvidenceChannel,
  ResponseMode,
  SubjectId,
} from "./vocabulary.js";
import type { PartialVersionPins } from "./refs.js";

/* --------------------------- Item reference --------------------------- */

/** Exact reviewed-bank item pin. Runtime AI may never rewrite any of it. */
export interface AssessmentItemRef {
  bankId: string;
  itemId: string;
  itemVersion: string;
}

/* ------------------------- Evidence outcomes -------------------------- */

/**
 * Scoring outcome of one evidence record. `not-scored` covers practice,
 * observation, and any record excluded from scoring (see `scoringEligible`);
 * it is distinct from `skipped`, which is a learner action.
 */
export const EVIDENCE_OUTCOMES = [
  "correct",
  "incorrect",
  "partial",
  "skipped",
  "not-scored",
] as const;
export type EvidenceOutcome = (typeof EVIDENCE_OUTCOMES)[number];

/* ------------------------ Assistance attribution ---------------------- */

export const ASSISTING_ACTOR_ROLES = [
  "parent",
  "teacher",
  "aide",
  "therapist",
  "peer",
  "other-adult",
] as const;
export type AssistingActorRole = (typeof ASSISTING_ACTOR_ROLES)[number];

/** Who was involved in producing the response (Workstream A2/A5 attribution). */
export interface AssistanceAttribution {
  /** True whenever channel is `supported`; false for `independent`. */
  assisted: boolean;
  actorRole?: AssistingActorRole;
  /** True when an adult co-viewed but did not shape the response. */
  coView?: boolean;
  deviceId?: string;
}

/* ------------------------- Rubric dimensions -------------------------- */

/** One scored dimension of a multidimensional rubric (writing, art, music…). */
export interface RubricDimensionScore {
  dimensionId: string;
  /** Level achieved on this dimension, within the rubric's declared scale. */
  level: number;
  /** Inclusive scale bounds, so a level is interpretable without a lookup. */
  scaleMin: number;
  scaleMax: number;
}

/* --------------------------- IRT observation -------------------------- */

export interface IrtObservation {
  /** Ability estimate after this evidence was applied. */
  theta: number;
  /** Standard error of the estimate. */
  standardError: number;
  /** Model the estimate came from, e.g. "2pl", "3pl", "rasch". */
  irtModel: string;
}

/* --------------------------- Evidence record -------------------------- */

export interface AssessmentEvidence {
  evidenceId: string;
  tenantId: string;
  learnerId: string;
  subjectId: SubjectId;
  /** Skills this evidence bears on, as curriculum skill node ids. */
  skillIds: string[];
  /** Immutable capture channel — never rewritten after capture. */
  channel: EvidenceChannel;
  responseMode: ResponseMode;
  /** RFC3339 capture timestamp. */
  capturedAt: string;
  sessionId?: string;
  /** Required whenever the evidence is scored (outcome != not-scored). */
  itemRef?: AssessmentItemRef;
  outcome: EvidenceOutcome;
  /** Raw score in [0, 1] when a scalar score applies. */
  rawScore?: number;
  rubricScores?: RubricDimensionScore[];
  irt?: IrtObservation;
  /**
   * False when the record is excluded from all scoring and ability
   * estimation — always false when accessBarrierEventIds is non-empty.
   */
  scoringEligible: boolean;
  /** Barriers observed during capture; presence forces exclusion. */
  accessBarrierEventIds: string[];
  attribution: AssistanceAttribution;
  pins: PartialVersionPins;
}

/* ------------------------- Access barrier event ------------------------ */

/**
 * A barrier to access observed during a learning or assessment interaction.
 * Deliberately has no score, outcome, or ability fields: a barrier can never
 * be an answer. Barrier events are also never ability-estimation features —
 * they exist to exclude evidence and to drive access-plan follow-up.
 */
export const ACCESS_BARRIER_KINDS = [
  "aac-latency",
  "aac-unavailable",
  "sensory-regulation",
  "motor-latency",
  "device-failure",
  "input-method-unavailable",
  "communication-partner-unavailable",
  "language-access",
  "fatigue",
  "interruption",
  "other",
] as const;
export type AccessBarrierKind = (typeof ACCESS_BARRIER_KINDS)[number];

export interface AccessBarrierEvent {
  eventId: string;
  tenantId: string;
  learnerId: string;
  sessionId?: string;
  /** RFC3339 timestamp. */
  occurredAt: string;
  barrierKind: AccessBarrierKind;
  /** Response mode in use when the barrier occurred. */
  responseMode?: ResponseMode;
  /** Evidence ids this barrier excluded from scoring. */
  excludedEvidenceIds: string[];
  /** Free-text adult/system note; never fed to ability estimation. */
  note?: string;
}
