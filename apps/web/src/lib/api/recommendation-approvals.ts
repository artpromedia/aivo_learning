/**
 * Parent approval surface for recommendation-svc (adaptive-learning candidates).
 *
 * recommendation-svc generates parent-approval-gated candidates (e.g.
 * `delivery_level_change` — raise a learner's delivery level toward/above their
 * enrolled grade — and `rebaseline_request`). Reads/writes go through the BFF
 * (`/api/bff/recommendations/...`). Failure taxonomy for the list read:
 * 503 SERVICE_UNCONFIGURED (no RECOMMENDATION_SVC_URL — the self-contained
 * PGlite topology) stays a quiet surface and the cards render nothing;
 * SERVICE_UNREACHABLE / SVC_5xx (an OUTAGE of a configured service) resolves
 * to the typed RECOMMENDATIONS_UNAVAILABLE error the cards render honestly —
 * never the empty-state copy.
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

/**
 * Decision governance for a row (migration 0232): "family_b2c" (default —
 * the parent decides) or "school_governed" (the school decides; the server
 * answers the parent's decide with a typed 403 school_governed_decision).
 */
export type RecommendationDecisionScope = "family_b2c" | "school_governed";

/** Wire shape of recommendation-svc's ProfileRecommendation (services/recommendation-svc/src/services/types.ts). */
export interface DifficultyFollowUp {
  actorId: string;
  actorRole: string;
  responseType: "decline";
  context: { freeText: string | null };
  recordedAt: string;
  approvalStood: true;
}

export function difficultyApprovalStands(status?: string) {
  return status === "APPROVED" || status === "AMENDED" || status === "APPLIED";
}

