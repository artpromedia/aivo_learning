/**
 * Canonical learner interaction evidence envelope (V1.4 additive — Day-One
 * Workstream 1).
 *
 * `LearnerInteractionEventV2` is the ONE versioned evidence envelope every
 * advertised learner path (lessons, homework, probes, scored tutor steps,
 * speech, handwriting, code, goal/rubric activities, replayed mobile events)
 * emits into the spine. It complements — never replaces — the richer
 * `AssessmentEvidence` record: evidence stores keep their own contracts; this
 * envelope is what travels.
 *
 * Invariants enforced by shape:
 * - Supported and independent success are distinct outcomes end to end:
 *   `correct-supported` can never masquerade as `correct-independent`, and the
 *   support block must agree with the outcome.
 * - An access barrier is never an answer: `access-barrier` is its own outcome
 *   with the barrier block present, reusing the assessment barrier vocabulary.
 * - Behavior telemetry is privacy-safe aggregates ONLY. There are no fields
 *   for raw keystrokes, key timing, or deleted answer text, latencies are
 *   coarse closed buckets, and the schema layer rejects unknown keys — so raw
 *   capture is structurally impossible, not merely discouraged.
 * - Unknown is null, never fabricated: every nullable field means "honestly
 *   not known", matching the AdaptationExplanation convention.
 */

import type { ResponseMode, SubjectId, Surface } from "./vocabulary.js";
import type { AccessBarrierKind } from "./assessment.js";
import type { StandardRef } from "./refs.js";

/* --------------------------- Response outcome -------------------------- */

/**
 * Closed outcome vocabulary. Extends the assessment `EVIDENCE_OUTCOMES` idea
 * with the two invariants this envelope carries itself: independent vs
 * supported success are separate values, and a barrier is its own outcome.
 * `not-assessed` covers practice/observation steps with no scoring claim.
 */
export const INTERACTION_RESPONSE_OUTCOMES = [
  "correct-independent",
  "correct-supported",
  "incorrect",
  "partial",
  "skipped",
  "not-assessed",
  "access-barrier",
] as const;
export type InteractionResponseOutcome =
  (typeof INTERACTION_RESPONSE_OUTCOMES)[number];

/* ------------------------------ Support -------------------------------- */

/** Support actually used while producing the response. */
export interface InteractionSupport {
  /** True when an adult/support channel shaped the response (see EVIDENCE_CHANNELS). */
  supported: boolean;
  /** Ordinal support rung applied (0 = none), null when not tracked. */
  supportLevel: number | null;
  /** Ordinal prompt-hierarchy level reached, null when not tracked. */
  promptLevel: number | null;
  hintsUsed: number | null;
  /** Scaffold ids active on this step; empty when none. */
  scaffoldIds: string[];
}

/* --------------------------- Behavior buckets --------------------------- */

/**
 * Coarse latency buckets — the ONLY representable response-timing precision.
 * A closed bucket set (not a free string) so exact-millisecond timing, typing
 * cadence, or any other fingerprintable precision cannot be smuggled in.
 */
export const LATENCY_MS_BUCKETS = [
  "lt-1s",
  "1s-5s",
  "5s-15s",
  "15s-60s",
  "1m-5m",
  "gt-5m",
] as const;
export type LatencyMsBucket = (typeof LATENCY_MS_BUCKETS)[number];

/**
 * Privacy-safe behavior aggregates. Deliberately has NO fields for raw
 * keystrokes, key-down/key-up timing, deleted text, or content diffs — only
 * counts, coarse buckets, and booleans. Null = honestly not measured.
 */
export interface InteractionBehavior {
  activeResponseMsBucket: LatencyMsBucket | null;
  timeToFirstActionMsBucket: LatencyMsBucket | null;
  revisionCount: number | null;
  deletionCount: number | null;
  pauseCount: number | null;
  modalityChanged: boolean | null;
}

/* ---------------------------- Access barrier ---------------------------- */

/**
 * Barrier observed during the interaction. Reuses the assessment
 * `ACCESS_BARRIER_KINDS` vocabulary; carries no score fields — a barrier is
 * evidence of a barrier, never evidence of low ability.
 */
export interface InteractionAccessBarrier {
  present: boolean;
  /** Null when no barrier, or when a present barrier's kind is unknown. */
  kind: AccessBarrierKind | null;
}

/* ------------------------ Multimodal evidence ref ----------------------- */

export const MULTIMODAL_EVIDENCE_TYPES = [
  "speech",
  "image",
  "handwriting",
  "aac",
  "code",
] as const;
export type MultimodalEvidenceType = (typeof MULTIMODAL_EVIDENCE_TYPES)[number];

/** Pointer to a modality-specific evidence record — a reference, never raw media. */
export interface MultimodalEvidenceRef {
  type: MultimodalEvidenceType;
  evidenceId: string;
  /** Recognizer confidence in [0, 1], null when the producer reports none. */
  confidence: number | null;
}

/* ------------------------------ Provenance ------------------------------ */

/**
 * Exact versions/pins in force when the interaction was produced. Null means
 * the producer truthfully had no pin (e.g. pre-Brain cold start), never a
 * guessed value. `brainStateId`/`brainVersion` follow the BrainIdentity pair
 * convention (compose via `composeBrainRevisionId` where one pin is needed).
 */
export interface InteractionProvenance {
  profileRevisionId: string | null;
  brainStateId: string | null;
  brainVersion: number | null;
  observedStateVersion: number | null;
  plannerVersion: string | null;
  policyVersion: string | null;
  modelDeploymentId: string | null;
  promptVersion: string | null;
  /** Marked content digest (`sha256:<hex64>`, src/pins.ts grammar) of the served content. */
  contentHash: string | null;
}

/* ------------------------------ The event ------------------------------- */

export interface LearnerInteractionEventV2 {
  eventId: string;
  /** Envelope version discriminator — literally 2. */
  eventVersion: 2;
  tenantId: string;
  learnerId: string;
  sessionId: string | null;
  /** Product surface that captured the interaction (closed SURFACES vocabulary). */
  sourceSurface: Surface;
  /** Producing service, e.g. "learning-svc". */
  sourceService: string;
  /** RFC3339 timestamp the learner acted. */
  occurredAt: string;
  /** RFC3339 timestamp the spine received the event (replay-safe ordering anchor). */
  receivedAt: string;
  subjectId: SubjectId | null;
  /** Curriculum skill node id, null for non-skill-bound interactions. */
  skillId: string | null;
  standardRefs: StandardRef[];
  curriculumVersionId: string | null;
  /** Bank item / lesson step / exercise id the response answers, when one exists. */
  itemOrStepId: string | null;
  responseOutcome: InteractionResponseOutcome;
  responseMode: ResponseMode | null;
  support: InteractionSupport;
  behavior: InteractionBehavior;
  accessBarrier: InteractionAccessBarrier;
  multimodalEvidenceRefs: MultimodalEvidenceRef[];
  provenance: InteractionProvenance;
  /** Tenant-scoped dedupe key (see @aivo/events idempotencyKeyFor). */
  idempotencyKey: string;
  correlationId: string | null;
  causationId: string | null;
}
