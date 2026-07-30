/**
 * Approved learner-adaptive-profile revisions as brain-clone input (ADR 0009 §6).
 *
 * The clone's primary input is a HUMAN-APPROVED synthesized profile revision
 * (assessment-svc `learner_adaptive_profiles`): its access profile, required
 * accommodations, strengths/interests, regulation supports, and evidence
 * sufficiency — the assessments' CONTENTS with field-level provenance, not
 * bare row ids. When assessment-svc is unconfigured (PGlite/self-contained
 * topology) the clone falls back to its legacy local inputs, minus the
 * retired score-derived functioning level.
 */
import { serviceBaseUrl } from "@/lib/services/registry";

export interface ApprovedProfileRevision {
  id: string;
  profileVersion: number;
  bundleSnapshotId: string | null;
  accessProfile: Record<string, unknown>;
  cognitiveProfile: Record<string, unknown>;
  accommodations: Array<{ source?: string; accommodation?: string; required?: boolean; confidence?: number }>;
  synthesisProfile: {
    sensoryAccessNeeds?: string[];
    regulationSupports?: string[];
    strengths?: string[];
    interestsAndMotivators?: string[];
    evidenceSufficiency?: Array<{ domain: string; level: string }>;
    [key: string]: unknown;
  };
  fieldProvenance: Record<string, unknown>;
}

/**
 * Fetch the latest APPROVED revision from assessment-svc. Returns null when
 * the service is unconfigured, the internal token is absent, or no approved
 * revision exists — the caller falls back to legacy inputs. Never throws.
 */
export async function fetchApprovedProfileRevision(
  learnerId: string,
): Promise<ApprovedProfileRevision | null> {
  const base = serviceBaseUrl("assessment");
  const token = process.env.INTERNAL_SERVICE_TOKEN;
  if (!base || !token) return null;
  try {
    const res = await fetch(
      `${base}/api/assessments/learner/${encodeURIComponent(learnerId)}/profile/revisions/latest?status=approved`,
      {
        headers: {
          "x-service-token": token,
          "x-internal-service": "web-bff",
        },
      },
    );
    if (!res.ok) return null;
    const body = (await res.json()) as { revision?: Record<string, unknown> };
    const r = body.revision;
    if (!r || typeof r !== "object" || !r.id) return null;
    return {
      id: String(r.id),
      profileVersion: Number(r.profileVersion ?? 0),
      bundleSnapshotId: (r.bundleSnapshotId as string) ?? null,
      accessProfile: (r.accessProfile as Record<string, unknown>) ?? {},
      cognitiveProfile: (r.cognitiveProfile as Record<string, unknown>) ?? {},
      accommodations: Array.isArray(r.accommodations) ? (r.accommodations as ApprovedProfileRevision["accommodations"]) : [],
      synthesisProfile: (r.synthesisProfile as ApprovedProfileRevision["synthesisProfile"]) ?? {},
      fieldProvenance: (r.fieldProvenance as Record<string, unknown>) ?? {},
    };
  } catch {
    return null;
  }
}

export interface CloneFieldsFromRevision {
  accommodations: unknown[];
  sensoryProfile: Record<string, unknown>;
  confidence: number | null;
  learningProfileRevisionId: string;
  learningProfileVersion: number;
  bundleSnapshotId: string | null;
}

/**
 * Pure mapper: revision contents → brain-clone fields. Confidence is the
 * fraction of evidenced domains at "sufficient" — an evidence-coverage
 * measure that replaces the retired (baseline + anyAssessment)/2 score.
 */
export function cloneFieldsFromRevision(rev: ApprovedProfileRevision): CloneFieldsFromRevision {
  const sufficiency = rev.synthesisProfile.evidenceSufficiency ?? [];
  const assessed = sufficiency.filter((s) => s.level !== "not_assessed");
  const sufficient = assessed.filter((s) => s.level === "sufficient");
  const confidence =
    assessed.length > 0 ? Math.round((sufficient.length / assessed.length) * 100) / 100 : null;
  return {
    accommodations: rev.accommodations,
    sensoryProfile: {
      sensitivities: rev.synthesisProfile.sensoryAccessNeeds ?? [],
      regulationSupports: rev.synthesisProfile.regulationSupports ?? [],
      accessProfile: rev.accessProfile,
    },
    confidence,
    learningProfileRevisionId: rev.id,
    learningProfileVersion: rev.profileVersion,
    bundleSnapshotId: rev.bundleSnapshotId,
  };
}

/**
 * Review status of the LATEST canonical revision regardless of approval —
 * distinguishes "baseline finalized, review pending" from "never taken".
 * Returns null when unconfigured / no revision. Never throws.
 */
export async function fetchLatestRevisionReviewStatus(
  learnerId: string,
): Promise<"approved" | "pending_review" | "rejected" | null> {
  const base = serviceBaseUrl("assessment");
  const token = process.env.INTERNAL_SERVICE_TOKEN;
  if (!base || !token) return null;
  try {
    const res = await fetch(
      `${base}/api/assessments/learner/${encodeURIComponent(learnerId)}/profile/revisions/latest?status=any`,
      { headers: { "x-service-token": token, "x-internal-service": "web-bff" } },
    );
    if (!res.ok) return null;
    const body = (await res.json()) as { revision?: { reviewStatus?: string } };
    const status = body.revision?.reviewStatus;
    return status === "approved" || status === "pending_review" || status === "rejected"
      ? status
      : null;
  } catch {
    return null;
  }
}
