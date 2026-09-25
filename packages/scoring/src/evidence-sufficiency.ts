/**
 * Evidence sufficiency — THE one evaluator (implementation contract §4).
 *
 * Per measured subject, how much the independent evidence behind an
 * estimate can bear. It replaces the item-count "confidence" ramp (review
 * finding B5: 0.25 → 1.0 by 8 items is volume, not uncertainty) wherever a
 * strength-of-evidence statement is shown, and it is the layer Discovery
 * coverage sits on: a closed academic section's coverage state IS this
 * level, so a `placement_stable` stop with SE 0.8 reads "provisional" in
 * both places, never "sufficient" in one of them.
 *
 *   not_assessed  — no independent evidence (n = 0, or prior only)
 *   insufficient  — n < SUBJECT_THETA_MIN_ITEMS (4)
 *   provisional   — SE > SE_STOP (0.5) or unknown, a floor/ceiling bound,
 *                   not converged, or fewer than 2 distinct skills
 *   sufficient    — otherwise
 *
 * No new cut-offs: the item floor and the SE ceiling mirror the engine's
 * own constants in @aivo/adaptive-baseline (twin-tested), and the
 * two-skill rule is the contract's (§4). Pure; never throws.
 */
import type {
  EvidenceSufficiencyLevel,
  SubjectMeasurement,
  SubjectMeasurementSufficiency,
} from "@aivo/aivo-intelligence-contracts";

/** Bump on ANY change to the levels, the reasons or the rules below. */
export const EVIDENCE_SUFFICIENCY_VERSION = "evidence-sufficiency/1";

/** Mirrors @aivo/adaptive-baseline `SUBJECT_THETA_MIN_ITEMS` (twin-tested). */
export const SUFFICIENCY_MIN_INDEPENDENT_ITEMS = 4;

/** Mirrors @aivo/adaptive-baseline `SE_STOP` (twin-tested). */
export const SUFFICIENCY_MAX_STANDARD_ERROR = 0.5;

/** Contract §4: fewer than two distinct skills is at most provisional. */
export const SUFFICIENCY_MIN_DISTINCT_SKILLS = 2;

/**
 * How old a baseline's evidence may be before it reads as stale (contract
 * §9 Q9 — moved here from recommendation-svc's REBASELINE_MAX_AGE_DAYS so the
 * re-baseline trigger and the profile's "stale evidence" state share one
 * window). Provisional pending product sign-off.
 */
export const BASELINE_EVIDENCE_MAX_AGE_DAYS = 90;

/** Machine reasons (copy lives in i18n catalogs). */
export const EVIDENCE_SUFFICIENCY_REASONS = [
  "no_independent_evidence",
  "below_min_items",
  "no_standard_error",
  "se_above_stop",
  "floor_bound",
  "ceiling_bound",
  "not_converged",
  "few_distinct_skills",
] as const;
export type EvidenceSufficiencyReason = (typeof EVIDENCE_SUFFICIENCY_REASONS)[number];

/** The estimate facts the evaluator reads (a kernel `SubjectEstimate` fits). */
export type SufficiencyEvidence = Pick<
  SubjectMeasurement,
  | "basis"
  | "independentCount"
  | "standardError"
  | "floorBound"
  | "ceilingBound"
  | "converged"
  | "distinctSkills"
>;

export interface EvidenceSufficiency extends SubjectMeasurementSufficiency {
  level: EvidenceSufficiencyLevel;
  reasons: EvidenceSufficiencyReason[];
  version: typeof EVIDENCE_SUFFICIENCY_VERSION;
}

function result(level: EvidenceSufficiencyLevel, reasons: EvidenceSufficiencyReason[]): EvidenceSufficiency {
  return { level, reasons, version: EVIDENCE_SUFFICIENCY_VERSION };
}

/** Evaluate one subject's evidence. Every provisional reason is listed, not just the first. */
export function assessEvidenceSufficiency(e: SufficiencyEvidence): EvidenceSufficiency {
  const n = Number.isFinite(e.independentCount) ? Math.max(0, e.independentCount) : 0;
  if (e.basis === "prior_only" || n === 0) return result("not_assessed", ["no_independent_evidence"]);
  if (e.basis !== "estimated" || n < SUFFICIENCY_MIN_INDEPENDENT_ITEMS) {
    return result("insufficient", ["below_min_items"]);
  }

  const reasons: EvidenceSufficiencyReason[] = [];
  if (e.standardError === null || !Number.isFinite(e.standardError)) reasons.push("no_standard_error");
  else if (e.standardError > SUFFICIENCY_MAX_STANDARD_ERROR) reasons.push("se_above_stop");
  if (e.floorBound) reasons.push("floor_bound");
  if (e.ceilingBound) reasons.push("ceiling_bound");
  if (!e.converged) reasons.push("not_converged");
  if (!(e.distinctSkills >= SUFFICIENCY_MIN_DISTINCT_SKILLS)) reasons.push("few_distinct_skills");
  return reasons.length > 0 ? result("provisional", reasons) : result("sufficient", []);
}
