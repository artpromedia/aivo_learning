import type {
  ContributionKind,
  ProjectCapabilityCell as ContractProjectCapabilityCell,
  ProjectStatus,
  PortfolioShareAudience,
} from "@aivo/aivo-intelligence-contracts";
import type { Result } from "@/lib/contracts/types";
import { familyWrite } from "./transport";
import { learningRead, learningWrite, newIdempotencyKey } from "./transport";

export type UiArtifactContent =
  | { kind: "text"; text: string }
  | { kind: "drawing"; mediaId: string }
  | { kind: "audio"; mediaId: string; transcript?: string }
  | { kind: "photo"; mediaId: string; altText: string };

export interface ArtifactRevision {
  revisionId: string;
  parentRevisionId: string | null;
  createdAt: string;
  deviceLabel?: string;
  content: UiArtifactContent;
  contributions: ContributionKind[];
}

export type ArtifactContent = UiArtifactContent;

const pendingIntentIds = new Map<string, string>();

function intentId(key: string): string {
  const existing = pendingIntentIds.get(key);
  if (existing) return existing;
  const created = newIdempotencyKey();
  pendingIntentIds.set(key, created);
  return created;
}

function completeIntent(key: string): void {
  pendingIntentIds.delete(key);
}

function hasResultData<T>(
  result: Result<T>,
): result is Result<T> & { status: "success"; data: T } {
  return result.status === "success" && result.data !== undefined;
}

function failedResult<T>(result: Result<unknown>): Result<T> {
  if (result.status === "loading") return { status: "loading" };
  return {
    status: "error",
    error: result.error ?? { code: "SVC_EMPTY_RESPONSE", message: "The service returned no data" },
  };
}

export interface Feedback {
  feedbackId: string;
  revisionId: string;
  source: "tutor_ai" | "adult";
  text: string;
  currency: "current" | "stale";
  createdAt: string;
}

export interface Project {
  projectId: string;
  learnerId: string;
  version: number;
  question: string;
  objectives: Array<{ objectiveId: string; label: string; subject: string }>;
  state: ProjectStatus;
  milestones: Array<{ milestoneId: string; label: string; state: "planned" | "in_progress" | "done" | "skipped"; version: number }>;
  artifacts: Array<{
    artifactId: string;
    title: string;
    currentRevisionId: string;
    version: number;
    revisions: ArtifactRevision[];
    conflict: null | { theirs: ArtifactRevision; mine: ArtifactRevision };
  }>;
  feedback: Feedback[];
  suggestions: Array<{
    suggestionId: string;
    revisionId: string;
    source: "tutor_ai" | "adult";
    text: string;
    state: "proposed" | "accepted" | "rejected" | "stale";
  }>;
  workload: { plannerItemId: string | null };
  evidence: { state: "not_evaluated" | "pending_review" | "linked"; criteria: string[] };
}

export interface ProjectSummary {
  projectId: string;
  question: string;
  state: ProjectStatus;
  updatedAt?: string;
}

export interface ProjectTemplate {
  templateId: string;
  key: string;
  title: string;
  question: string;
  reviewStatus: "reviewed" | "draft_pending_review";
  subjectKeys: string[];
  responseMethods: Array<"writing" | "drawing" | "diagram" | "audio" | "photo_of_physical_work" | "selection" | "aac" | "scribed">;
  milestones: Array<{ title: string; objectiveRef: string | null; estimatedMinutes: number | null }>;
  objectiveRefs: Array<{ ref: string; label: string; subjectKey: string }>;
}

export interface PortfolioEntry {
  entryId: string;
  projectId: string;
  artifactId: string;
  revisionId: string;
  title: string;
  reflection?: string;
  visibility: "private" | "shared";
  shares: PortfolioShare[];
  copyNotice?: string;
}

export interface PortfolioShare {
  shareId: string;
  revisionId: string;
  audience: PortfolioShareAudience;
  audienceNames: string[];
  state: "active" | "revoked" | "expired";
  createdAt: string;
  copyNotice?: string;
}

