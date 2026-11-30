import type { BrainProfile } from "@/lib/contracts/types";

export const BRAIN_CONSENT_VERSION = "brain-review-consent-v1";
export const BRAIN_RAI_VERSION = "brain-review-rai-v1";

export interface BrainReviewRevision {
  brainId: string;
  brainVersion: number;
  profileRevisionId: string | null;
  profileVersion: number | null;
}

export interface ParentBrainDecision {
  revision: BrainReviewRevision;
  decision: "approved" | "declined";
  consentGiven: boolean;
  raiAcknowledged: boolean;
  consentVersion: string;
  raiVersion: string;
}

export interface ParentBrainDecisionReceipt extends ParentBrainDecision {
  id: string;
  learnerId: string;
  version: number;
}

export interface ParentBrainReviewProfile extends BrainProfile {
  reviewRevision: BrainReviewRevision | null;
  reviewStatus: string | null;
}

export function readBrainReviewRevision(value: unknown): BrainReviewRevision | null {
  if (!value || typeof value !== "object") return null;
  const { brainId, brainVersion, profileRevisionId, profileVersion } = value as BrainReviewRevision;
  if (typeof brainId !== "string" || !brainId.trim() || brainId.length > 128 ||
      !Number.isSafeInteger(brainVersion) || brainVersion < 1 ||
      !(profileRevisionId === null && profileVersion === null ||
        typeof profileRevisionId === "string" && !!profileRevisionId.trim() &&
        profileRevisionId.length <= 128 && typeof profileVersion === "number" &&
        Number.isSafeInteger(profileVersion) && profileVersion >= 1)) return null;
  return { brainId, brainVersion, profileRevisionId, profileVersion };
}

export function readParentBrainDecision(value: unknown): ParentBrainDecision | null {
  if (!value || typeof value !== "object") return null;
  const candidate = value as ParentBrainDecision;
  const revision = readBrainReviewRevision(candidate.revision);
  const { decision, consentGiven, raiAcknowledged, consentVersion, raiVersion } = candidate;
  if (!revision || (decision !== "approved" && decision !== "declined") ||
      typeof consentGiven !== "boolean" || typeof raiAcknowledged !== "boolean" ||
      consentVersion !== BRAIN_CONSENT_VERSION || raiVersion !== BRAIN_RAI_VERSION ||
      (decision === "approved" && (!consentGiven || !raiAcknowledged))) return null;
  return { revision, decision, consentGiven, raiAcknowledged, consentVersion, raiVersion };
}

export function makeParentBrainDecision(
  revision: BrainReviewRevision,
  decision: ParentBrainDecision["decision"],
  consentGiven: boolean,
  raiAcknowledged: boolean,
): ParentBrainDecision {
  return { revision, decision, consentGiven, raiAcknowledged, consentVersion: BRAIN_CONSENT_VERSION, raiVersion: BRAIN_RAI_VERSION };
}

export function sameParentBrainDecision(a: ParentBrainDecision, b: ParentBrainDecision): boolean {
  return a.revision.brainId === b.revision.brainId && a.revision.brainVersion === b.revision.brainVersion &&
    a.revision.profileRevisionId === b.revision.profileRevisionId && a.revision.profileVersion === b.revision.profileVersion &&
    a.decision === b.decision && a.consentGiven === b.consentGiven && a.raiAcknowledged === b.raiAcknowledged &&
    a.consentVersion === b.consentVersion && a.raiVersion === b.raiVersion;
}

export function profileWithParentDecision(
  profile: ParentBrainReviewProfile | undefined,
  receipt: ParentBrainDecisionReceipt | undefined,
): ParentBrainReviewProfile | undefined {
  const revision = profile?.reviewRevision;
  if (!receipt || !profile || !revision || profile.learnerId !== receipt.learnerId ||
      revision.brainId !== receipt.revision.brainId || revision.brainVersion !== receipt.revision.brainVersion ||
      revision.profileRevisionId !== receipt.revision.profileRevisionId ||
      revision.profileVersion !== receipt.revision.profileVersion) return profile;

  return {
    ...profile,
    reviewRevision: { ...revision, brainVersion: receipt.version },
    reviewStatus: receipt.decision,
    status: receipt.decision === "approved" ? "approved" : "pending_review",
  };
}
