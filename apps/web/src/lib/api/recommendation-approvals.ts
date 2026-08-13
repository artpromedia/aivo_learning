/**
 * Parent approval surface for recommendation-svc (adaptive-learning candidates).
 *
 * recommendation-svc generates parent-approval-gated candidates (e.g.
 * `delivery_level_change` — raise a learner's delivery level toward/above their
 * enrolled grade — and `rebaseline_request`). Reads/writes go through the BFF
 * (`/api/bff/recommendations/...`); when RECOMMENDATION_SVC_URL is unset the BFF
 * returns 503 SERVICE_UNCONFIGURED and the caller (RecommendationApprovalsCard)
 * renders nothing — the surface silently disappears in the self-contained
 * PGlite topology instead of showing parents an error.
 *
 * Distinct from the family-svc recommendations inbox (lib/api listRecommendations /
 * respondToRecommendation): these are the brain-profile candidates the
 * recommendation engine emits, with their own wire shape and accept/decline routes.
 */
import type { Result } from "@/lib/contracts/types";
import { viaService, viaServiceWrite } from "./wire/transport";

export type ProfileRecommendationStatus =
  | "PENDING"
  | "APPROVED"
  | "AMENDED"
  | "DECLINED"
  | "APPLIED"
  | "FAILED";

/** Wire shape of recommendation-svc's ProfileRecommendation (services/recommendation-svc/src/services/types.ts). */
export interface ProfileRecommendation {
  id: string;
  learnerId: string;
  type: string; // e.g. "delivery_level_change" | "rebaseline_request"
  title: string;
  parentSummary: string;
  /** Teacher projection of the same candidate; only sent to teacher relationships. */
  teacherSummary?: string | null;
  /**
   * Suppression window the service stamps on a decided row — candidate
   * generation drops duplicates of the same dedupKey while it is open
   * (services/recommendation-svc `dedupeAgainstPending`). Absent on rows that
   * carry no window; never written by this client.
   */
  cooldownUntil?: string | null;
  currentValue: unknown;
  proposedValue: unknown;
  confidence: number;
  safety: {
    requiresParentApproval: true;
    affectsIEP: boolean;
    affectsInstructionalAccess: boolean;
    reversible: boolean;
  };
  status: ProfileRecommendationStatus;
  createdAt: string;
  updatedAt: string;
  /**
   * Decision audit fields the service stamps server-side from the VERIFIED
   * actor (routes/recommendations.ts applyDecision / decline handler) —
   * present on decided rows, absent on pending ones. Receipts render from
   * these when the response carries them; never written by this client.
   */
  decidedBy?: string | null;
  decidedRole?: string | null;
  decidedAt?: string | null;
  /** Parent-supplied replacement value on an AMENDED decision. */
  amendedValue?: unknown;
  declineReason?: string | null;
  appliedAt?: string | null;
}

const SVC = "recommendations";

function ok<T>(data: T): Promise<Result<T>> {
  return Promise.resolve({ status: "success", data });
}

/** Pending (parent-approval-gated) candidates for one learner, newest first. */
export function listPendingProfileRecommendations(
  learnerId: string,
): Promise<Result<ProfileRecommendation[]>> {
  return viaService<{ recommendations?: ProfileRecommendation[] }, ProfileRecommendation[]>(
    SVC,
    `/api/recommendations/learner/${encodeURIComponent(learnerId)}?status=PENDING`,
    (w) => (Array.isArray(w?.recommendations) ? w.recommendations : []),
    () => ok<ProfileRecommendation[]>([]),
  );
}

/**
 * Record the parent's decision. The actor is derived server-side from the
 * verified session the BFF forwards (ADR 0011) — a body-supplied actorRole
 * is rejected with 400, so the body carries only the optional reason.
 * Accept applies the effect server-side; decline only records the decision.
 */
/**
 * The "Not now" window the teacher lens promises ("AIVO will not re-suggest
 * for 2 weeks"). Matches recommendation-svc's own PROPOSAL_COOLDOWN_DAYS —
 * at most one proposal per (learner, type) per 14 days.
 */
export const NOT_NOW_SUPPRESSION_DAYS = 14;

/** ISO instant the suppression window closes, from a decision made at `at`. */
export function notNowSuppressedUntil(at: Date = new Date()): string {
  return new Date(at.getTime() + NOT_NOW_SUPPRESSION_DAYS * 24 * 60 * 60 * 1000).toISOString();
}

/**
 * A "Not now" dismissal: the same decline decision-record the parent surface
 * writes, with the requested suppression window carried in the decision's
 * reason (the only free field the decide route accepts — `declineReason` is
 * persisted on the row and travels into the decision audit event).
 *
 * The row's own `cooldownUntil` — the field recommendation-svc's candidate
 * dedupe honours — is set service-side, not by this client. Callers therefore
 * confirm the two-week promise from what the SERVER returns
 * (`suppressionActive` below), never from the request they just made.
 */
export function dismissProfileRecommendationForNow(
  recommendationId: string,
  at: Date = new Date(),
): Promise<Result<ProfileRecommendation | null>> {
  return decideProfileRecommendation(
    recommendationId,
    "decline",
    `not_now · no re-suggest before ${notNowSuppressedUntil(at)}`,
  );
}

/** True when the decided row carries a still-open suppression window. */
export function suppressionActive(
  rec: Pick<ProfileRecommendation, "cooldownUntil"> | null | undefined,
  now: Date = new Date(),
): boolean {
  const until = rec?.cooldownUntil;
  if (!until) return false;
  const ts = Date.parse(until);
  return Number.isFinite(ts) && ts > now.getTime();
}

export function decideProfileRecommendation(
  recommendationId: string,
  decision: "accept" | "decline",
  reason?: string,
): Promise<Result<ProfileRecommendation | null>> {
  return viaServiceWrite<{ recommendation?: ProfileRecommendation }, ProfileRecommendation | null>(
    SVC,
    `/api/recommendations/${encodeURIComponent(recommendationId)}/${decision}`,
    { method: "POST", body: reason ? { reason } : {} },
    (w) => w?.recommendation ?? null,
    () => ok<ProfileRecommendation | null>(null),
  );
}

/**
 * Approve WITH a change (Design: AIVO Parent Educator Review spec §1).
 * POST /api/recommendations/:id/amend — the server's DecisionBody requires
 * `amendedValue` (400 without it) and derives the actor from the verified
 * session exactly like accept/decline; the amended value is persisted on the
 * row and applied in place of the proposed one. For the tutor-agent proposal
 * types the amended value is the parent's change note — free text describing
 * the version of the proposal they actually approve.
 */
export function amendProfileRecommendation(
  recommendationId: string,
  amendedValue: unknown,
): Promise<Result<ProfileRecommendation | null>> {
  return viaServiceWrite<{ recommendation?: ProfileRecommendation }, ProfileRecommendation | null>(
    SVC,
    `/api/recommendations/${encodeURIComponent(recommendationId)}/amend`,
    { method: "POST", body: { amendedValue } },
    (w) => w?.recommendation ?? null,
    () => ok<ProfileRecommendation | null>(null),
  );
}