export interface PortfolioSharePreview {
  audience: PortfolioShareAudience;
  audienceAvailable: boolean;
  unavailableReason: string | null;
  members: Array<{ userId: string; displayName: string; relationship: string }>;
  revision: ArtifactRevision;
  mediaReady: boolean;
  copyNotice: string;
}

export interface PortfolioSharedItem {
  shareId: string;
  entryId: string;
  learnerId: string;
  revisionId: string;
  audience: PortfolioShareAudience;
  status: "active" | "revoked" | "expired";
  title: string;
}

type ProjectWire = {
  id: string;
  learnerId: string;
  title: string;
  drivingQuestion: string;
  objectiveRefs?: Array<{ ref: string; label?: string; subjectKey?: string }>;
  status: ProjectStatus;
  version: number;
  updatedAt: string;
};

type RevisionWire = {
  id: string;
  baseRevisionId?: string | null;
  parentRevisionIds?: string[];
  content: { blocks?: Array<{ id?: string; type?: string; text?: string; mediaId?: string; altText?: string; transcript?: string }> };
  provenance?: { contributions?: Array<{ kind: ContributionKind }> };
  createdAt: string;
};

function uiContent(revision: RevisionWire): UiArtifactContent {
  const block = revision.content.blocks?.[0];
  if (block?.type === "media") return { kind: "photo", mediaId: block.mediaId ?? "", altText: block.altText ?? "" };
  if (block?.type === "drawing") return { kind: "drawing", mediaId: block.mediaId ?? "" };
  return { kind: "text", text: revision.content.blocks?.map((item) => item.text ?? "").join("\n") ?? "" };
}

function uiRevision(revision: RevisionWire): ArtifactRevision {
  return {
    revisionId: revision.id,
    parentRevisionId: revision.baseRevisionId ?? revision.parentRevisionIds?.[0] ?? null,
    createdAt: revision.createdAt,
    content: uiContent(revision),
    contributions: revision.provenance?.contributions?.map((item) => item.kind) ?? [],
  };
}

function uiProject(wire: ProjectWire, milestones: Array<Record<string, unknown>> = [], artifacts: Array<Record<string, unknown>> = []): Project {
  const mappedArtifacts = artifacts.map((artifact) => {
    const revisions = (Array.isArray(artifact.revisions)
      ? artifact.revisions
      : [
          ...((Array.isArray(artifact.conflictedRevisions) ? artifact.conflictedRevisions : []) as RevisionWire[]),
          ...((artifact.head ? [artifact.head] : []) as RevisionWire[]),
        ]).map((revision) => uiRevision(revision as RevisionWire));
    const feedback = (Array.isArray(artifact.feedback) ? artifact.feedback : []) as Array<Record<string, unknown>>;
    const suggestions = (Array.isArray(artifact.openSuggestions) ? artifact.openSuggestions : []) as Array<Record<string, unknown>>;
    const conflict = revisions.length > 1 ? { theirs: revisions[0]!, mine: revisions[1]! } : null;
    return {
      artifactId: String(artifact.id),
      title: String(artifact.title ?? ""),
      currentRevisionId: String(artifact.headRevisionId ?? ""),
      version: Number(artifact.version ?? 0),
      revisions,
      conflict,
      feedback,
      suggestions,
    };
  });
  return {
    projectId: wire.id,
    learnerId: wire.learnerId,
    version: wire.version,
    question: wire.drivingQuestion,
    objectives: (wire.objectiveRefs ?? []).map((item) => ({
      objectiveId: item.ref,
      label: item.label ?? item.ref,
      subject: item.subjectKey ?? "",
    })),
    state: wire.status,
    milestones: milestones.map((item) => ({
      milestoneId: String(item.id),
      label: String(item.title ?? ""),
      state: item.status as Project["milestones"][number]["state"],
      version: Number(item.version ?? 0),
    })),
    artifacts: mappedArtifacts.map(({ feedback: _feedback, suggestions: _suggestions, ...item }) => item),
    feedback: mappedArtifacts.flatMap((artifact) =>
      artifact.feedback.map((item) => ({
        feedbackId: String(item.id),
        revisionId: String(item.revisionId),
        source: item.authorKind === "adult" ? "adult" as const : "tutor_ai" as const,
        text: String(item.body ?? ""),
        currency: item.currency === "stale" ? "stale" as const : "current" as const,
        createdAt: String(item.createdAt ?? ""),
      })),
    ),
    suggestions: mappedArtifacts.flatMap((artifact) =>
      artifact.suggestions.map((item) => ({
        suggestionId: String(item.id),
        revisionId: String(item.baseRevisionId ?? ""),
        source: item.source === "adult" ? "adult" as const : "tutor_ai" as const,
        text: String(item.proposedText ?? ""),
        state: item.status as Project["suggestions"][number]["state"],
      })),
    ),
    workload: { plannerItemId: null },
    evidence: { state: "not_evaluated", criteria: [] },
  };
}

