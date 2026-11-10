/**
 * Platform placement review of a learner's adaptive-profile revisions
 * (assessment-svc `learner_adaptive_profiles`). Shared by the audited
 * /api/platform/learners/:id/profile-revisions routes and the drawer section:
 * wire shapes, the support-reason header codec, and the field-minimising
 * adapter that keeps the raw revision row (evidence ids, provenance,
 * parent-reported context) on the server.
 */

export type ProfileRevisionStatus = "pending_review" | "approved" | "superseded";
export type ProfileReviewAction = "approve" | "reject";

export interface LearnerProfileRevisionSummary {
  id: string;
  profileVersion: number;
  revisionReason: string;
  reviewStatus: string;
  createdAt: string | null;
  reviewedAt: string | null;
}

/** Compact view of a pending revision's synthesized assertions. */
export interface LearnerProfileRevisionDetail {
  id: string;
  profileVersion: number;
  revisionReason: string;
  reviewStatus: string;
  synthesisVersion: string | null;
  createdAt: string | null;
  strengths: string[];
  interests: string[];
  regulationSupports: string[];
  sensoryAccessNeeds: string[];
  accommodations: Array<{ accommodation: string; required: boolean }>;
  contradictions: string[];
  hypotheses: string[];
  limitations: string[];
}

export interface LearnerProfileRevisions {
  revisions: LearnerProfileRevisionSummary[];
  /** Latest pending_review revision, if any. */
  pending: LearnerProfileRevisionDetail | null;
  /** The revision that governs placement today, if any. */
  governing: { id: string; profileVersion: number; effectiveAt: string | null } | null;
}

/** assessment-svc caps the review note; the web reviewer caps the reason. */
export const SUPPORT_REASON_MAX = 500;
export const REVIEW_NOTE_MAX = 2000;
export const SUPPORT_REASON_HEADER = "x-support-reason";

/**
 * HTTP header values are ByteStrings, so the reason travels percent-encoded
 * UTF-8 (assessment-svc `supportReasonFrom` decodes it). Lone surrogates
 * would make encodeURIComponent throw, so they become U+FFFD first.
 */
export function encodeSupportReason(reason: string): string {
  return encodeURIComponent(
    reason.replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, "\uFFFD"),
  );
}

/** Decode + normalise a received reason; "" when absent or blank. */
export function decodeSupportReason(raw: string | null | undefined): string {
  if (!raw) return "";
  let value = raw;
  try {
    value = decodeURIComponent(raw);
  } catch {
    // Not percent-encoding: keep the value as sent (assessment-svc parity).
  }
  return value.trim().slice(0, SUPPORT_REASON_MAX);
}

const str = (v: unknown): string | null => (typeof v === "string" ? v : null);
const strings = (v: unknown): string[] =>
  Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x.trim() !== "") : [];

export function adaptRevisionSummary(w: any): LearnerProfileRevisionSummary {
  return {
    id: String(w?.id ?? ""),
    profileVersion: Number(w?.profileVersion ?? 0),
    revisionReason: String(w?.revisionReason ?? ""),
    reviewStatus: String(w?.reviewStatus ?? ""),
    createdAt: str(w?.createdAt),
    reviewedAt: str(w?.reviewedAt),
  };
}

export function adaptRevisionDetail(w: any): LearnerProfileRevisionDetail {
  const sp = w?.synthesisProfile && typeof w.synthesisProfile === "object" ? w.synthesisProfile : {};
  return {
    id: String(w?.id ?? ""),
    profileVersion: Number(w?.profileVersion ?? 0),
    revisionReason: String(w?.revisionReason ?? ""),
    reviewStatus: String(w?.reviewStatus ?? ""),
    synthesisVersion: str(w?.synthesisVersion),
    createdAt: str(w?.createdAt),
    strengths: strings(sp.strengths),
    interests: strings(sp.interestsAndMotivators),
    regulationSupports: strings(sp.regulationSupports),
    sensoryAccessNeeds: strings(sp.sensoryAccessNeeds),
    accommodations: Array.isArray(w?.accommodations)
      ? w.accommodations
          .filter((a: any) => typeof a?.accommodation === "string" && a.accommodation.trim() !== "")
          .map((a: any) => ({ accommodation: a.accommodation as string, required: a.required === true }))
      : [],
    contradictions: Array.isArray(sp.contradictions)
      ? sp.contradictions.map((c: any) => c?.summary).filter((s: unknown): s is string => typeof s === "string" && s !== "")
      : [],
    hypotheses: Array.isArray(sp.hypotheses)
      ? sp.hypotheses.map((h: any) => h?.text).filter((s: unknown): s is string => typeof s === "string" && s !== "")
      : [],
    limitations: strings(sp.limitations),
  };
}
