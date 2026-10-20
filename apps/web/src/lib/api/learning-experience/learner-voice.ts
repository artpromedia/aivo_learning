import { lxCall, type LxResult } from "./transport";
import type {
  LearnerExpression,
  LearnerGoalStatus,
  ReflectionPrompt,
  SupportRequestKey,
  VoiceAckStatus,
  VoiceContributorKind,
  VoiceShareAudience,
} from "@aivo/aivo-intelligence-contracts";
import type { Result } from "@/lib/contracts/types";
import { familyRead, familyWrite, newIdempotencyKey } from "./transport";

const FAMILY = "/api/bff/family/api/family";

export interface LearnerVoiceGoal {
  id: string;
  statement: LearnerExpression;
  nextStep: LearnerExpression | null;
  objectiveRefs: Array<{ ref: string; label?: string | null }> | string[];
  projectId: string | null;
  status: LearnerGoalStatus;
  minutesPerWeek: number | null;
  workloadFit: "fits" | "exceeds_capacity" | "unknown";
  contributorKind: VoiceContributorKind;
  version: number;
  updatedAt: string;
}

export interface LearnerVoiceShare {
  id: string;
  subjectKind: "support_card" | "goal" | "reflection";
  subjectId: string;
  audience: VoiceShareAudience;
  preview: Record<string, unknown>;
  status: "active" | "revoked";
  ackStatus: VoiceAckStatus;
  acknowledgedAt: string | null;
  createdByKind: VoiceContributorKind;
  createdAt: string;
  revokedAt: string | null;
}

export interface LearnerSupportCard {
  revisionId: string | null;
  revision: number;
  strengths: Array<{ key: string | null; expression: LearnerExpression | null }>;
  preferences: Array<{ context: string; expression: LearnerExpression }>;
  usefulSupports: Array<{ expression: LearnerExpression; example: LearnerExpression | null }>;
  requests: Array<{ requestKey: SupportRequestKey; expression: LearnerExpression | null; context: string | null }>;
  contributorKind?: VoiceContributorKind;
  shares?: LearnerVoiceShare[];
}

export interface LearnerVoicePreview {
  subjectKind: "support_card" | "goal" | "reflection";
  subjectId: string;
  audienceKind: VoiceShareAudience;
  preview: Record<string, unknown>;
  audience: Array<{ userId: string; displayName: string; relationship: string }>;
  audienceAvailable: boolean;
  policyNotice: { required: boolean; basis: string; notice: string | null; guardiansAlsoNotified: boolean };
  previewDigest: string;
}

export interface SupportCardRevisionResult {
  revisionId: string;
  card: LearnerSupportCard;
  conflicts: Array<{ reviewItemId: string; conflictKind: string; requestKey: string | null; learnerMessage: string }>;
  authoritativeSupportsChanged: false;
}

export function getLearnerVoiceOverview(): Promise<Result<{
  enabled: boolean;
  goals: LearnerVoiceGoal[];
  supportCard: LearnerSupportCard | null;
  shares: LearnerVoiceShare[];
  reviewItems: Array<Record<string, unknown>>;
  policy: Record<string, unknown>;
}>> {
  return familyRead<{
    enabled: boolean;
    goals: LearnerVoiceGoal[];
    supportCard: LearnerSupportCard | null;
    shares: LearnerVoiceShare[];
    reviewItems: Array<Record<string, unknown>>;
    policy: Record<string, unknown>;
  }>("/api/family/learner/voice").then((result) => {
    if (result.status !== "success" || !result.data?.supportCard) return result;
    return {
      ...result,
      data: {
        ...result.data,
        supportCard: { ...result.data.supportCard, shares: result.data.shares },
      },
    };
  });
}

export function getLearnerSupportCard(): Promise<Result<{ card: LearnerSupportCard | null; currentRevision: number }>> {
  return familyRead("/api/family/learner/voice/support-card");
}

export function createLearnerVoiceGoal(input: {
  clientRequestId?: string;
  statement: LearnerExpression;
  objectiveRefs?: string[];
  projectId?: string | null;
  nextStep?: LearnerExpression | null;
  minutesPerWeek?: number | null;
  onWorkloadConflict?: "refuse" | "save_paused_and_ask_adult";
}): Promise<Result<{ goal: LearnerVoiceGoal; workload: { fit: string; capacity: unknown }; reviewItems: Array<{ learnerMessage?: string }> }>> {
  return familyWrite("/api/family/learner/voice/goals", "POST", {
    ...input,
    clientRequestId: input.clientRequestId ?? newIdempotencyKey(),
  });
}

