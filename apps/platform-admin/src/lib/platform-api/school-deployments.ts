import { bffGet, bffMutate } from "./client";
import type { Result } from "./types";

export const DEPLOYMENT_OUTCOMES = ["expand", "revise", "extend", "pause", "end"] as const;
export type DeploymentOutcome = (typeof DEPLOYMENT_OUTCOMES)[number];
export const DEPLOYMENT_STATUSES = [
  "planning",
  "launching",
  "active",
  "in_review",
  "renewal_pending",
  "expanded",
  "revised",
  "extended",
  "paused",
  "ended",
] as const;
export type DeploymentStatus = (typeof DEPLOYMENT_STATUSES)[number];
export const REVIEW_KINDS = ["midpoint", "final", "renewal"] as const;
export type ReviewKind = (typeof REVIEW_KINDS)[number];
export const MILESTONE_KEYS = [
  "roster_ready",
  "devices_ready",
  "teachers_prepared",
  "guardians_onboarded",
  "first_assignment",
  "first_completed_learning",
  "review_scheduled",
] as const;
export type MilestoneKey = (typeof MILESTONE_KEYS)[number];
export type MilestoneStatus = "not_started" | "observed" | "attested" | "blocked";
export type TaskStatus = "open" | "in_progress" | "done" | "dismissed";

export interface Deployment {
  id: string;
  tenantId: string;
  schoolId: string | null;
  status: DeploymentStatus;
  version: number;
  schoolContact: { name: string; email: string; role: string };
  aivoOwnerUserId: string;
  aivoOwnerRole: string;
  launchScope: Record<string, unknown>;
  objectives: Record<string, unknown>[];
  milestonePlan: Record<string, string>;
  reviewSchedule: { at: string; kind: ReviewKind }[];
  nextReviewAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
  [key: string]: unknown;
}

export interface Milestone {
  id: string;
  key: MilestoneKey;
  status: MilestoneStatus;
  observed?: { status?: string; at?: string | null; source?: Record<string, unknown> | null };
  attested?: { at?: string; by?: string; evidenceRefs?: string[]; note?: string } | null;
  blocker?: string | null;
  blockerSince?: string | null;
  [key: string]: unknown;
}

export interface DeploymentTask {
  id: string;
  kind: string;
  title: string;
  status: TaskStatus;
  ownerUserId?: string | null;
  ownerRole?: string | null;
  dueAt?: string | null;
  createdAt?: string;
  updatedAt?: string;
  updatedBy?: string | null;
  evidence?: Record<string, unknown>;
  [key: string]: unknown;
}

export interface EntitlementPreview {
  before: Record<string, unknown>;
  after: Record<string, unknown>;
  learnersAffected: number;
  accessLossAt?: string | null;
  retentionRule?: string | null;
  destructive: boolean;
  digest: string;
  [key: string]: unknown;
}

export interface DeploymentReview {
  id: string;
  kind: ReviewKind;
  outcome: DeploymentOutcome;
  reasons: string[];
  evidence: Record<string, unknown>;
  entitlementPreview?: EntitlementPreview | null;
  billingReceipt?: Record<string, unknown> | null;
  decidedAt?: string;
  decidedBy?: string;
  [key: string]: unknown;
}

export interface DeploymentDetail {
  deployment: Deployment;
  milestones: Milestone[];
  tasks: DeploymentTask[];
  reviews: DeploymentReview[];
  signals: Record<string, unknown>;
}

export interface CreateDeploymentInput {
  tenantId: string;
  schoolId?: string | null;
  enterpriseContractId?: string | null;
  subscriptionId?: string | null;
  schoolContact: { name: string; email: string; role: string };
  aivoOwnerUserId: string;
  aivoOwnerRole: string;
  launchScope: Record<string, unknown>;
  objectives: Record<string, unknown>[];
  milestonePlan: Record<string, string>;
  reviewSchedule: { at: string; kind: ReviewKind }[];
}

export interface DeploymentPatch {
  expectedVersion: number;
  status?: DeploymentStatus;
  enterpriseContractId?: string | null;
  subscriptionId?: string | null;
  schoolContact?: CreateDeploymentInput["schoolContact"];
  aivoOwnerUserId?: string;
  aivoOwnerRole?: string;
  launchScope?: Record<string, unknown>;
  objectives?: Record<string, unknown>[];
  milestonePlan?: Record<string, string>;
  reviewSchedule?: CreateDeploymentInput["reviewSchedule"];
}

const path = "admin/api/admin-svc/platform/deployments";
const fixtureDeployment = (): Deployment => ({
  id: "00000000-0000-4000-8000-000000000007",
  tenantId: "00000000-0000-4000-8000-000000000001",
  schoolId: null,
  status: "planning",
  version: 1,
  schoolContact: { name: "Example School", email: "school@example.invalid", role: "Principal" },
  aivoOwnerUserId: "fixture-owner",
  aivoOwnerRole: "Customer Success",
  launchScope: { grades: "all" },
  objectives: [],
  milestonePlan: {},
  reviewSchedule: [],
});

