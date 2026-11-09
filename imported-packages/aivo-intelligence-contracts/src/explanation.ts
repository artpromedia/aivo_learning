/**
 * Adaptation explanation contract (V1.3 additive).
 *
 * One shared shape for every "why" surface — Why this lesson? / Why this
 * tutor? / Why this difficulty? / Support applied / What changed? / What
 * happens next? / the session adaptation receipt — on web and mobile, for
 * learners and for authorized adults.
 *
 * Honesty rules (binding):
 * - `reasonCodes` come ONLY from the closed 12-code library below. Human copy
 *   is derived from the code; free-text reasons are not part of the contract.
 * - `learnerSafeExplanation` is simple and safe: no scores, no percentages,
 *   no clinical or diagnostic words, no internal identifiers
 *   (see LEARNER_SAFE_BANNED_PATTERNS / validateLearnerSafeExplanation).
 * - `adultExplanation` includes provenance and uncertainty; supported and
 *   independent evidence stay separate via `evidenceChannels`.
 * - Fallbacks are stated honestly: a `service_fallback` decision must carry
 *   `fallbackReason`, runs at a fixed level, and never writes profile data.
 * - Every decision pins the persisted revisions that produced it
 *   (`profileRevision`, `curriculumVersion`, `modelVersion`); unknown is
 *   `null`, never fabricated.
 * - No emotion inference and no diagnosis: none of the codes or copy may
 *   claim AIVO read a feeling or diagnosed a condition.
 */
import type { EvidenceChannel } from "./vocabulary.js";

/* ------------------------- Reason-code library ------------------------ */

/** The canonical 12-code adaptation reason library (closed; additive only in V2). */
export const EXPLANATION_REASON_CODES = [
  "PREREQ_BRIDGE",
  "CURRICULUM_ASSIGN",
  "MASTERY_GAP",
  "RETRIEVAL_PRACTICE",
  "RECENT_DIFFICULTY",
  "A11Y_PREFERENCE",
  "ACCOM_APPROVED",
  "INTEREST_APPLIED",
  "INDEP_SUPPORT_GAP",
  "EVIDENCE_STALE",
  "EVIDENCE_LOW",
  "SERVICE_FALLBACK",
] as const;
export type ExplanationReasonCode = (typeof EXPLANATION_REASON_CODES)[number];

/** Plain-language gloss per code (adult-register; learner copy is authored per surface). */
export const EXPLANATION_REASON_GLOSS: Readonly<Record<ExplanationReasonCode, string>> = {
  PREREQ_BRIDGE: "Reteach a prerequisite one step back before retrying",
  CURRICULUM_ASSIGN: "Assigned by the class or district curriculum plan",
  MASTERY_GAP: "Practice targets a specific gap in independent mastery",
  RETRIEVAL_PRACTICE: "Spaced review of something learned earlier",
  RECENT_DIFFICULTY: "Recent misses lowered difficulty one notch",
  A11Y_PREFERENCE: "A learner accessibility preference shaped the format",
  ACCOM_APPROVED: "An approved IEP/504 accommodation was applied",
  INTEREST_APPLIED: "Learner interest shapes examples, never difficulty",
  INDEP_SUPPORT_GAP: "Independent and supported results differ, practicing solo",
  EVIDENCE_STALE: "Evidence too old, re-checking before assuming",
  EVIDENCE_LOW: "Not enough evidence yet, still exploring what fits",
  SERVICE_FALLBACK: "A simpler lesson ran because a service was degraded",
};

/* ---------------------------- Decision types -------------------------- */

export const EXPLANATION_DECISION_TYPES = [
  "lesson_selection",
  "tutor_selection",
  "difficulty_adjustment",
  "support_applied",
  "mid_lesson_change",
  "next_step",
  "session_fallback",
] as const;
export type ExplanationDecisionType = (typeof EXPLANATION_DECISION_TYPES)[number];

/* ------------------------- Confidence & freshness --------------------- */

/**
 * Confidence is ALWAYS a text label on every surface (design rule: never a
 * bare number for families or learners).
 */
export const EXPLANATION_CONFIDENCE_LABELS = ["high_confidence", "early_signal", "needs_more_evidence"] as const;
export type ExplanationConfidenceLabel = (typeof EXPLANATION_CONFIDENCE_LABELS)[number];

export const EVIDENCE_FRESHNESS = ["fresh", "aging", "insufficient"] as const;
export type EvidenceFreshness = (typeof EVIDENCE_FRESHNESS)[number];

/* ------------------------------ The record ---------------------------- */

