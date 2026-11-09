/**
 * Privacy purposes and consent effective periods (Workstream A3,
 * GL-A3-1/2). Machine-enforced purpose vocabulary — the charter's six
 * distinct purposes — plus the effective-period shape every consent grant
 * carries. Zero-dependency; runtime schema in `./schema`.
 */

/** The charter's six machine-enforced data purposes. Closed vocabulary. */
export const DATA_PURPOSES = [
  "runtime-personalization",
  "tenant-service-improvement",
  "cross-tenant-model-training",
  "research",
  "safety-incident-review",
  "legal-hold",
] as const;
export type DataPurpose = (typeof DATA_PURPOSES)[number];

/**
 * Known consent types → the purposes they authorize. A consent type outside
 * this map authorizes NOTHING by default (fail closed); services may narrow
 * but never widen.
 */
export const CONSENT_TYPE_PURPOSES: Readonly<Record<string, readonly DataPurpose[]>> = {
  child_data_collection: ["runtime-personalization"],
  ai_personalization: ["runtime-personalization"],
  service_improvement: ["tenant-service-improvement"],
  model_training: ["cross-tenant-model-training"],
  research_participation: ["research"],
} as const;

/** One purpose authorization with its effective period. */
export interface PurposeGrant {
  purpose: DataPurpose;
  /** RFC3339 — when the authorization begins. */
  effectiveFrom: string;
  /** RFC3339 — absent means open-ended until revoked. */
  effectiveUntil?: string;
  /** e.g. "consent", "legitimate-interest", "legal-obligation". */
  lawfulBasis?: string;
  /** ISO country/region the grant was collected under. */
  jurisdiction?: string;
}

/**
 * Is the grant active at `at` (RFC3339)? Expired or not-yet-effective
 * grants authorize nothing — the check every purpose gate uses.
 */
export function isPurposeActive(grant: PurposeGrant, at: string): boolean {
  if (at < grant.effectiveFrom) return false;
  if (grant.effectiveUntil !== undefined && at >= grant.effectiveUntil) return false;
  return true;
}

/**
 * Whole-learner (health & SEL) parent/student consent is one ledger type per
 * district-policy topic — `whole_learner.<topic>` — resolved by PREFIX: every
 * such type authorizes same-learner runtime personalization and nothing
 * else (sensitive answers are never training or analytics data). Twin of
 * data-governance-svc's consent-store rule.
 */
export const WHOLE_LEARNER_CONSENT_TYPE_PREFIX = "whole_learner.";
const WHOLE_LEARNER_CONSENT_PURPOSES: readonly DataPurpose[] = ["runtime-personalization"];

/** Purposes a consent type authorizes; empty for unknown types (fail closed). */
export function purposesForConsentType(consentType: string): readonly DataPurpose[] {
  const exact = CONSENT_TYPE_PURPOSES[consentType];
  if (exact) return exact;
  if (consentType.startsWith(WHOLE_LEARNER_CONSENT_TYPE_PREFIX) && consentType.length > WHOLE_LEARNER_CONSENT_TYPE_PREFIX.length) {
    return WHOLE_LEARNER_CONSENT_PURPOSES;
  }
  return [];
}

/**
 * Product-policy denial for PRIVATE LEARNER INFORMATION and its derivatives.
 *
 * The finalized legal policy (Privacy §1/§9, Terms §11, COPPA §15, FERPA §12)
 * is stronger than any consent grant: a learner's private records — answers,
 * profiles, transcripts, uploads, embeddings, export bundles, and anything
 * derived from them, de-identified or not — may NEVER be used to train or
 * evaluate a shared model, to personalize another learner, or for unrelated
 * research. These purposes are therefore forbidden for private learner data
 * regardless of what a `model_training` or `research_participation` consent
 * grant would otherwise authorize. Removing names is not an exemption, and a
 * legacy or queued grant cannot bypass this rule.
 *
 * The purpose *vocabulary* still contains `cross-tenant-model-training` and
 * `research` because licensed public/synthetic/non-learner corpora legitimately
 * use them; this gate governs LEARNER-PRIVATE data specifically.
 */
export const LEARNER_PRIVATE_FORBIDDEN_PURPOSES: readonly DataPurpose[] = [
  "cross-tenant-model-training",
  "research",
] as const;

/**
 * May private learner information (or a derivative of it) be used for `purpose`?
 * Fails closed for the forbidden shared-reuse purposes above. Same-learner
 * runtime personalization and the narrow non-identifying operational
 * improvement purpose remain allowed; safety-incident-review and legal-hold
 * are lawful-basis purposes, not reuse.
 */
export function mayUseLearnerPrivateDataForPurpose(purpose: DataPurpose): boolean {
  return !LEARNER_PRIVATE_FORBIDDEN_PURPOSES.includes(purpose);
}

/**
 * The purposes a consent type authorizes FOR PRIVATE LEARNER DATA — i.e.
 * `purposesForConsentType` with the product-policy denial applied. A
 * `model_training` or `research_participation` grant therefore authorizes
 * NOTHING for a learner's private records (fail closed), which is how the
 * confidentiality rule survives a legacy consent flag.
 */
export function authorizedLearnerDataPurposes(consentType: string): readonly DataPurpose[] {
  return purposesForConsentType(consentType).filter(mayUseLearnerPrivateDataForPurpose);
}
