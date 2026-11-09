/**
 * Care-team contributions for Brain-Clone readiness (ADR 0014).
 *
 * assessment-svc owns the canonical baseline-readiness projection
 * (GET /api/assessments/baseline/:learnerId/readiness). This module reads it
 * server-side (x-service-token, same pattern as brain/profileRevision.ts) and
 * maps its requirement entries onto the Brain-Clone policy's ContributorInput
 * rows + requiredContributions list.
 *
 * Failure semantics (DEF-14 — never silently drop requirements):
 *   - "unconfigured": no ASSESSMENT_SVC_URL / INTERNAL_SERVICE_TOKEN — the
 *     self-contained topology has no canonical requirement policy, so there
 *     are no care-team requirements to enforce (contributors stay empty).
 *   - "unavailable": the service IS configured but could not be read — the
 *     caller must FAIL CLOSED for required contributions (readiness blocked
 *     with an honest "temporarily unavailable" reason).
 */
import { serviceBaseUrl } from "@/lib/services/registry";
import type { ContributorInput } from "@/lib/brain-clone";

/** One requirement entry of the canonical readiness projection (subset we consume). */
export interface CanonicalRequirementEntry {
  requirementId?: string;
  evidenceType?: string;
  completionStatus?: string; // completed | pending | waived | invalid
  assessmentStatus?: string; // not_invited | invited | accepted | in_progress | submitted_* | completed | ...
}

export interface CanonicalReadinessProjection {
  required?: CanonicalRequirementEntry[];
  optional?: CanonicalRequirementEntry[];
}

export interface CareTeamReadiness {
  status: "ok" | "unconfigured" | "unavailable";
  contributors: ContributorInput[];
  requiredContributions: ContributorInput["type"][];
}

/** Canonical baseline evidence type → Brain-Clone contributor source type. */
export const EVIDENCE_TYPE_TO_CONTRIBUTOR: Record<string, ContributorInput["type"] | undefined> = {
  teacher_assessment: "teacher_report",
  caregiver_assessment: "caregiver_report",
  therapist_assessment: "therapist_report",
  iep_document: "iep_document",
  support_plan: "support_plan",
  // Authorized official evidence rides the support-plan lane in this policy.
  other_authorized_evidence: "support_plan",
  // parent_assessment is NOT a contributor — the policy tracks it as its own
  // required source (parentAssessmentSubmitted).
};

/** Assessment statuses that mean "someone is actively engaged" (→ pending). */
const ENGAGED_STATUSES = new Set([
  "invited",
  "accepted",
  "in_progress",
  "submitted_sync_pending",
  "submitted_sync_failed",
]);

const isWaived = (e: CanonicalRequirementEntry) => e.completionStatus === "waived";

/**
 * Pure mapper: canonical readiness projection → contributor rows + required
 * contribution types. One merged row per contributor type; a type only reads
 * "complete" when EVERY required (non-waived) entry of that type is complete
 * (fail closed under multiple requirements of one type).
 */
export function mapCanonicalReadinessToContributors(projection: CanonicalReadinessProjection): {
  contributors: ContributorInput[];
  requiredContributions: ContributorInput["type"][];
} {
  const required = Array.isArray(projection.required) ? projection.required : [];
  const optional = Array.isArray(projection.optional) ? projection.optional : [];

  type Bucket = { required: CanonicalRequirementEntry[]; all: CanonicalRequirementEntry[] };
  const byType = new Map<ContributorInput["type"], Bucket>();
  const bucketFor = (t: ContributorInput["type"]): Bucket => {
    let b = byType.get(t);
    if (!b) {
      b = { required: [], all: [] };
      byType.set(t, b);
    }
    return b;
  };

  for (const entry of required) {
    const t = EVIDENCE_TYPE_TO_CONTRIBUTOR[entry.evidenceType ?? ""];
    if (!t) continue;
    const b = bucketFor(t);
    b.all.push(entry);
    if (!isWaived(entry)) b.required.push(entry);
  }
  for (const entry of optional) {
    const t = EVIDENCE_TYPE_TO_CONTRIBUTOR[entry.evidenceType ?? ""];
    if (!t) continue;
    bucketFor(t).all.push(entry);
  }

  const contributors: ContributorInput[] = [];
  const requiredContributions: ContributorInput["type"][] = [];

  for (const [type, bucket] of byType) {
    const live = bucket.all.filter((e) => !isWaived(e));
    const complete =
      bucket.required.length > 0
        ? bucket.required.every((e) => e.completionStatus === "completed")
        : live.some((e) => e.completionStatus === "completed");
    const allInvalid = live.length > 0 && live.every((e) => e.completionStatus === "invalid");
    const engaged = live.some((e) => ENGAGED_STATUSES.has(e.assessmentStatus ?? ""));
    const status: ContributorInput["status"] = complete
      ? "complete"
      : engaged
        ? "pending"
        : "not_submitted";
    contributors.push({
      type,
      status,
      ...(allInvalid && !complete ? { excludedReason: "invalid" as const } : {}),
    });
    if (bucket.required.length > 0) requiredContributions.push(type);
  }

  return { contributors, requiredContributions };
}

/**
 * Fetch the canonical care-team readiness for a learner. Never throws — the
 * failure mode is encoded in `status` so the caller can fail closed.
 */
export async function fetchCareTeamReadiness(learnerId: string): Promise<CareTeamReadiness> {
  const base = serviceBaseUrl("assessment");
  const token = process.env.INTERNAL_SERVICE_TOKEN;
  if (!base || !token) {
    return { status: "unconfigured", contributors: [], requiredContributions: [] };
  }
  try {
    const res = await fetch(
      `${base}/api/assessments/baseline/${encodeURIComponent(learnerId)}/readiness`,
      { headers: { "x-service-token": token, "x-internal-service": "web-bff", accept: "application/json" } },
    );
    if (!res.ok) {
      // 404 = the learner is unknown to assessment-svc (e.g. web-local demo
      // learner) — there is no canonical requirement set for it, which is a
      // definitive "no requirements", not an outage.
      if (res.status === 404) {
        return { status: "unconfigured", contributors: [], requiredContributions: [] };
      }
      console.error(`[brain-readiness] care-team readiness read failed: HTTP ${res.status} for learner ${learnerId}`);
      return { status: "unavailable", contributors: [], requiredContributions: [] };
    }
    const body = (await res.json()) as CanonicalReadinessProjection;
    const mapped = mapCanonicalReadinessToContributors(body ?? {});
    return { status: "ok", ...mapped };
  } catch (err) {
    console.error(`[brain-readiness] care-team readiness unreachable for learner ${learnerId}:`, err);
    return { status: "unavailable", contributors: [], requiredContributions: [] };
  }
}
