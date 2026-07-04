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
 * Record the parent's decision. Matches the service's DecisionBody exactly:
 * `{ actorRole, reason? }` — actor identity travels in the BFF-injected
 * headers, not the body. Accept applies the effect server-side; decline only
 * records the decision (optionally with a reason).
 */
export function decideProfileRecommendation(
  recommendationId: string,
  decision: "accept" | "decline",
  reason?: string,
): Promise<Result<ProfileRecommendation | null>> {
  return viaServiceWrite<{ recommendation?: ProfileRecommendation }, ProfileRecommendation | null>(
    SVC,
    `/api/recommendations/${encodeURIComponent(recommendationId)}/${decision}`,
    { method: "POST", body: { actorRole: "parent", ...(reason ? { reason } : {}) } },
    (w) => w?.recommendation ?? null,
    () => ok<ProfileRecommendation | null>(null),
  );
}
