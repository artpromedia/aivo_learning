/**
 * Care-team learning profile (assessment-svc, four-area Discovery contract
 * §2.4, §7):
 *
 *   GET /api/assessments/learner/:learnerId/profile/care-team-view[?role=teacher|therapist|caregiver]
 *
 * Reached through the BFF assessment proxy with the caller's own identity
 * (`viaService`, exactly like family-learning-profile.ts) — never a direct
 * service URL. Typed with the contracts `RoleScopedPlacementSummary`; there
 * is no second definition of the DTO here.
 *
 * The SERVER decides what each role sees. `omitted` names every field group
 * the caller's grant withholds, so a UI renders truthful locked rows from it —
 * it never derives visibility from a wider payload, and nothing on this wire
 * is ever the parent payload with fields hidden.
 *
 * Typed resolutions (read the failure with `careTeamProfileFailure`):
 *   - 200          → success(summary); `role` echoes the proven audience;
 *   - 404          → success(null): no governing revision exists yet — an
 *                    honest empty state, not an error card;
 *   - 403 + policy → `policy_denied` with the stable reason
 *                    (`policy.denied_status_revoked`, `…_not_in_scope`, …):
 *                    an AUTHORITATIVE decision about this reader's grant;
 *   - other 403    → `forbidden` (e.g. a learner session, which never reads
 *                    this adult surface);
 *   - 503          → `authorization_unavailable`, retryable: the server could
 *                    not DECIDE the read and failed closed — the designed
 *                    "service unavailable + retry" state, never "no data".
 *
 * CLIENT CACHE CONTRACT (web and native share it; P06 builds on it):
 *   - key every cached summary on `careTeamProfileCacheKey(learnerId,
 *     summary)` = learnerId + revisionId + authorization.fingerprint. The
 *     fingerprint changes whenever the grant facts behind the answer change
 *     (a narrowed permission, a new or ended grant, a different audience),
 *     so a narrowed reader can never be served its wider past answer;
 *   - clear every cached entry for the learner on ANY 403 from this surface
 *     (`shouldPurgeCareTeamProfileCache`), and clear the whole cache on an
 *     account switch or a child switch;
 *   - the server answers `cache-control: private, no-store`: no shared or
 *     HTTP cache may hold these bodies — the client cache above is the only
 *     one, and retained offline data never claims current authorization.
 */
import type { CareTeamRole, RoleScopedPlacementSummary } from "@aivo/aivo-intelligence-contracts";
import type { ID, Result } from "@/lib/contracts/types";
import { viaService } from "./wire/transport";

const SVC = "assessment";

export type { CareTeamRole, RoleScopedPlacementSummary };

function careTeamProfileUnavailable<T>(): Promise<Result<T>> {
  return Promise.resolve({
    status: "error",
    error: {
      code: "CARE_TEAM_PROFILE_UNAVAILABLE",
      message: "The learning profile service is not available.",
      ref: "AIVO-CTP-503",
    },
  } as Result<T>);
}

/**
 * The governing revision's role-scoped summary for the calling care-team
 * member. `role` only disambiguates among the caller's OWN proven audiences
 * (a teacher who is also a caregiver); the server never widens on it, and a
 * response whose echoed role differs from the one asked for is refused.
 */
export async function getCareTeamLearningProfile(
  learnerId: ID,
  role?: CareTeamRole,
): Promise<Result<RoleScopedPlacementSummary | null>> {
  const query = role ? `?role=${encodeURIComponent(role)}` : "";
  const res = await viaService<RoleScopedPlacementSummary, RoleScopedPlacementSummary | null>(
    SVC,
    `/api/assessments/learner/${encodeURIComponent(learnerId)}/profile/care-team-view${query}`,
    (w) => w,
    () => careTeamProfileUnavailable<RoleScopedPlacementSummary | null>(),
  );
  if (res.status === "error" && res.error?.code === "SVC_404") {
    return { status: "success", data: null };
  }
  if (res.status === "success" && res.data && role && res.data.role !== role) {
    return {
      status: "error",
      error: {
        code: "CARE_TEAM_ROLE_MISMATCH",
        message: "The care-team view answered for a different role than requested.",
        ref: "AIVO-CTP-ROLE",
      },
    };
  }
  return res;
}

export type CareTeamProfileFailure =
  | { kind: "policy_denied"; code: string }
  | { kind: "forbidden" }
  | { kind: "authorization_unavailable"; retryable: true }
  | { kind: "unavailable"; retryable: boolean }
  | null;

/** Decode a failed read into the typed state the UI renders (null for a success). */
export function careTeamProfileFailure(r: Result<RoleScopedPlacementSummary | null>): CareTeamProfileFailure {
  if (r.status !== "error") return null;
  const code = r.error?.code ?? "";
  const policy = (r.error?.details as { policy?: unknown } | undefined)?.policy;
  if (code === "SVC_403") {
    return typeof policy === "string" && policy.startsWith("policy.")
      ? { kind: "policy_denied", code: policy }
      : { kind: "forbidden" };
  }
  if (code === "SVC_503" || policy === "authorization_unavailable") {
    return { kind: "authorization_unavailable", retryable: true };
  }
  if (code === "CARE_TEAM_ROLE_MISMATCH") return { kind: "unavailable", retryable: false };
  return { kind: "unavailable", retryable: true };
}

/** The ONLY cache key for a care-team summary (see the cache contract above). */
export function careTeamProfileCacheKey(learnerId: ID, summary: RoleScopedPlacementSummary): string {
  return `care-team-profile:${learnerId}:${summary.revisionId}:${summary.authorization.fingerprint}`;
}

/**
 * True when every cached care-team entry for the learner must be dropped:
 * any 403 on this surface is a policy decision that the reader no longer
 * holds (or never held) this learner's summary. A 503 is not — the server
 * could not decide, so the cache is kept but must not be shown as current.
 */
export function shouldPurgeCareTeamProfileCache(r: Result<RoleScopedPlacementSummary | null>): boolean {
  const kind = careTeamProfileFailure(r)?.kind;
  return kind === "policy_denied" || kind === "forbidden";
}