export async function listProjects(learnerId: string): Promise<Result<{ projects: ProjectSummary[] }>> {
  const result = await learningRead<{ projects: ProjectWire[] }>(`/api/learning/learners/${encodeURIComponent(learnerId)}/projects`);
  if (!hasResultData(result)) return failedResult(result);
  return { status: "success", data: { projects: result.data.projects.map((p) => ({ projectId: p.id, question: p.drivingQuestion, state: p.status, updatedAt: p.updatedAt })) } };
}

export function listProjectTemplates(_learnerId: string): Promise<Result<{ templates: ProjectTemplate[] }>> {
  return learningRead<{ templates: Array<Pick<ProjectTemplate, "key" | "title" | "reviewStatus" | "objectiveRefs" | "subjectKeys" | "responseMethods" | "milestones"> & { drivingQuestion: string }> }>(
    "/api/learning/projects/capabilities",
  ).then((result) => {
    if (!hasResultData(result)) return failedResult(result);
    return {
      status: "success" as const,
      data: {
        templates: result.data.templates.map((template) => ({
          templateId: template.key,
          key: template.key,
          title: template.title,
          question: template.drivingQuestion,
          reviewStatus: template.reviewStatus,
          subjectKeys: template.subjectKeys,
          responseMethods: template.responseMethods,
          milestones: template.milestones,
          objectiveRefs: template.objectiveRefs ?? [],
        })),
      },
    };
  });
}

export function getProjectCapabilities(_learnerId: string): Promise<Result<{ cells: ContractProjectCapabilityCell[] }>> {
  return learningRead<{ cells: ContractProjectCapabilityCell[] }>("/api/learning/projects/capabilities");
}

export async function createProject(input: {
  learnerId: string;
  templateId: string;
  objectiveRefs: string[];
  question: string;
  subjectKeys: string[];
  responseMethods: ProjectTemplate["responseMethods"];
  milestones: ProjectTemplate["milestones"];
}): Promise<Result<Project>> {
  const intentKey = `create-project:${JSON.stringify(input)}`;
  const result = await learningWrite<{ project: ProjectWire; milestones?: Array<Record<string, unknown>> }>(
    `/api/learning/learners/${encodeURIComponent(input.learnerId)}/projects`,
    "POST",
    {
      clientRequestId: intentId(intentKey),
      templateKey: input.templateId,
      title: input.question.slice(0, 120),
      drivingQuestion: input.question,
      objectiveRefs: input.objectiveRefs,
      subjectKeys: input.subjectKeys,
      responseMethods: input.responseMethods,
      milestones: input.milestones,
    },
  );
  if (!hasResultData(result)) return failedResult(result);
  completeIntent(intentKey);
  return { status: "success", data: uiProject(result.data.project, result.data.milestones) };
}

