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
 * Typed outcome of a canonical-revision fetch. `ok:false` means the
 * canonical store could not be CONSULTED (unconfigured, unreachable,
 * upstream error) — which is NOT the same as `ok:true, revision:null`
 * (consulted, learner genuinely has no approved revision yet).
 */
export type ProfileRevisionFetch =
  | { ok: true; revision: ApprovedProfileRevision | null }
  | { ok: false; reason: "unconfigured" | "unreachable" | "upstream_error" };

/**
 * Production/staging must never silently substitute legacy local inputs for
 * the canonical profile: when this returns true and the canonical store is
 * unavailable, brain build/approval refuses with a typed preparing state and
 * the teach gate stays closed. Keyed on NODE_ENV alone — there is no flag
 * that can re-enable the fallback in a production build.
 */
export function canonicalProfileRequiredInEnv(env: NodeJS.ProcessEnv = process.env): boolean {
  const nodeEnv = env.NODE_ENV as string | undefined;
  return nodeEnv === "production" || nodeEnv === "staging";
}

/** Thrown when production needs the canonical revision and cannot reach it. */
export class CanonicalProfileUnavailableError extends Error {
  readonly reason: "unconfigured" | "unreachable" | "upstream_error";
  constructor(reason: "unconfigured" | "unreachable" | "upstream_error") {
    super(`canonical_profile_unavailable:${reason}`);
    this.reason = reason;
  }
}

/**
 * Fetch the latest APPROVED revision from assessment-svc with a typed
 * outcome. Never throws.
 */
export async function fetchApprovedProfileRevisionStrict(
  learnerId: string,
): Promise<ProfileRevisionFetch> {
  const base = serviceBaseUrl("assessment");
  const token = process.env.INTERNAL_SERVICE_TOKEN;
  if (!base || !token) return { ok: false, reason: "unconfigured" };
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
    if (res.status === 404) return { ok: true, revision: null };
    if (!res.ok) return { ok: false, reason: "upstream_error" };
    const body = (await res.json()) as { revision?: Record<string, unknown> };
    const r = body.revision;
    if (!r || typeof r !== "object" || !r.id) return { ok: true, revision: null };
    return {
      ok: true,
      revision: {
        id: String(r.id),
        profileVersion: Number(r.profileVersion ?? 0),
        bundleSnapshotId: (r.bundleSnapshotId as string) ?? null,
        accessProfile: (r.accessProfile as Record<string, unknown>) ?? {},
        cognitiveProfile: (r.cognitiveProfile as Record<string, unknown>) ?? {},
        accommodations: Array.isArray(r.accommodations) ? (r.accommodations as ApprovedProfileRevision["accommodations"]) : [],
        synthesisProfile: (r.synthesisProfile as ApprovedProfileRevision["synthesisProfile"]) ?? {},
        fieldProvenance: (r.fieldProvenance as Record<string, unknown>) ?? {},
      },
    };
  } catch {
    return { ok: false, reason: "unreachable" };
  }
}

/**
 * Legacy null-contract wrapper: null when unavailable OR absent — callers
 * that treat those the same (dev/self-contained topology only; production
 * paths use the strict variant + canonicalProfileRequiredInEnv).
 */
export async function fetchApprovedProfileRevision(
  learnerId: string,
): Promise<ApprovedProfileRevision | null> {
  const outcome = await fetchApprovedProfileRevisionStrict(learnerId);
  return outcome.ok ? outcome.revision : null;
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
