/**
 * FX10: the ZIP that sets the curriculum. Pure helpers shared by the web and
 * mobile parent onboarding (mobile imports via the `@/` alias).
 */
import type { AffiliationCandidate, AffiliationResolveResult } from "@/lib/api";
import type { Learner } from "@/lib/contracts/types";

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

export const CURRICULUM_REGION_MAX_LENGTH = 64;

/** The acknowledgement describes the canonical save, including a skipped district. */
export function curriculumNoticeKey(scope?: Learner["curriculumScope"]):
  "countryOnlyNotice" | "regionalStandardsNotice" | "curriculumPendingNotice" | null {
  switch (scope) {
    case "country": return "countryOnlyNotice";
    case "region": return "regionalStandardsNotice";
    case "unresolved": return "curriculumPendingNotice";
    default: return null;
  }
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
