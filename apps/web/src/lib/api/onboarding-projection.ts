/**
 * Client API for the canonical adaptive-onboarding projection
 * (assessment-svc GET `/api/assessments/onboarding/:learnerId/projection`),
 * reached through the BFF proxy `/api/bff/assessment/...`.
 *
 * `AdaptiveOnboardingProjectionV1` is the wire twin of the server contract in
 * services/assessment-svc/src/services/onboarding-projection.ts — ONE
 * server-derived resume/next-action truth for web AND mobile (mobile consumes
 * this file through its `@/` alias). The projection carries NO client cursor:
 * any device-stored step is a hint the server projection overrides, and
 * nothing client-side may override `canStartBaseline`/`canFinalizeBaseline`.
 */
import type { ID, Result } from "../contracts/types";
import { viaService } from "./wire/transport";

function unavailable<T>(): Promise<Result<T>> {
  return Promise.resolve({
    status: "error",
    error: {
      code: "ONBOARDING_PROJECTION_UNAVAILABLE",
      message: "The onboarding projection service is not available.",
      ref: "AIVO-OP-503",
    },
  } as Result<T>);
}

export const ONBOARDING_STAGE_IDS = [
  "add_learner",
  "parent_assessment",
  "contributors",
  "official_record",
  "baseline",
  "profile_review",
  "brain_approval",
] as const;
export type OnboardingStageId = (typeof ONBOARDING_STAGE_IDS)[number];

export type OnboardingStageStatus = "complete" | "active" | "blocked" | "pending" | "optional";

export type OnboardingNextAction =
  | "complete_parent_assessment"
  | "resolve_required_contributors"
  | "review_official_record"
  | "start_baseline"
  | "resume_baseline"
  | "review_profile"
  | "approve_brain"
  | "start_first_lesson";

export type BrainTeachGateStatus =
  | "no_brain"
  | "pending_review"
  | "approved_current"
  | "approved_stale"
  | "changes_requested";

export interface OnboardingStage {
  id: OnboardingStageId;
  status: OnboardingStageStatus;
  /** Machine codes only — the client localizes, never invents. */
  blockers: string[];
}

export interface OnboardingContributorEntry {
  requirementId: string | null;
  evidenceType: string;
  role: string | null;
  member: { id: string; displayName: string } | null;
  required: boolean;
  assessmentStatus: string;
  syncStatus: string;
  completionStatus: string;
  relationshipStatus: string | null;
}

/** Readiness entry twin (same shape the readiness endpoint serves). */
export interface OnboardingReadinessEntry {
  requirementId: string | null;
  evidenceType: string;
  scope: string;
  relationshipId: string | null;
  member: { id: string; displayName: string; role: string; discipline: string | null } | null;
  relationshipStatus: string | null;
  assessmentStatus: string;
  syncStatus: "canonical_complete" | "canonical_pending" | "none";
  completionStatus: "completed" | "pending" | "waived" | "invalid";
  dueAt: string | null;
  waiverAllowed: boolean;
  source: string;
  blockingReason: string | null;
}

/** Embedded canonical readiness (verbatim baseline-readiness-2.0). */
export interface OnboardingEmbeddedReadiness {
  learnerId: string;
  requirementSetId: string;
  requirementSetVersion: number;
  policyHash: string;
  canStart: boolean;
  canFinalize: boolean;
  status: string;
  required: OnboardingReadinessEntry[];
  optional: OnboardingReadinessEntry[];
  blockers: Array<{ code: string; requirementId?: string; evidenceType?: string; role?: string }>;
  nextActions: Array<{ action: string; requirementId?: string }>;
  evaluatedAt: string;
  readinessVersion: string;
}

export interface AdaptiveOnboardingProjectionV1 {
  projectionVersion: string;
  learnerId: string;
  exactEnrolledGrade: string | null;
  normalizedAssessmentBand: string | null;
  currentStage: OnboardingStageId;
  nextAction: OnboardingNextAction;
  stages: OnboardingStage[];
  primaryParentAssessment: {
    status: string;
    completedAt: string | null;
    assessmentId: string | null;
  };
  contributors: OnboardingContributorEntry[];
  importedOfficialRecord: {
    status: "none" | "in_review" | "reviewed";
    reviewedEvidenceCount: number;
  };
  requiredInputs: OnboardingReadinessEntry[];
  optionalInputs: OnboardingReadinessEntry[];
  blockers: string[];
  /** EXACTLY the embedded readiness.canStart — never overridden client-side. */
  canStartBaseline: boolean;
  canFinalizeBaseline: boolean;
  activeBaselineSession: {
    sessionId: string;
    status: string;
    itemsAnswered: number;
    phase: string;
  } | null;
  baselineSourceMode: "reviewed_bank" | "llm_personalized_uncalibrated_held" | null;
  baselinePersonalizationProvenance: {
    aiItemCount: number;
    bankTopUpCount: number;
    fallbackReason: string | null;
  } | null;
  currentProfileRevisionId: string | null;
  currentProfileVersion: number | null;
  guardianReviewStatus: "pending" | "acknowledged" | "changes_requested";
  professionalReviewStatus:
    | "not_required"
    | "pending"
    | "approved"
    | "rejected"
    | "superseded"
    | null;
  brainTeachGateStatus: BrainTeachGateStatus;
  readiness: OnboardingEmbeddedReadiness;
  evaluatedAt: string;
}

export const getAdaptiveOnboardingProjection = (
  learnerId: ID,
): Promise<Result<AdaptiveOnboardingProjectionV1>> =>
  viaService<AdaptiveOnboardingProjectionV1, AdaptiveOnboardingProjectionV1>(
    "assessment",
    `/api/assessments/onboarding/${encodeURIComponent(learnerId)}/projection`,
    (w) => w,
    () => unavailable<AdaptiveOnboardingProjectionV1>(),
  );

/**
 * GET /api/assessments/onboarding/:learnerId/next-action (contract ledger
 * 2.3): what THIS adult owes for this learner, and one typed next action.
 * The service narrows `obligations` to the caller's own, so this is how a
 * screen knows which requirement rows are the signed-in adult's.
 */
export interface AdultNextActionV1 {
  projectionVersion: string;
  learnerId: string;
  audience: string;
  action: {
    kind: string;
    requirementId: string | null;
    evidenceType: string | null;
    sessionId: string | null;
    profileRevisionId: string | null;
    blockerCodes: string[];
  };
  obligations: Array<{
    requirementId: string | null;
    evidenceType: string;
    required: boolean;
    scope: string;
    source: string;
    relationshipStatus: string | null;
    assessmentStatus: string;
    syncStatus: string;
    completionStatus: string;
    counted: boolean;
  }>;
  evaluatedAt: string;
}

export const getAdultNextAction = (learnerId: ID): Promise<Result<AdultNextActionV1>> =>
  viaService<AdultNextActionV1, AdultNextActionV1>(
    "assessment",
    `/api/assessments/onboarding/${encodeURIComponent(learnerId)}/next-action`,
    (w) => w,
    () => unavailable<AdultNextActionV1>(),
  );