export async function getProject(projectId: string): Promise<Result<Project>> {
  const result = await learningRead<{ project: ProjectWire; milestones: Array<Record<string, unknown>>; artifacts: Array<Record<string, unknown>> }>(
    `/api/learning/projects/${encodeURIComponent(projectId)}`,
  );
  if (!hasResultData(result)) return failedResult(result);
  const revisionResults = await Promise.all(result.data.artifacts.map((artifact) =>
    learningRead<{ revisions: RevisionWire[] }>(`/api/learning/artifacts/${encodeURIComponent(String(artifact.id))}/revisions`),
  ));
  const failed = revisionResults.find((revisionResult) => !hasResultData(revisionResult));
  if (failed) return failedResult(failed);
  const artifacts = result.data.artifacts.map((artifact, index) => ({
    ...artifact,
    revisions: revisionResults[index] && hasResultData(revisionResults[index]) ? revisionResults[index].data.revisions : [],
  }));
  return { status: "success", data: uiProject(result.data.project, result.data.milestones, artifacts) };
}

function wireContent(content: ArtifactContent): { blocks: Array<Record<string, unknown>> } {
  if (content.kind === "text") return { blocks: [{ id: "text", type: "text", text: content.text }] };
  if (content.kind === "photo" || content.kind === "audio") return { blocks: [{ id: content.kind, type: "media", mediaId: content.mediaId }] };
  return { blocks: [{ id: "drawing", type: "drawing", mediaId: content.mediaId }] };
}

export async function saveArtifactRevision(
  _projectId: string,
  artifactId: string,
  input: { baseRevisionId: string | null; content: ArtifactContent; clientRevisionId?: string; clientEditId?: string },
): Promise<Result<ArtifactRevision>> {
  const clientRevisionId = input.clientRevisionId ?? input.clientEditId ?? newIdempotencyKey();
  const result = await learningWrite<{ revision: RevisionWire }>(
    `/api/learning/artifacts/${encodeURIComponent(artifactId)}/revisions`,
    "POST",
    { baseRevisionId: input.baseRevisionId, clientRevisionId, content: wireContent(input.content) },
  );
  if (!hasResultData(result)) return failedResult(result);
  return { status: "success", data: uiRevision(result.data.revision) };
}

export function revisionConflictDetails(result: Result<unknown>): {
  head: ArtifactRevision;
  preserved: ArtifactRevision;
  expectedVersion: number;
} | null {
  if (result.status !== "error" || result.error?.code !== "revision_conflict") return null;
  const body = result.error.details?.body as {
    error?: {
      details?: {
        head?: RevisionWire;
        preserved?: RevisionWire;
        artifact?: { version?: number };
      };
    };
  } | undefined;
  const details = body?.error?.details;
  if (!details?.head || !details.preserved || typeof details.artifact?.version !== "number") return null;
  return {
    head: uiRevision(details.head),
    preserved: uiRevision(details.preserved),
    expectedVersion: details.artifact.version,
  };
}

export function resolveArtifactConflict(
  _projectId: string,
  artifactId: string,
  input: { keepRevisionId: string; discardRevisionId: string; content: ArtifactContent; expectedVersion: number },
): Promise<Result<ArtifactRevision>> {
  const intentKey = `reconcile:${artifactId}:${input.keepRevisionId}:${input.discardRevisionId}:${input.expectedVersion}:${JSON.stringify(input.content)}`;
  return learningWrite<{ revision: RevisionWire }>(
    `/api/learning/artifacts/${encodeURIComponent(artifactId)}/reconcile`,
    "POST",
    {
      clientRevisionId: intentId(intentKey),
      keepRevisionIds: [input.keepRevisionId, input.discardRevisionId],
      expectedVersion: input.expectedVersion,
      content: wireContent(input.content),
    },
  ).then((result) => {
    if (!hasResultData(result)) return failedResult(result);
    completeIntent(intentKey);
    return { status: "success", data: uiRevision(result.data.revision) };
  });
}

