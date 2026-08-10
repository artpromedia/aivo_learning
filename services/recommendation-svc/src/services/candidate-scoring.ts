/**
 * Candidate confidence scoring + ranking (Workstream A7, GL-A7-2).
 *
 * Replaces the count-proxy (`0.5 + 0.1 × evidenceCount`) that treated ten
 * weak signals as more convincing than three strong ones and ignored the
 * per-item `weight` the evidence already carried.
 *
 * The score is a shrunk mean of per-item evidence strengths: a Beta-style
 * prior (0.5, pseudo-count 2) pulls small evidence sets toward "uncertain",
 * and the cap keeps the floor policy honest — a rule engine can never claim
 * near-certainty. This is principled aggregation, NOT outcome-calibrated
 * probability: true calibration requires the decision→outcome pairs now
 * accumulating in adaptive_policy_outcomes (GL-A7-3), and any recalibration
 * must bump SCORING_VERSION so historical confidences stay interpretable.
 */
import type { RecommendationEvidence } from "./types.js";

/** Bump on ANY change to the scoring function or its constants. */
export const SCORING_VERSION = "evidence-shrinkage/1.0.0";

const PRIOR = 0.5;
const PRIOR_WEIGHT = 2;
const CONFIDENCE_CAP = 0.95;
/** Strength for evidence that carries no weight and no signal confidence. */
const DEFAULT_STRENGTH = 0.6;

/** Per-item strength in [0,1]: explicit weight > signal confidence > default. */
export function evidenceStrength(item: RecommendationEvidence): number {
  if (typeof item.weight === "number" && item.weight >= 0 && item.weight <= 1) {
    return item.weight;
  }
  const metaConfidence = item.metadata?.confidence;
  if (
    typeof metaConfidence === "number" &&
    metaConfidence >= 0 &&
    metaConfidence <= 1
  ) {
    return metaConfidence;
  }
  return DEFAULT_STRENGTH;
}

/**
 * Shrunk mean of evidence strengths. Empty evidence returns the prior —
 * never invents confidence from nothing.
 */
export function calibratedConfidence(evidence: RecommendationEvidence[]): number {
  const strengths = evidence.map(evidenceStrength);
  const sum = strengths.reduce((acc, s) => acc + s, 0);
  const score = (PRIOR * PRIOR_WEIGHT + sum) / (PRIOR_WEIGHT + strengths.length);
  return Math.min(CONFIDENCE_CAP, Math.round(score * 10000) / 10000);
}

/**
 * Rank candidates for presentation: highest confidence first; ties broken
 * by type (stable, deterministic — same input, same order).
 */
export function rankRecommendations<T extends { confidence: number; type: string }>(
  recommendations: T[],
): T[] {
  return [...recommendations].sort(
    (a, b) => b.confidence - a.confidence || a.type.localeCompare(b.type),
  );
}
