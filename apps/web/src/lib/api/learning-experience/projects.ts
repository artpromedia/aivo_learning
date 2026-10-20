import { lxCall, type LxResult } from "./transport";

const LEARNING = "/api/bff/learning/api/learning";

export interface ArtifactRevision {
  revisionId: string;
  parentRevisionId: string | null;
  createdAt: string;
  deviceLabel?: string;
  content: ArtifactContent;
  contributions: Array<{
    by: "learner" | "adult" | "ai_suggestion_accepted";
    actorLabel: string;
    span?: [number, number];
  }>;
}

export type ArtifactContent =
  | { kind: "text"; text: string }
  | { kind: "drawing"; mediaId: string }
  | { kind: "audio"; mediaId: string; transcript?: string }
  | { kind: "photo"; mediaId: string; altText: string };

export interface Feedback {
  feedbackId: string;
  revisionId: string;
  source: "tutor" | "teacher" | "adult";
  text: string;
  createdAt: string;
}

export interface Project {
  contractVersion: "lx.v1";
  projectId: string;
  learnerId: string;
  version: number;
  question: string;
  objectives: Array<{ objectiveId: string; label: string; subject: string }>;
  state: "draft" | "active" | "completed" | "archived";
  milestones: Array<{ milestoneId: string; label: string; state: "todo" | "done"; dueAt: string | null }>;
  artifacts: Array<{
    artifactId: string;
    title: string;
    currentRevisionId: string;
    revisions: ArtifactRevision[];
    conflict: null | { theirs: string; yours: string };
  }>;
  feedback: Feedback[];
  suggestions: Array<{
    suggestionId: string;
    revisionId: string;
    source: "tutor";
    text: string;
    state: "open" | "accepted" | "rejected";
  }>;
  workload: { plannerItemId: string | null };
  evidence: { state: "not_evaluated" | "pending_review" | "linked"; criteria: string[] };
}

export interface ProjectSummary {
  projectId: string;
  question: string;
  state: Project["state"];
  updatedAt?: string;
}

export interface ProjectTemplate {
  templateId: string;
  title: string;
  question: string;
  objectiveIds?: string[];
  objectives?: Array<{ objectiveId: string; label: string; subject: string }>;
}

export interface ProjectCapabilityCell {
  subject: string;
  responseMode: string;
  state: "supported" | "unsupported";
  reason?: string;
}

export interface PortfolioEntry {
  entryId: string;
  projectId: string;
  revisionId: string;
  title: string;
  reflection?: string;
  visibility: "private" | "shared";
  shares: PortfolioShare[];
}

export interface PortfolioShare {
  shareId: string;
  revisionId: string;
  audience: Array<{ kind: string; label: string }>;
  state: "active" | "revoked";
  createdAt: string;
  downloadedCopies?: number;
}

export function listProjects(learnerId: string): Promise<LxResult<{ projects: ProjectSummary[] }>> {
  return lxCall(`${LEARNING}/projects?learnerId=${encodeURIComponent(learnerId)}`);
}

export function listProjectTemplates(learnerId: string): Promise<LxResult<{ templates: ProjectTemplate[] }>> {
  return lxCall(`${LEARNING}/projects/templates?learnerId=${encodeURIComponent(learnerId)}`);
}

export function getProjectCapabilities(learnerId: string): Promise<LxResult<{ cells: ProjectCapabilityCell[] }>> {
  return lxCall(`${LEARNING}/projects/capabilities?learnerId=${encodeURIComponent(learnerId)}`);
}

export function createProject(input: {
  learnerId: string;
  templateId: string;
  objectiveIds: string[];
  question: string;
}): Promise<LxResult<Project>> {
  return lxCall(`${LEARNING}/projects`, { method: "POST", body: input });
}

export function getProject(projectId: string): Promise<LxResult<Project>> {
  return lxCall(`${LEARNING}/projects/${encodeURIComponent(projectId)}`);
}

export function saveArtifactRevision(
  projectId: string,
  artifactId: string,
  input: { baseRevisionId: string; content: ArtifactContent; clientEditId: string },
): Promise<LxResult<ArtifactRevision>> {
  return lxCall(
    `${LEARNING}/projects/${encodeURIComponent(projectId)}/artifacts/${encodeURIComponent(artifactId)}/revisions`,
    { method: "POST", body: input, idempotencyKey: input.clientEditId },
  );
}