export async function uploadProjectPhoto(projectId: string, file: FormData, altText = ""): Promise<Result<{ mediaId: string; state: string; reason?: string }>> {
  const photo = file.get("file");
  if (!(photo instanceof Blob)) {
    return { status: "error", error: { code: "invalid_media", message: "A photo file is required" } };
  }
  const intentKey = `project-media:${projectId}:${photo.size}:${photo.type}:${altText}`;
  const digest = await crypto.subtle.digest("SHA-256", await photo.arrayBuffer());
  const sha256 = [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
  const intent = await learningWrite<{ media: { id: string; status: string; rejectionReason?: string | null }; upload: { path: string } }>(
    `/api/learning/projects/${encodeURIComponent(projectId)}/media/intents`,
    "POST",
    {
      uploadKey: intentId(`${intentKey}:${sha256}`),
      kind: "photo",
      mime: photo.type,
      bytes: photo.size,
      sha256,
      altText,
    },
  );
  if (!hasResultData(intent)) return failedResult(intent);
  const uploaded = await learningWrite<{ media: { id: string; status: string; rejectionReason?: string | null } }>(
    intent.data.upload.path,
    "PUT",
    photo,
  );
  if (!hasResultData(uploaded)) return failedResult(uploaded);
  completeIntent(`${intentKey}:${sha256}`);
  return {
    status: "success",
    data: { mediaId: uploaded.data.media.id, state: uploaded.data.media.status, reason: uploaded.data.media.rejectionReason ?? undefined },
  };
}

export function requestProjectFeedback(
  _projectId: string,
  input: { artifactId?: string; revisionId: string; tutorId?: string },
): Promise<Result<unknown>> {
  if (!input.artifactId) return Promise.resolve({ status: "error", error: { code: "artifact_required", message: "Choose work to request feedback" } });
  const intentKey = `feedback:${input.artifactId}:${input.revisionId}`;
  return learningWrite(`/api/learning/artifacts/${encodeURIComponent(input.artifactId)}/feedback`, "POST", {
    clientRequestId: intentId(intentKey),
    revisionId: input.revisionId,
    body: "Please give feedback on this version.",
  }).then((result) => {
    if (result.status === "success") completeIntent(intentKey);
    return result;
  });
}

export function decideProjectSuggestion(
  _projectId: string,
  suggestionId: string,
  decision: "accept" | "reject",
): Promise<Result<unknown>> {
  const intentKey = `suggestion:${suggestionId}:${decision}`;
  return learningWrite(`/api/learning/suggestions/${encodeURIComponent(suggestionId)}/decision`, "POST", {
    ...(decision === "accept" ? { clientRevisionId: intentId(intentKey) } : {}),
    decision,
  }).then((result) => {
    if (result.status === "success") completeIntent(intentKey);
    return result;
  });
}

export type GoalStatus = "met_independently" | "met_with_support" | "partially_met" | "not_yet" | "not_assessed";

export interface GoalReport {
  projectId: string;
  projectStatus: string;
  goals: Array<{
    ref: string;
    subjectKey: string | null;
    label: string;
    role: "assigned" | "project";
    status: GoalStatus;
    evidence: Array<{ artifactId: string; rating: string; independence: string; criteria: Array<{ criterionKey: string; level: string }> }>;
    notEligible: Array<{ criterionKey: string; reasons: string[] }>;
  }>;
  note: string;
  masteryWritten: false;
}

/** Coordinated-unit goal report: one honest status per objective. */
export async function getProjectGoalReport(projectId: string): Promise<Result<GoalReport>> {
  const result = await learningRead<{ report: GoalReport }>(`/api/learning/projects/${encodeURIComponent(projectId)}/goal-report`);
  if (!hasResultData(result)) return failedResult(result);
  return { status: "success", data: result.data.report };
}

export function completeProjectMilestone(projectId: string, milestoneId: string, baseVersion: number): Promise<Result<unknown>> {
  return learningWrite(`/api/learning/milestones/${encodeURIComponent(milestoneId)}`, "PATCH", { expectedVersion: baseVersion, status: "done" });
}

export async function completeProject(projectId: string, baseVersion: number): Promise<Result<Project>> {
  const current = await getProject(projectId);
  if (!hasResultData(current)) return failedResult(current);
  const result = await learningWrite<{ project: ProjectWire }>(
    `/api/learning/projects/${encodeURIComponent(projectId)}`,
    "PATCH",
    { expectedVersion: baseVersion, status: "completed" },
  );
  if (!hasResultData(result)) return failedResult(result);
  return { status: "success", data: { ...current.data, state: result.data.project.status, version: result.data.project.version } };
}

export function submitProjectReflection(
  projectId: string,
  input: { text?: string; skipped: boolean },
): Promise<Result<unknown>> {
  const intentKey = `project-reflection:${projectId}:${JSON.stringify(input)}`;
  return familyWrite("/api/family/learner/voice/reflections", "POST", {
    clientRequestId: intentId(intentKey),
    projectId,
    skipped: input.skipped,
    responses: input.text
      ? { tried: { mode: "text", value: input.text.slice(0, 280), symbolRefs: [] } }
      : {},
  }).then((result) => {
    if (result.status === "success") completeIntent(intentKey);
    return result;
  });
}

export async function listPortfolio(learnerId: string): Promise<Result<{ entries: PortfolioEntry[] }>> {
  return learningRead<{ entries: Array<Record<string, unknown>> }>(
    `/api/learning/learners/${encodeURIComponent(learnerId)}/portfolio/entries`,
  ).then((result) => {
    if (!hasResultData(result)) return failedResult(result);
    return {
      status: "success" as const,
      data: {
        entries: result.data.entries.map((item) => ({
              entryId: String(item.id),
              projectId: String(item.projectId),
              artifactId: String(item.artifactId),
              revisionId: String(item.revisionId),
              title: String(item.title ?? ""),
              visibility: item.status === "shared" ? "shared" as const : "private" as const,
              shares: Array.isArray(item.shares)
                ? (item.shares as Array<Record<string, unknown>>).map((share) => ({
                  shareId: String(share.id),
                  revisionId: String(share.revisionId),
                  audience: share.audience as PortfolioShareAudience,
                  audienceNames: Array.isArray(share.audienceNames) ? share.audienceNames as string[] : [],
                  state: share.status as PortfolioShare["state"],
                  createdAt: String(share.createdAt ?? ""),
                  copyNotice: typeof share.copyNotice === "string" ? share.copyNotice : undefined,
                  }))
                : [],
        })),
      },
    };
  });
}

export function getPortfolioEntryRevision(artifactId: string, revisionId: string): Promise<Result<ArtifactRevision>> {
  return learningRead<{ revisions: RevisionWire[] }>(`/api/learning/artifacts/${encodeURIComponent(artifactId)}/revisions`)
    .then((result) => {
      if (!hasResultData(result)) return failedResult(result);
      const revision = result.data.revisions.find((item) => item.id === revisionId);
      return revision
        ? { status: "success" as const, data: uiRevision(revision) }
        : { status: "error", error: { code: "revision_not_found", message: "Pinned work is unavailable" } };
    });
}

export function addPortfolioEntry(input: {
  learnerId: string;
  artifactId: string;
  projectId: string;
  revisionId: string;
  title: string;
  reflection?: string;
}): Promise<Result<PortfolioEntry>> {
  const intentKey = `portfolio-entry:${input.learnerId}:${input.artifactId}:${input.revisionId}:${input.title}`;
  return learningWrite<{ entry: Record<string, unknown> }>(
    `/api/learning/learners/${encodeURIComponent(input.learnerId)}/portfolio/entries`,
    "POST",
    { clientRequestId: intentId(intentKey), artifactId: input.artifactId, revisionId: input.revisionId, title: input.title },
  ).then((result) => {
    if (!hasResultData(result)) return failedResult(result);
    completeIntent(intentKey);
    return {
      status: "success" as const,
      data: {
        entryId: String(result.data.entry.id),
        projectId: input.projectId,
        artifactId: input.artifactId,
        revisionId: String(result.data.entry.revisionId),
        title: String(result.data.entry.title),
        visibility: "private" as const,
        shares: [],
      },
    };
  });
}

export function previewPortfolioShare(
  entryId: string,
  audience: PortfolioShareAudience,
): Promise<Result<PortfolioSharePreview>> {
  return learningWrite<Omit<PortfolioSharePreview, "revision"> & { revision: RevisionWire }>(
    `/api/learning/portfolio/entries/${encodeURIComponent(entryId)}/shares/preview`,
    "POST",
    { audience },
  ).then((result) => {
    if (!hasResultData(result)) return failedResult(result);
    return { status: "success" as const, data: { ...result.data, revision: uiRevision(result.data.revision) } };
  });
}

export function sharePortfolioEntry(
  entryId: string,
  audience: PortfolioShareAudience,
): Promise<Result<PortfolioShare>> {
  const intentKey = `portfolio-share:${entryId}:${audience}`;
  return learningWrite<{ share: Record<string, unknown>; members?: Array<{ displayName: string; relationship: string }>; copyNotice?: string }>(
    `/api/learning/portfolio/entries/${encodeURIComponent(entryId)}/shares`,
    "POST",
    { clientRequestId: intentId(intentKey), audience },
  ).then((result) => {
    if (!hasResultData(result)) return failedResult(result);
    completeIntent(intentKey);
    return {
      status: "success" as const,
      data: {
        shareId: String(result.data.share.id),
        revisionId: String(result.data.share.revisionId),
        audience: result.data.share.audience as PortfolioShareAudience,
        audienceNames: (result.data.members ?? []).map((member) => member.displayName),
        state: "active" as const,
        createdAt: String(result.data.share.createdAt ?? ""),
        copyNotice: result.data.copyNotice,
      },
    };
  });
}

export function revokePortfolioShare(shareId: string): Promise<Result<unknown>> {
  return learningWrite(`/api/learning/portfolio/shares/${encodeURIComponent(shareId)}/revoke`, "POST");
}

export async function listPortfolioSharedWithMe(learnerId: string): Promise<Result<{ shares: PortfolioSharedItem[] }>> {
  const query = `?learnerId=${encodeURIComponent(learnerId)}`;
  return learningRead<{ shares: Array<Record<string, unknown>> }>(`/api/learning/portfolio/shared-with-me${query}`).then((result) => {
    if (!hasResultData(result)) return failedResult(result);
    return {
      status: "success" as const,
      data: {
        shares: result.data.shares.map((item) => ({
              shareId: String(item.id),
              entryId: String(item.entryId),
              learnerId: String(item.learnerId),
              revisionId: String(item.revisionId),
              audience: item.audience as PortfolioShareAudience,
              status: item.status as PortfolioSharedItem["status"],
              title: String(item.title ?? ""),
        })),
      },
    };
  });
}

export function getPortfolioShare(shareId: string): Promise<Result<{
  title: string;
  revision: ArtifactRevision;
  copyNotice: string;
}>> {
  return learningRead<{
    entry: { title: string };
    revision: RevisionWire;
    copyNotice: string;
  }>(`/api/learning/portfolio/shares/${encodeURIComponent(shareId)}`).then((result) => {
    if (!hasResultData(result)) return failedResult(result);
    return {
      status: "success" as const,
      data: { title: result.data.entry.title, revision: uiRevision(result.data.revision), copyNotice: result.data.copyNotice },
    };
  });
}
