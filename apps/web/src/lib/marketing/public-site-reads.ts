/**
 * D15 Area 6 (Public site) — typed, governed reads for Codex's public-site
 * screens (BRIEF §3.8, Choices 13–17, MT-5).
 *
 * Pure data layer: no React, no UI copy invention, no paraphrasing of governed
 * claims. Every public claim comes verbatim from @aivo/public-claims-registry
 * and every parent account passes @aivo/case-study-kit's publication safety
 * gate.
 */
import { mayRender, type PublicClaimRecord } from "@aivo/public-claims-contract";
import { getClaim } from "@aivo/public-claims-registry";
import { getValidatedCaseStudyPayload } from "@aivo/case-study-kit/payload";
import {
  assertPublicationSafety,
  projectFamilyExperiences,
  type FamilyExperiencesPublication,
  type PublicationChannel,
} from "@aivo/case-study-kit/publication";

/** Owner decision B1.13 (2026-12-16): product name in text and logo alt text. */
export const PUBLIC_BRAND_NAME = "Aivo Learning" as const;

export type PublicClaimUnavailableReason = "missing" | "not_renderable" | "past_review";

export type PublicClaimReadResult =
  | {
      status: "available";
      claimId: string;
      text: string;
      disclosure: string | null;
      figures: PublicClaimRecord["figures"];
      verifiedAt: string | null;
      nextReviewAt: string | null;
      pastReview: boolean;
    }
  | {
      status: "unavailable";
      claimId: string;
      reason: PublicClaimUnavailableReason;
    };

export function isPastReview(record: PublicClaimRecord, now: Date): boolean {
  if (!record.nextReviewAt) return false;
  const reviewTs = Date.parse(record.nextReviewAt);
  if (Number.isNaN(reviewTs)) return false;
  return now.getTime() > reviewTs;
}

/**
 * Read a single governed claim verbatim from @aivo/public-claims-registry.
 * Returns `{ status: "unavailable" }` for missing, withdrawn, unverified,
 * expired, or (when `enforceReviewDate: true`, MT-5) past-review records.
 */
export function readGovernedPublicClaim(
  claimId: string,
  options: { now?: Date; enforceReviewDate?: boolean } = {},
): PublicClaimReadResult {
  const now = options.now ?? new Date();
  const record = getClaim(claimId);
  if (!record) {
    return { status: "unavailable", claimId, reason: "missing" };
  }
  if (!mayRender(record, now)) {
    return { status: "unavailable", claimId, reason: "not_renderable" };
  }
  const pastReview = isPastReview(record, now);
  if (options.enforceReviewDate && pastReview) {
    return { status: "unavailable", claimId, reason: "past_review" };
  }
  return {
    status: "available",
    claimId: record.claimId,
    text: record.publicText,
    disclosure: record.disclosure ?? null,
    figures: record.figures,
    verifiedAt: record.verifiedAt ?? null,
    nextReviewAt: record.nextReviewAt ?? null,
    pastReview,
  };
}

/**
 * Choice 15: Read the governed `pilot-summary` record (4-week observed averages,
 * source attribution, and mandatory self-assessed / no-comparison-group
 * disclosure). Never falls back to withdrawn `efficacy-metrics`.
 */
export function readPublicPilotSummary(
  options: { now?: Date; enforceReviewDate?: boolean } = {},
): PublicClaimReadResult {
  return readGovernedPublicClaim("pilot-summary", options);
}

/**
 * Choice 16: Project public family experiences and verified parent accounts
 * through @aivo/case-study-kit's publication safety gate. Composite/unverified
 * quotes are excluded automatically (`parentAccounts` stays empty until
 * verified guardian consent hashes exist).
 */
export function readPublicFamilyExperiences(
  channel: PublicationChannel = "marketing_web",
): FamilyExperiencesPublication {
  const payload = getValidatedCaseStudyPayload();
  const publication = projectFamilyExperiences(payload, { channel });
  assertPublicationSafety(publication);
  return publication;
}
