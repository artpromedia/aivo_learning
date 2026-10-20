import { lxCall, type LxResult } from "./transport";

const FAMILY = "/api/bff/family/api/family";

export interface LearnerGoal {
  goalId: string;
  version: number;
  text: string;
  mode: string;
  state: "active" | "paused" | "done";
  objective?: { objectiveId: string; label: string };
  projectId?: string;
  nextStep: string | null;
  workloadFit: "fits" | "over_budget" | "unknown";
}

export interface SupportShare {
  shareId: string;
  cardVersion: number;
  audience: Array<{ relationshipId: string; label: string }>;
  state: "sent" | "acknowledged" | "routed_for_review" | "revoked";
  acknowledgedAt: string | null;
  reviewTaskId: string | null;
}

export interface SupportCard {
  version: number;
  strengths: string[];
  preferences: string[];
  helpfulSupport: string[];
  requests: string[];
  shares: SupportShare[];
}

export interface SupportAudience {
  relationshipId: string;
  kind: string;
  label: string;
  policyRequiredAdult: boolean;
}

export interface AdultSupportRequest {
  shareId: string;
  learnerId: string;
  learnerName?: string;
  cardVersion: number;
  state: SupportShare["state"];
  createdAt?: string;
  note?: string;
}

export interface ReflectionInput {
  learnerId: string;
  workRef: { kind: string; id: string };
  tried?: string;
  helped?: string;
  nextTry?: string;
  helpWanted?: string;
  mode: string;
  skipped: boolean;
  assistedBy?: "adult";
}

export function listLearnerGoals(learnerId: string): Promise<LxResult<{ goals: LearnerGoal[] }>> {
  return lxCall(`${FAMILY}/learner/goals?learnerId=${encodeURIComponent(learnerId)}`);
}

export function createLearnerGoal(input: {
  learnerId: string;
  text?: string;
  mode: "text" | "speech" | "picture" | "choice" | "aac";
  choiceId?: string;
  objectiveId?: string;
  projectId?: string;
}): Promise<LxResult<LearnerGoal>> {
  return lxCall(`${FAMILY}/learner/goals`, { method: "POST", body: input });
}

export function updateLearnerGoal(
  goalId: string,
  input: { baseVersion: number; text?: string; state?: "active" | "paused" | "done" },
): Promise<LxResult<LearnerGoal>> {
  return lxCall(`${FAMILY}/learner/goals/${encodeURIComponent(goalId)}`, { method: "PATCH", body: input });
}

export function submitLearnerReflection(input: ReflectionInput): Promise<LxResult<unknown>> {
  return lxCall(`${FAMILY}/learner/reflections`, { method: "POST", body: input });
}

export function getSupportCard(learnerId: string): Promise<LxResult<SupportCard>> {
  return lxCall(`${FAMILY}/learner/support-card?learnerId=${encodeURIComponent(learnerId)}`);
}

export function updateSupportCard(input: {
  learnerId: string;
  baseVersion: number;
  strengths: string[];
  preferences: string[];
  helpfulSupport: string[];
  requests: string[];
}): Promise<LxResult<SupportCard>> {
  return lxCall(`${FAMILY}/learner/support-card`, { method: "PUT", body: input });
}

export function listSupportAudiences(learnerId: string): Promise<LxResult<{ audiences: SupportAudience[] }>> {
  return lxCall(`${FAMILY}/learner/support-card/audiences?learnerId=${encodeURIComponent(learnerId)}`);
}

export function shareSupportCard(input: {
  learnerId: string;
  relationshipIds: string[];
  cardVersion: number;
}): Promise<LxResult<SupportShare>> {
  return lxCall(`${FAMILY}/learner/support-card/shares`, { method: "POST", body: input });
}

export function revokeSupportShare(shareId: string): Promise<LxResult<unknown>> {
  return lxCall(`${FAMILY}/learner/support-card/shares/${encodeURIComponent(shareId)}`, { method: "DELETE" });
}

export function listAdultSupportRequests(): Promise<LxResult<{ requests: AdultSupportRequest[] }>> {
  return lxCall(`${FAMILY}/adult/support-requests`);
}

export function acknowledgeSupportRequest(shareId: string, note?: string): Promise<LxResult<unknown>> {
  return lxCall(`${FAMILY}/adult/support-requests/${encodeURIComponent(shareId)}/acknowledge`, {
    method: "POST",
    body: note ? { note } : {},
  });
}