export interface ProfileRecommendation {
  id: string;
  learnerId: string;
  type: string; // e.g. "delivery_level_change" | "rebaseline_request"
  policyVersion?: string;
  title: string;
  /** Present on a D3 difficulty decision; derived from the viewer's verified relationship. */
  difficultyDecision?: { canDecide: boolean; canRecordFollowUp?: boolean; rule: string };
  /**
   * E2E-11: present on a placement card. The level lessons use while the card
   * is unanswered, the proposed level, and where the 24 h and 72 h reminders
   * stand. Read it with `placementConsentFacts` (lib/placement/placement-in-use),
   * which drops anything that is not what the contract says.
   */
  placementConsent?: unknown;
  followUpResponses?: DifficultyFollowUp[];
  parentSummary: string;
  /** Teacher projection of the same candidate; only sent to teacher relationships. */
  teacherSummary?: string | null;
  /** Therapist projection; the server nulls it outside therapist reads. */
  therapistSummary?: string | null;
  /** Caregiver projection; the server nulls it outside caregiver reads. */
  caregiverSummary?: string | null;
  /** Learner projection — travels ONLY on a learner ("self") read, which the
   * recommendation routes refuse today; no adult payload carries it. */
  learnerSummary?: string | null;
  /** Absent on legacy rows ⇒ family_b2c semantics. */
  decisionScope?: RecommendationDecisionScope | null;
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

/** Read the D2 placement flag from the recommendation-svc projection. */
export function requiresPlacementConsent(rec: ProfileRecommendation): boolean {
  if (rec.type !== "delivery_level_change") return false;
  const proposed = rec.proposedValue && typeof rec.proposedValue === "object"
    ? rec.proposedValue as Record<string, unknown>
    : null;
  return rec.policyVersion === "delivery-policy/2" || proposed?.policyVersion === "delivery-policy/2" ||
    proposed?.changeKind === "baseline_placement_v2_consent" || proposed?.changeKind === "placement_probe_consent";
}

const SVC = "recommendations";

function ok<T>(data: T): Promise<Result<T>> {
  return Promise.resolve({ status: "success", data });
}

/**
 * Typed list failures (mirrors the unavailable() idiom in baseline-new.ts).
 * The transport's codes are preserved where the caller must branch on them:
 *   - SERVICE_UNCONFIGURED passes through untouched — the PGlite topology's
 *     quiet-surface contract (the card renders nothing);
 *   - SERVICE_UNREACHABLE / SVC_5xx collapse to RECOMMENDATIONS_UNAVAILABLE
 *     — an OUTAGE the card renders honestly instead of as an empty state;
 *   - SVC_403 becomes RECOMMENDATIONS_FORBIDDEN;
 *   - a genuine empty list stays success [].
 */
function recommendationsUnavailable<T>(): Result<T> {
  return {
    status: "error",
    error: {
      code: "RECOMMENDATIONS_UNAVAILABLE",
      message: "Recommendations are unavailable right now.",
      ref: "AIVO-REC-503",
    },
  } as Result<T>;
}

/** Pending (parent-approval-gated) candidates for one learner, newest first. */
export async function listPendingProfileRecommendations(
  learnerId: string,
  includeDifficultyFollowUps = false,
): Promise<Result<ProfileRecommendation[]>> {
  const r = await viaService<
    { recommendations?: ProfileRecommendation[] },
    ProfileRecommendation[]
  >(
    SVC,
    `/api/recommendations/learner/${encodeURIComponent(learnerId)}?${includeDifficultyFollowUps ? "includeDifficultyFollowUps=true" : "status=PENDING"}`,
    (w) => (Array.isArray(w?.recommendations) ? w.recommendations : []),
    // Fixture fallback (dev/demo runs only) keeps the historic empty list.
    () => ok<ProfileRecommendation[]>([]),
  );
  if (r.status !== "error") return r;
  const code = r.error?.code ?? "";
  if (code === "SERVICE_UNCONFIGURED") return r; // unconfigured stays quiet
  if (code === "SERVICE_UNREACHABLE" || /^SVC_5\d\d$/.test(code)) {
    return recommendationsUnavailable<ProfileRecommendation[]>();
  }
  if (code === "SVC_403") {
    return {
      status: "error",
      error: {
        code: "RECOMMENDATIONS_FORBIDDEN",
        message: "You don't have access to this learner's recommendations.",
        ref: "AIVO-REC-403",
      },
    };
  }
  return r;
}

/**
 * Typed decide/amend conflicts (recommendation-svc answers 409):
 *   - already_decided       — someone on the care team decided first;
 *   - stale_recommendation  — a newer governed profile exists; the row is
 *     left PENDING server-side for a fresh look.
 * The transport surfaces the 409 body in error.details, so callers can
 * branch on the server's typed error instead of a generic failure toast.
 */
export type DecisionConflict = "already_decided" | "stale_recommendation";

export function decisionConflict(r: Result<ProfileRecommendation | null>): DecisionConflict | null {
  if (r.status !== "error") return null;
  const raw = r.error?.details?.error;
  return raw === "already_decided" || raw === "stale_recommendation" ? raw : null;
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

export const difficultyVariations = {
  smallerStep: { kind: "smaller_step", presentationStep: "half_band" },
  slowerPacing: { kind: "same_level_with_supports", addedSupports: ["slower_pacing"] },
  extraExamples: { kind: "same_level_with_supports", addedSupports: ["extra_worked_examples"] },
  narrower_scope: { kind: "narrower_scope" },
  slower_pace: { kind: "same_level_with_supports", addedSupports: ["slower_pacing"] },
  extra_scaffolding: { kind: "same_level_with_supports", addedSupports: ["extra_worked_examples"] },
  modality_preference: { kind: "same_level_with_supports", addedSupports: ["read_aloud_emphasis"] },
} as const;

export type DifficultyChoice = "accept" | "decline" | keyof typeof difficultyVariations;

/** Context accompanies the decision for adult review; only the structured
 * variation is eligible to change lesson generation. */
export function decideDifficulty(
  id: string,
  choice: DifficultyChoice,
  note: string,
  skillStrand?: string,
): Promise<Result<ProfileRecommendation | null>> {
  const context = note.trim() ? { freeText: note.trim() } : undefined;
  const varies = choice !== "accept" && choice !== "decline";
  const variation = varies
    ? { ...difficultyVariations[choice], ...(choice === "narrower_scope" ? { skillStrand } : {}) }
    : undefined;
  return viaServiceWrite<{
    recommendation?: ProfileRecommendation;
    approvalStands?: boolean;
    followUpResponses?: DifficultyFollowUp[];
  }, ProfileRecommendation | null>(
    SVC,
    `/api/recommendations/${encodeURIComponent(id)}/${varies ? "amend" : choice}`,
    { method: "POST", body: { ...(variation ? { variation } : {}), ...(context ? { context } : {}) } },
    (wire) => wire?.recommendation
      ? { ...wire.recommendation, ...(wire.approvalStands && { followUpResponses: wire.followUpResponses }) }
      : null,
    () => ok<ProfileRecommendation | null>(null),
  );
}

// ---------------------------------------------------------------------------
// Non-decision engagements (migration 0232) — caregiver/therapist receipts
// ---------------------------------------------------------------------------

/**
 * The service's engagement vocabulary (@aivo/db
 * RECOMMENDATION_ENGAGEMENT_KINDS). Engagements NEVER change a
 * recommendation's status — they are receipts from care-team relationships
 * without decision power ("seen" maps to the idempotent `acknowledged` kind,
 * "discussed" to a `comment`).
 */
export type RecommendationEngagementKind =
  | "acknowledged"
  | "comment"
  | "observation"
  | "suggest_review";

export interface RecommendationEngagement {
  id: string;
  recommendationId: string;
  learnerId: string;
  actorUserId: string;
  /** Verified relationship of the actor — stamped server-side, never sent. */
  actorRole: string;
  kind: RecommendationEngagementKind | string;
  body: string | null;
  createdAt: string;
}

/**
 * Record one engagement receipt. POST /api/recommendations/:id/engagements —
 * the actor comes from the verified session (a body actorRole is rejected
 * with 400 server-side, so none is ever sent). An `acknowledged` replay is
 * idempotent: the server answers 200 with the existing row +
 * alreadyRecorded, which this surfaces unchanged.
 */
export function recordRecommendationEngagement(
  recommendationId: string,
  kind: RecommendationEngagementKind,
  body?: string,
): Promise<Result<{ engagement: RecommendationEngagement | null; alreadyRecorded?: boolean }>> {
  return viaServiceWrite<
    { engagement?: RecommendationEngagement | null; alreadyRecorded?: boolean },
    { engagement: RecommendationEngagement | null; alreadyRecorded?: boolean }
  >(
    SVC,
    `/api/recommendations/${encodeURIComponent(recommendationId)}/engagements`,
    { method: "POST", body: body && body.trim() ? { kind, body: body.trim() } : { kind } },
    (w) => ({ engagement: w?.engagement ?? null, alreadyRecorded: w?.alreadyRecorded === true }),
    () => ok<{ engagement: RecommendationEngagement | null; alreadyRecorded?: boolean }>({ engagement: null }),
  );
}

/** All engagement receipts on one recommendation (same read scope as the row). */
export function listRecommendationEngagements(
  recommendationId: string,
): Promise<Result<RecommendationEngagement[]>> {
  return viaService<{ engagements?: RecommendationEngagement[] }, RecommendationEngagement[]>(
    SVC,
    `/api/recommendations/${encodeURIComponent(recommendationId)}/engagements`,
    (w) => (Array.isArray(w?.engagements) ? w.engagements : []),
    () => ok<RecommendationEngagement[]>([]),
  );
}