const adaptArray = <T>(key: string) => (wire: unknown): T[] => {
  const value = (wire as Record<string, unknown> | null)?.[key];
  return Array.isArray(value) ? (value as T[]) : [];
};

export const listDeployments = (filter?: { tenantId?: string; status?: DeploymentStatus }) => {
  const query = new URLSearchParams();
  if (filter?.tenantId) query.set("tenantId", filter.tenantId);
  if (filter?.status) query.set("status", filter.status);
  return bffGet<Deployment[]>(
    `${path}${query.size ? `?${query.toString()}` : ""}`,
    () => [fixtureDeployment()],
    adaptArray<Deployment>("deployments"),
  );
};

export const getDeployment = (id: string): Promise<Result<DeploymentDetail>> =>
  bffGet<DeploymentDetail>(`${path}/${encodeURIComponent(id)}`, () => ({
    deployment: fixtureDeployment(),
    milestones: [],
    tasks: [],
    reviews: [],
    signals: {},
  }));

export const createDeployment = (input: CreateDeploymentInput) =>
  bffMutate<{ deployment: Deployment; milestones: Milestone[] }>("POST", path, input);

export const patchDeployment = (id: string, input: DeploymentPatch, stepUpToken?: string) =>
  bffMutate<{ deployment: Deployment }>("PATCH", `${path}/${encodeURIComponent(id)}`, input, stepUpToken);

export const refreshDeploymentSignals = (id: string, expectedVersion: number) =>
  bffMutate<{ deployment: Deployment; milestones: Milestone[]; tasks: { opened: number; closed: number } }>(
    "POST",
    `${path}/${encodeURIComponent(id)}/refresh-signals`,
    { expectedVersion },
  );

export const attestMilestone = (id: string, key: MilestoneKey, expectedVersion: number, evidenceRefs: string[], note: string) =>
  bffMutate<{ milestone: Milestone; deployment: Deployment }>(
    "POST",
    `${path}/${encodeURIComponent(id)}/milestones/${encodeURIComponent(key)}/attest`,
    { expectedVersion, evidenceRefs, note },
  );

export const blockMilestone = (id: string, key: MilestoneKey, expectedVersion: number, blocker: string) =>
  bffMutate<{ milestone: Milestone; deployment: Deployment }>(
    "POST",
    `${path}/${encodeURIComponent(id)}/milestones/${encodeURIComponent(key)}/block`,
    { expectedVersion, blocker },
  );

export const unblockMilestone = (id: string, key: MilestoneKey, expectedVersion: number) =>
  bffMutate<{ milestone: Milestone; deployment: Deployment }>(
    "POST",
    `${path}/${encodeURIComponent(id)}/milestones/${encodeURIComponent(key)}/unblock`,
    { expectedVersion },
  );

export const createDeploymentTask = (
  id: string,
  input: { expectedVersion: number; kind: string; title: string; ownerUserId?: string | null; ownerRole?: string | null; dueAt?: string | null; evidence?: Record<string, unknown> },
) => bffMutate<{ task: DeploymentTask }>("POST", `${path}/${encodeURIComponent(id)}/tasks`, input);

export const patchDeploymentTask = (
  id: string,
  taskId: string,
  input: { expectedVersion: number; status?: TaskStatus; evidence?: Record<string, unknown>; note?: string; ownerUserId?: string | null; dueAt?: string | null },
) => bffMutate<{ task: DeploymentTask }>("PATCH", `${path}/${encodeURIComponent(id)}/tasks/${encodeURIComponent(taskId)}`, input);

export const previewDeploymentReview = (
  id: string,
  expectedVersion: number,
  outcome: DeploymentOutcome,
  proposedEntitlement: Record<string, unknown>,
) => bffMutate<{ entitlementPreview: EntitlementPreview }>(
  "POST",
  `${path}/${encodeURIComponent(id)}/reviews/preview`,
  { expectedVersion, outcome, proposedEntitlement },
);

export const submitDeploymentReview = (
  id: string,
  input: {
    reviewId?: string;
    expectedVersion: number;
    kind: ReviewKind;
    outcome: DeploymentOutcome;
    reasons: string[];
    evidence: Record<string, unknown>;
    entitlementPreviewDigest: string | null;
    execute?: boolean;
    proposedEntitlement?: Record<string, unknown>;
  },
  stepUpToken?: string,
) => bffMutate<{ review: DeploymentReview; deployment: Deployment; warnings?: string[] }>("POST", `${path}/${encodeURIComponent(id)}/reviews`, input, stepUpToken);