export interface AdaptationExplanation {
  /** Stable id of the underlying persisted decision (never a DB row id leaked to learners — surfaces show it to adults/devs only). */
  decisionId: string;
  learnerId: string;
  sessionId: string | null;
  decisionType: ExplanationDecisionType;
  /** Closed-library codes; at least one. */
  reasonCodes: readonly ExplanationReasonCode[];
  /** Simple, safe, encouraging; validated by validateLearnerSafeExplanation. */
  learnerSafeExplanation: string;
  /** Includes provenance and uncertainty; may name curriculum codes and evidence dates. */
  adultExplanation: string;
  /** Pointers to the evidence rows/events behind the decision (opaque refs, not raw evidence). */
  evidenceRefs: readonly string[];
  /** Which channels the evidence came from; supported and independent are never blended. */
  evidenceChannels: readonly EvidenceChannel[];
  /** Curriculum target the decision serves (e.g. "4.NF.1"), or null when none. */
  curriculumTarget: string | null;
  /** Access-plan version applied (approved accommodations), or null. */
  accessPlan: string | null;
  /** Mastery outcome the decision expects to move, stated as a target, or null. */
  masteryOutcome: string | null;
  confidence: ExplanationConfidenceLabel;
  /** One-sentence uncertainty statement for adults (what AIVO is unsure about), or null when confidence is high. */
  uncertainty: string | null;
  freshness: EvidenceFreshness;
  /** Persisted profile revision the decision was made against; null = truthfully unknown, never fabricated. */
  profileRevision: string | null;
  curriculumVersion: string | null;
  /** Serving model/policy version (e.g. a policy-registry id); null = truthfully unknown. */
  modelVersion: string | null;
  /** Required when decisionType is session_fallback or SERVICE_FALLBACK is a reason code. */
  fallbackReason: string | null;
  createdAt: string;
}

/* ------------------------------ Validation ---------------------------- */

/**
 * Words and shapes that must never appear in learner-facing explanation copy:
 * scores/percentages, clinical or diagnostic language, emotion inference,
 * internal identifiers.
 */
export const LEARNER_SAFE_BANNED_PATTERNS: readonly RegExp[] = [
  /\d+\s*%/,
  /\b(score|scored|percentile|deficit|deficient)\b/i,
  /\b(diagnos\w+|disorder|clinical|symptom|impair\w+)\b/i,
  /\b(behind|failing|low-functioning|below (grade|normal))\b/i,
  /\b(emotion\w*|frustrat\w+|anxious|anxiety|meltdown)\b/i,
  /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i, // raw UUIDs
];

export function validateLearnerSafeExplanation(text: string): string[] {
  const problems: string[] = [];
  if (!text.trim()) problems.push("learnerSafeExplanation must not be empty");
  for (const re of LEARNER_SAFE_BANNED_PATTERNS) {
    if (re.test(text)) problems.push(`learner-safe copy violates ${re}`);
  }
  return problems;
}

export function isExplanationReasonCode(v: string): v is ExplanationReasonCode {
  return (EXPLANATION_REASON_CODES as readonly string[]).includes(v);
}

/** Structural + honesty validation of a full explanation record. */
export function validateAdaptationExplanation(e: AdaptationExplanation): string[] {
  const problems: string[] = [];
  if (!e.decisionId) problems.push("decisionId required");
  if (!e.learnerId) problems.push("learnerId required");
  if (!(EXPLANATION_DECISION_TYPES as readonly string[]).includes(e.decisionType)) {
    problems.push(`unknown decisionType ${e.decisionType}`);
  }
  if (e.reasonCodes.length === 0) problems.push("at least one reason code required");
  for (const c of e.reasonCodes) {
    if (!isExplanationReasonCode(c)) problems.push(`reason code ${c} is not in the closed library`);
  }
  problems.push(...validateLearnerSafeExplanation(e.learnerSafeExplanation));
  if (!e.adultExplanation.trim()) problems.push("adultExplanation must not be empty");
  const isFallback = e.decisionType === "session_fallback" || e.reasonCodes.includes("SERVICE_FALLBACK");
  if (isFallback && !e.fallbackReason) problems.push("fallback decisions must state fallbackReason honestly");
  if (e.confidence !== "high_confidence" && e.uncertainty === null) {
    problems.push("non-high confidence requires an uncertainty statement for adults");
  }
  if (!(EVIDENCE_FRESHNESS as readonly string[]).includes(e.freshness)) problems.push(`unknown freshness ${e.freshness}`);
  const chans = new Set(e.evidenceChannels);
  if (e.evidenceChannels.length !== chans.size) problems.push("duplicate evidence channels");
  return problems;
}
