/**
 * Fail-closed sync gates.
 *
 * A structurally valid descriptor still may not sync. `syncBlockers` names
 * every reason automation must NOT touch a source right now; the connector
 * engine refuses to run while any blocker exists and records the blockers on
 * the run receipt. Unknown always blocks — there is no "assume permissive"
 * path anywhere in this module.
 *
 * Instructional use and model-training use are separate rights:
 * `trainingUseBlockers` exists so any FUTURE training-corpus intake can ask
 * the question separately — nothing in the sync pipeline consumes it, and
 * synchronized curriculum is never automatically added to a training corpus.
 */
import type { CurriculumSourceDescriptor, SourceLicense } from "./descriptor.js";
import { isKnownLicenseIdentifier } from "./vocabulary.js";

/** Closed vocabulary of reasons automation must not sync a source. */
export const SYNC_BLOCKER_CODES = [
  "source_not_verified",
  "source_disputed",
  "source_revoked",
  "source_paused",
  "jurisdiction_paused",
  "license_unknown",
  "rights_not_established",
  "license_not_yet_effective",
  "license_expired",
  "instructional_use_not_allowed",
  "human_review_overdue",
] as const;
export type SyncBlockerCode = (typeof SYNC_BLOCKER_CODES)[number];

export interface SyncBlocker {
  code: SyncBlockerCode;
  /** Redaction-safe detail (dates, states — never secrets or free text from upstream). */
  detail?: string;
}

/** YYYY-MM-DD slice of an RFC3339 instant, for date-granularity license bounds. */
function dateOf(nowIso: string): string {
  return nowIso.slice(0, 10);
}

/** License-currency blockers only (shared by sync + reporting). */
export function licenseBlockers(license: SourceLicense, nowIso: string): SyncBlocker[] {
  const blockers: SyncBlocker[] = [];
  if (!isKnownLicenseIdentifier(license.licenseIdentifier)) {
    blockers.push({ code: "license_unknown", detail: String(license.licenseIdentifier) });
  }
  if (license.licenseIdentifier === "rights-not-established") {
    blockers.push({ code: "rights_not_established" });
  }
  const today = dateOf(nowIso);
  if (license.licenseEffectiveFrom && today < license.licenseEffectiveFrom) {
    blockers.push({ code: "license_not_yet_effective", detail: license.licenseEffectiveFrom });
  }
  if (license.licenseEffectiveUntil !== undefined && today > license.licenseEffectiveUntil) {
    blockers.push({ code: "license_expired", detail: license.licenseEffectiveUntil });
  }
  if (license.instructionalUseAllowed !== true) {
    blockers.push({ code: "instructional_use_not_allowed" });
  }
  return blockers;
}

export interface SyncGateContext {
  /** RFC3339 now. */
  nowIso: string;
  /** Jurisdictions under an operator kill switch (ISO codes, e.g. ["NG"]). */
  pausedJurisdictions?: readonly string[];
}

/**
 * Every reason this source must not sync right now. Empty array = automation
 * may proceed (as far as CHECK/FETCH/PARSE/NORMALIZE/DIFF — publication is
 * human-gated regardless and has no representation here).
 */
export function syncBlockers(
  descriptor: CurriculumSourceDescriptor,
  ctx: SyncGateContext,
): SyncBlocker[] {
  const blockers: SyncBlocker[] = [];

  switch (descriptor.verification.state) {
    case "verified":
      break;
    case "disputed":
      blockers.push({ code: "source_disputed" });
      break;
    case "revoked":
      blockers.push({ code: "source_revoked" });
      break;
    default:
      blockers.push({ code: "source_not_verified" });
  }

  if (descriptor.pause.paused) {
    blockers.push({ code: "source_paused", detail: descriptor.pause.reason });
  }
  if ((ctx.pausedJurisdictions ?? []).includes(descriptor.jurisdiction)) {
    blockers.push({ code: "jurisdiction_paused", detail: descriptor.jurisdiction });
  }

  blockers.push(...licenseBlockers(descriptor.license, ctx.nowIso));

  // Parsed-time comparison, NOT lexicographic: RFC3339 permits non-Z
  // offsets ("2026-08-11T23:00:00+12:00" is 11:00Z), and a string compare
  // against a Z-normalized now would mis-order them.
  const nextReview = descriptor.verification.nextHumanReviewAt;
  if (nextReview !== undefined) {
    const reviewMs = Date.parse(nextReview);
    const nowMs = Date.parse(ctx.nowIso);
    if (Number.isNaN(reviewMs) || Number.isNaN(nowMs) || nowMs > reviewMs) {
      blockers.push({ code: "human_review_overdue", detail: nextReview });
    }
  }

  return blockers;
}

/** Convenience guard: may automation run the pipeline for this source now? */
export function maySync(descriptor: CurriculumSourceDescriptor, ctx: SyncGateContext): boolean {
  return syncBlockers(descriptor, ctx).length === 0;
}

/* ------------------- Model-training rights (separate) ------------------- */

export const TRAINING_BLOCKER_CODES = [
  "model_training_use_not_allowed",
  "license_unknown",
  "license_not_yet_effective",
  "license_expired",
] as const;
export type TrainingBlockerCode = (typeof TRAINING_BLOCKER_CODES)[number];

export interface TrainingUseBlocker {
  code: TrainingBlockerCode;
  detail?: string;
}

/**
 * Blockers on TRAINING use of a source's content. NOTE: an empty result does
 * NOT enrol anything into training — corpus intake lives in ml/ behind its
 * own manifest + license gates; this function only makes the separate right
 * queryable so reporting can say which sources have negotiated it.
 */
export function trainingUseBlockers(
  license: SourceLicense,
  nowIso: string,
): TrainingUseBlocker[] {
  const blockers: TrainingUseBlocker[] = [];
  if (license.modelTrainingUseAllowed !== true) {
    blockers.push({ code: "model_training_use_not_allowed" });
  }
  for (const b of licenseBlockers(license, nowIso)) {
    if (b.code === "license_unknown" || b.code === "license_not_yet_effective" || b.code === "license_expired") {
      blockers.push({ code: b.code, detail: b.detail });
    }
  }
  return blockers;
}