export function updateLearnerVoiceGoal(
  goalId: string,
  input: { expectedVersion: number; status?: LearnerGoalStatus; statement?: LearnerExpression; nextStep?: LearnerExpression | null },
): Promise<Result<{ goal: LearnerVoiceGoal }>> {
  return familyWrite(`/api/family/learner/voice/goals/${encodeURIComponent(goalId)}`, "PATCH", input);
}

export function submitLearnerVoiceReflection(input: {
  clientRequestId?: string;
  goalId?: string;
  projectId?: string;
  portfolioEntryId?: string;
  lessonSessionId?: string;
  artifactRevisionId?: string;
  responses?: Partial<Record<ReflectionPrompt, LearnerExpression>>;
  skipped: boolean;
}): Promise<Result<{ reflection: Record<string, unknown> }>> {
  return familyWrite("/api/family/learner/voice/reflections", "POST", {
    ...input,
    clientRequestId: input.clientRequestId ?? newIdempotencyKey(),
  });
}

export function createSupportCardRevision(input: {
  clientRequestId?: string;
  expectedRevision: number;
  strengths: LearnerSupportCard["strengths"];
  preferences: LearnerSupportCard["preferences"];
  usefulSupports: LearnerSupportCard["usefulSupports"];
  requests: LearnerSupportCard["requests"];
}): Promise<Result<SupportCardRevisionResult>> {
  return familyWrite("/api/family/learner/voice/support-card/revisions", "POST", {
    ...input,
    clientRequestId: input.clientRequestId ?? newIdempotencyKey(),
  });
}

export function previewLearnerVoiceShare(input: {
  subjectKind: "support_card" | "goal" | "reflection";
  subjectId: string;
  audience: VoiceShareAudience;
}): Promise<Result<LearnerVoicePreview>> {
  return familyWrite("/api/family/learner/voice/shares/preview", "POST", input);
}

export function createLearnerVoiceShare(input: {
  clientRequestId?: string;
  subjectKind: "support_card" | "goal" | "reflection";
  subjectId: string;
  audience: VoiceShareAudience;
  previewDigest: string;
}): Promise<Result<{ share: LearnerVoiceShare; policyNotice?: LearnerVoicePreview["policyNotice"] }>> {
  return familyWrite("/api/family/learner/voice/shares", "POST", {
    ...input,
    clientRequestId: input.clientRequestId ?? newIdempotencyKey(),
  });
}

export function revokeLearnerVoiceShare(shareId: string): Promise<Result<{ share: LearnerVoiceShare; alreadyRevoked: boolean }>> {
  return familyWrite(`/api/family/learner/voice/shares/${encodeURIComponent(shareId)}/revoke`, "POST", {});
}

export function listAdultSharedVoice(learnerId: string): Promise<Result<{ shares: LearnerVoiceShare[] }>> {
  return familyRead(`/api/family/learners/${encodeURIComponent(learnerId)}/voice/shared`);
}

export function acknowledgeLearnerVoiceShare(
  learnerId: string,
  shareId: string,
  status: "acknowledged" | "routed_for_review" = "acknowledged",
): Promise<Result<{ share: LearnerVoiceShare; reviewItem?: unknown }>> {
  return familyWrite(
    `/api/family/learners/${encodeURIComponent(learnerId)}/voice/shares/${encodeURIComponent(shareId)}/acknowledge`,
    "POST",
    { status },
  );
}

export function getAdultSharedSupportCard(learnerId: string): Promise<Result<{ card: Record<string, unknown> | null }>> {
  return familyRead(`/api/family/learners/${encodeURIComponent(learnerId)}/voice/support-card/shared-view`);
}

export function listAdultVoiceReviewItems(learnerId: string): Promise<Result<{ reviewItems: Array<Record<string, unknown>> }>> {
  return familyRead(`/api/family/learners/${encodeURIComponent(learnerId)}/voice/review-items`);
}

export function resolveAdultVoiceReviewItem(
  learnerId: string,
  reviewItemId: string,
  resolution: "resolved" | "declined",
): Promise<Result<{ reviewItem: Record<string, unknown>; accommodationsChanged: false }>> {
  return familyWrite(
    `/api/family/learners/${encodeURIComponent(learnerId)}/voice/review-items/${encodeURIComponent(reviewItemId)}/resolve`,
    "POST",
    { resolution },
  );
}


export interface SupportAudience {
  relationshipId: string;
  kind: string;
  label: string;
  policyRequiredAdult: boolean;
}

export function listSupportAudiences(learnerId: string): Promise<LxResult<{ audiences: SupportAudience[] }>> {
  return lxCall(`${FAMILY}/learner/support-card/audiences?learnerId=${encodeURIComponent(learnerId)}`);
}
