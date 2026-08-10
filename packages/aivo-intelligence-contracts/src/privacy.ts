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

/** Purposes a consent type authorizes; empty for unknown types (fail closed). */
export function purposesForConsentType(consentType: string): readonly DataPurpose[] {
  return CONSENT_TYPE_PURPOSES[consentType] ?? [];
}
