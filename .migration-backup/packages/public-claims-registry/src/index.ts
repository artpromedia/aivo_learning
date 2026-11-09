/**
 * @aivo/public-claims-registry — typed access to the governed public-claim records.
 *
 * records.json is the single source of truth. Public surfaces call
 * `renderableClaims()` / `getClaim()` and render `publicText` verbatim — never
 * paraphrases. The check-public-claims release gate reads the same file and
 * fails the build on expired records, prohibited wording, or renderings that
 * do not match a claim's approved localizedText.
 */
import {
  isExpired,
  mayRender,
  validateRecord,
  type PublicClaimRecord,
} from "@aivo/public-claims-contract";
import raw from "./records.json" with { type: "json" };

export interface ClaimsRegistryDocument {
  registryVersion: string;
  sourceSha: string;
  records: PublicClaimRecord[];
}

export const CLAIMS_REGISTRY = raw as unknown as ClaimsRegistryDocument;

export const PUBLIC_CLAIMS: readonly PublicClaimRecord[] = CLAIMS_REGISTRY.records;

export function getClaim(claimId: string): PublicClaimRecord | undefined {
  return PUBLIC_CLAIMS.find((r) => r.claimId === claimId);
}

/** Records public surfaces may render right now. */
export function renderableClaims(now: Date = new Date()): PublicClaimRecord[] {
  return PUBLIC_CLAIMS.filter((r) => mayRender(r, now));
}

/** Expired records: the build gate fails when this is non-empty. */
export function expiredClaims(now: Date = new Date()): PublicClaimRecord[] {
  return PUBLIC_CLAIMS.filter((r) => isExpired(r, now));
}

/** Structural problems across the registry: the build gate fails when non-empty. */
export function registryProblems(): { claimId: string; problems: string[] }[] {
  const out: { claimId: string; problems: string[] }[] = [];
  const seen = new Set<string>();
  for (const record of PUBLIC_CLAIMS) {
    if (seen.has(record.claimId)) out.push({ claimId: record.claimId, problems: ["duplicate claimId"] });
    seen.add(record.claimId);
    const problems = validateRecord(record);
    if (problems.length > 0) out.push({ claimId: record.claimId, problems });
  }
  return out;
}

/** Approved renderings of a claim for a locale (empty when none are approved). */
export function approvedTexts(claimId: string, locale: string): readonly string[] {
  return getClaim(claimId)?.localizedText[locale] ?? [];
}
