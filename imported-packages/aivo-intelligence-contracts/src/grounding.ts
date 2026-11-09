/**
 * Curriculum grounding receipt (V1.4 additive — Day-One Workstream 8).
 *
 * A `GroundingReceipt` binds one SERVED content artifact to the exact
 * curriculum rows, source bytes, model/prompt/policy versions and validator
 * verdicts that produced it — so "this lesson is grounded in approved
 * curriculum" is provable, not asserted. The vector/index layer is a
 * retrieval mechanism only; every chunk cited here points back to canonical
 * curriculum identity.
 *
 * Invariants enforced by shape:
 * - Hard validators are hard: a `generated` receipt must carry at least one
 *   validator verdict and every verdict must be `pass` — generated content
 *   with a failed or skipped validator is unrepresentable as served.
 * - Provenance is honest: only `generated` receipts carry model/prompt
 *   versions; `authored`/`fallback` receipts must not fabricate them.
 * - Digests use the marked src/pins.ts grammar (`sha256:<hex64>`), so source
 *   bytes and the served artifact are content-addressed, never guessed.
 * - Fallbacks are named: `origin: "fallback"` is a first-class value, never a
 *   silent substitution.
 */

import type { GradeLevel } from "./vocabulary.js";

/* ----------------------------- Rights posture --------------------------- */

/**
 * Permitted-use posture of the served material. Closed and fail-closed: a
 * source whose rights are unknown cannot be represented as servable.
 */
export const RIGHTS_POSTURES = [
  "owned",
  "licensed",
  "open-licensed",
  "public-domain",
] as const;
export type RightsPosture = (typeof RIGHTS_POSTURES)[number];

/* -------------------------------- Origin --------------------------------- */

/** How the served artifact came to be — fallbacks are explicit, never silent. */
export const GROUNDING_ORIGINS = ["authored", "generated", "fallback"] as const;
export type GroundingOrigin = (typeof GROUNDING_ORIGINS)[number];

/* --------------------------- Validator verdicts -------------------------- */

/** `not-run` is an honest state, distinct from pass/fail — never coerced to either. */
export const GROUNDING_VALIDATOR_VERDICTS = ["pass", "fail", "not-run"] as const;
export type GroundingValidatorVerdictValue =
  (typeof GROUNDING_VALIDATOR_VERDICTS)[number];

/** One deterministic validator's verdict on the served artifact. */
export interface GroundingValidatorVerdict {
  /** Stable validator key, e.g. "target-standard-presence", "child-safety". */
  validatorKey: string;
  /** Exact validator version that ran. */
  version: string;
  verdict: GroundingValidatorVerdictValue;
  /** Machine-safe note (reason/measurement), or null. */
  note: string | null;
}

/* ----------------------------- Source binding --------------------------- */

/** One approved source the artifact is grounded in, content-addressed. */
export interface GroundingSourceRef {
  sourceId: string;
  /** Marked content digest (`sha256:<hex64>`) of the exact source bytes. */
  contentDigest: string;
}

/* ------------------------------ The receipt ------------------------------ */

export interface GroundingReceipt {
  receiptId: string;
  tenantId: string;
  /** Curriculum graph version every ref below resolves against. */
  curriculumVersionId: string;
  /** Curriculum row refs; null where the artifact is not bound at that level. */
  unitId: string | null;
  objectiveId: string | null;
  standardId: string | null;
  skillId: string | null;
  contentPackId: string | null;
  /** Retrieval-chunk ids used; each resolves to a canonical curriculum row. */
  sourceChunkIds: string[];
  /** Approved sources with exact digests (src/pins.ts grammar). */
  sources: GroundingSourceRef[];
  /** Marked content digest (`sha256:<hex64>`) of the bytes actually served. */
  servedArtifactHash: string;
  rightsPosture: RightsPosture;
  /** Grade-entitled curriculum target the artifact serves — never lowered. */
  gradeTarget: GradeLevel;
  /** Reading demand the presentation was adapted to (access, not target). */
  readingDemand: GradeLevel;
  /** Generating model/prompt versions; null unless origin is `generated`. */
  modelVersion: string | null;
  promptVersion: string | null;
  /** Content policy version in force at generation/serve time. */
  policyVersion: string;
  /** Version of the validator suite the verdicts below belong to. */
  validatorSuiteVersion: string;
  validatorVerdicts: GroundingValidatorVerdict[];
  origin: GroundingOrigin;
  /** Operator review record, where policy required one; otherwise null. */
  operatorReviewRef: string | null;
  /** RFC3339 timestamp the receipt was persisted. */
  createdAt: string;
}
