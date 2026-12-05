/**
 * FX10: the ZIP that sets the curriculum. Pure helpers shared by the web and
 * mobile parent onboarding (mobile imports via the `@/` alias).
 */
import type { AffiliationCandidate, AffiliationResolveResult } from "@/lib/api";

/** US five-digit ZIP (ZIP+4 accepted, normalized to the five digits). */
export function normalizeUsZip(raw: string): string | null {
  const m = /^\s*(\d{5})(?:-\d{4})?\s*$/.exec(raw);
  return m ? m[1]! : null;
}

/** ISO 3166-1 alpha-2, the shape identity-svc accepts for `country`. */
export function normalizeCountry(raw: string): string | null {
  const c = raw.trim().toUpperCase();
  return /^[A-Z]{2}$/.test(c) && c !== "US" ? c : null;
}

/** Max length accepted by identity-svc for `region` (DV7 / AG5). */
export const REGION_MAX_LENGTH = 100;

export type RegionParse = { ok: true; value: string | undefined } | { ok: false };

/**
 * Province, state or region for non-US countries (DV7 / AG5).
 * Optional when empty; rejects > 100 chars or ASCII control characters to
 * match identity-svc's `invalid_region` validation.
 */
export function normalizeRegion(raw: string): RegionParse {
  if (raw.length > REGION_MAX_LENGTH || /[\u0000-\u001f\u007f]/.test(raw)) {
    return { ok: false };
  }
  const trimmed = raw.trim();
  return { ok: true, value: trimmed ? trimmed : undefined };
}

/**
 * Location fields sent when creating a learner. Never injects a silent "US":
 * `country: "US"` is only sent when the parent entered a valid 5-digit US ZIP.
 */
export function buildLearnerLocationPayload(input: {
  outsideUs: boolean;
  zip5: string | null;
  countryCode: string | null;
  region?: string;
}): { zipCode?: string; country?: string; region?: string } {
  if (input.outsideUs) {
    if (!input.countryCode) return {};
    return input.region ? { country: input.countryCode, region: input.region } : { country: input.countryCode };
  }
  if (!input.zip5) return {};
  return { zipCode: input.zip5, country: "US" };
}

export type DistrictChoice =
  | { kind: "none" }
  | { kind: "confirm"; candidate: AffiliationCandidate }
  | { kind: "pick"; candidates: AffiliationCandidate[] };

/**
 * What the parent is asked after the server resolves the ZIP. Several
 * districts → ranked picker (server confidence order, never re-ranked by the
 * client); one district the server wants confirmed (e.g. a PO-box ZIP) → a
 * confirm card; one confident district or none → nothing to ask.
 */
export function districtChoiceOf(result: AffiliationResolveResult | null | undefined): DistrictChoice {
  const candidates = (result?.candidates ?? []).filter((c) => c.districtId && c.districtName);
  if (candidates.length > 1) {
    return { kind: "pick", candidates: [...candidates].sort((a, b) => b.confidence - a.confidence) };
  }
  if (candidates.length === 1 && result?.requiresConfirmation) {
    return { kind: "confirm", candidate: candidates[0]! };
  }
  return { kind: "none" };
}