export function resolveArtifactConflict(
  projectId: string,
  artifactId: string,
  input: { keepRevisionId: string; discardRevisionId?: string; mergedContent?: ArtifactContent },
): Promise<LxResult<ArtifactRevision>> {
  return lxCall(
    `${LEARNING}/projects/${encodeURIComponent(projectId)}/artifacts/${encodeURIComponent(artifactId)}/resolve`,
    { method: "POST", body: input },
  );
}

export function uploadProjectPhoto(projectId: string, file: FormData): Promise<LxResult<{
  uploadId: string;
  state: "pending_upload" | "processing" | "ready" | "rejected";
  reason?: string;
}>> {
  return lxCall(`${LEARNING}/projects/${encodeURIComponent(projectId)}/uploads`, { method: "POST", body: file });
}

export function requestProjectFeedback(
  projectId: string,
  input: { revisionId: string; tutorId?: string },
): Promise<LxResult<{ requestId: string; state: string }>> {
  return lxCall(`${LEARNING}/projects/${encodeURIComponent(projectId)}/feedback-requests`, {
    method: "POST",
    body: input,
  });
}

export function decideProjectSuggestion(
  projectId: string,
  suggestionId: string,
  decision: "accept" | "reject",
): Promise<LxResult<unknown>> {
  return lxCall(
    `${LEARNING}/projects/${encodeURIComponent(projectId)}/suggestions/${encodeURIComponent(suggestionId)}/decision`,
    { method: "POST", body: { decision } },
  );
}

export function completeProjectMilestone(
  projectId: string,
  milestoneId: string,
  baseVersion: number,
): Promise<LxResult<unknown>> {
  return lxCall(
    `${LEARNING}/projects/${encodeURIComponent(projectId)}/milestones/${encodeURIComponent(milestoneId)}/complete`,
    { method: "POST", body: { baseVersion } },
  );
}

export function completeProject(projectId: string, baseVersion: number): Promise<LxResult<Project>> {
  return lxCall(`${LEARNING}/projects/${encodeURIComponent(projectId)}/complete`, {
    method: "POST",
    body: { baseVersion },
  });
}

export function submitProjectReflection(
  projectId: string,
  input: { text?: string; mode: string; skipped: boolean },
): Promise<LxResult<unknown>> {
  return lxCall(`${LEARNING}/projects/${encodeURIComponent(projectId)}/reflection`, { method: "POST", body: input });
}

export function listPortfolio(learnerId: string): Promise<LxResult<{ entries: PortfolioEntry[] }>> {
  return lxCall(`${LEARNING}/portfolio?learnerId=${encodeURIComponent(learnerId)}`);
}

export function getPortfolioEntryRevision(entryId: string): Promise<LxResult<ArtifactRevision>> {
  return lxCall(`${LEARNING}/portfolio/entries/${encodeURIComponent(entryId)}/revision`);
}

export function addPortfolioEntry(input: {
  projectId: string;
  revisionId: string;
  reflection?: string;
}): Promise<LxResult<PortfolioEntry>> {
  return lxCall(`${LEARNING}/portfolio/entries`, { method: "POST", body: input });
}

export function sharePortfolioEntry(
  entryId: string,
  input: {
    audience: Array<{ kind: "guardian" | "teacher" | "care_team"; relationshipId: string }>;
    revisionId: string;
  },
): Promise<LxResult<PortfolioShare>> {
  return lxCall(`${LEARNING}/portfolio/entries/${encodeURIComponent(entryId)}/shares`, {
    method: "POST",
    body: input,
  });
}

export function revokePortfolioShare(shareId: string): Promise<LxResult<unknown>> {
  return lxCall(`${LEARNING}/portfolio/shares/${encodeURIComponent(shareId)}`, { method: "DELETE" });
}

export function listPortfolioSharedWithMe(): Promise<LxResult<{ entries: PortfolioEntry[] }>> {
  return lxCall(`${LEARNING}/portfolio/shared-with-me`);
}
