import * as Crypto from "expo-crypto";
import * as FileSystem from "expo-file-system/legacy";
import { PORTFOLIO_SHARE_AUDIENCES, VOICE_SHARE_AUDIENCES, type ClassroomCommandKind, type EffectiveClassroomState, type LearnerExpression, type PortfolioShareAudience, type ReflectionPrompt, type VoiceShareAudience } from "@aivo/aivo-intelligence-contracts";
import {
  acknowledgeLearnerVoiceShare,
  createLearnerVoiceGoal,
  createLearnerVoiceShare,
  createSupportCardRevision,
  getLearnerSupportCard,
  getLearnerVoiceOverview,
  listAdultSharedVoice,
  previewLearnerVoiceShare,
  revokeLearnerVoiceShare,
  submitLearnerVoiceReflection,
  updateLearnerVoiceGoal,
} from "@/lib/api/learning-experience/learner-voice";
import {
  acceptCoLearningOffer as acceptCoLearningOfferRequest,
  createCoLearningInvitation as createCoLearningInvitationRequest,
  declineCoLearningOffer as declineCoLearningOfferRequest,
  endCoLearning as endCoLearningRequest,
  getCoLearningCoach as getCoLearningCoachRequest,
  getCoLearningDebrief as getCoLearningDebriefRequest,
  getCoLearningSession as getCoLearningSessionRequest,
  heartbeatCoLearning as heartbeatCoLearningRequest,
  joinCoLearning as joinCoLearningRequest,
  leaveCoLearning as leaveCoLearningRequest,
  recordCoLearningObservation as recordCoLearningObservationRequest,
  rotateCoLearningInviteCode as rotateCoLearningInviteCodeRequest,
  sendCoLearningAction as sendCoLearningActionRequest,
} from "@/lib/api/learning-experience/co-learning";
import type { AdultCoLearningStatus, CoLearningStatusView } from "@/lib/api/learning-experience/co-learning";
import type { Result } from "@/lib/contracts/types";
import {
  approveClassroomRecommendation,
  createClassroomGroup as createClassroomGroupRequest,
  createClassroomSession as createClassroomSessionRequest,
  dissolveClassroomGroup,
  getClassroomGroups,
  getClassroomPrepare,
  getClassroomReview as getClassroomReviewRequest,
  getClassroomSession,
  getClassroomSignals,
  getLearnerClassroomSessions,
  joinLearnerClassroomSession as joinLearnerClassroomSessionRequest,
  listTeacherAssignments,
  listTeacherClasses,
  sendClassroomCommand as sendClassroomCommandRequest,
  updateClassroomGroup as updateClassroomGroupRequest,
} from "@/lib/api/learning-experience/classroom";
import type { ClassroomReview as ApiClassroomReview, ClassroomPrepare, LearnerClassroomSession } from "@/lib/api/learning-experience/classroom";
import type {
  ArtifactContent, ArtifactRevision, ClassroomLive, CoachView, ContributionKind, Debrief, LearnerGoal, OfflineOp, PortfolioEntry, PortfolioShare, Project, ProjectSummary, ProjectTemplate, SupportAudience, SupportCard, SupportCardSharePreview, KeyedSupportRequest,
} from "./types";
import type {
  OfflineCatalogPackage,
  OfflineContactResponse,
  OfflineGrantResponse,
  OfflineManifestKeySet,
  OfflineReadyResponse,
  OfflineReconcileResponse,
} from "./offlinePackages";
import { lxCall, type LxResult } from "./transport";

const LEARNING = "/api/bff/learning/api/learning";
const encode = encodeURIComponent;
const q = (key: string, value: string) => `${key}=${encode(value)}`;
const keys = new Map<string, string>();
const templateCache = new Map<string, ProjectTemplate>();
const portfolioCache = new Map<string, PortfolioEntry>();
const artifactVersions = new Map<string, number>();

type ObjectiveWire = { ref?: string; objectiveId?: string; label?: string; subjectKey?: string; subject?: string };
type RevisionWire = {
  id?: string; revisionId?: string; baseRevisionId?: string | null; parentRevisionIds?: string[];
  content?: { blocks?: Array<{ type?: string; mediaId?: string; altText?: string; text?: string }> };
  createdAt?: string; provenance?: { contributions?: unknown }; contributions?: unknown;
};
type MilestoneWire = { id?: string; milestoneId?: string; title?: string; label?: string; status?: Project["milestones"][number]["state"]; state?: Project["milestones"][number]["state"]; version?: number };
type ArtifactWire = {
  id: string; artifactId?: string; title?: string; headRevisionId?: string; currentRevisionId?: string; version?: number;
  revisions?: RevisionWire[]; conflictedRevisions?: RevisionWire[]; head?: RevisionWire;
  feedback?: Array<{ id?: string; revisionId?: string; authorKind?: string; body?: string; currency?: string; createdAt?: string }>;
  openSuggestions?: Array<{ id?: string; baseRevisionId?: string; source?: string; proposedText?: string; status?: Project["suggestions"][number]["state"] }>;
};
type ProjectWire = {
  id: string; projectId?: string; learnerId?: string; version?: number; drivingQuestion?: string; question?: string;
  objectiveRefs?: ObjectiveWire[]; status: Project["state"]; state?: Project["state"]; updatedAt?: string;
};
type ProjectResponse = (ProjectWire | { project: ProjectWire }) & { artifacts?: ArtifactWire[]; milestones?: MilestoneWire[] };
type TemplateWire = Omit<ProjectTemplate, "templateId" | "question" | "objectiveIds" | "objectiveRefs"> & {
  key: string; drivingQuestion: string; reviewStatus?: string; objectiveRefs?: ObjectiveWire[];
};
type ShareWire = {
  id?: string; shareId?: string; entryId?: string; projectId?: string; artifactId?: string; revisionId?: string; title?: string;
  audience: PortfolioShareAudience; audienceNames?: string[]; status: PortfolioShare["state"]; createdAt?: string;
  copyNotice?: string; downloadedCopies?: number;
};
type EntryWire = { id: string; projectId?: string; artifactId: string; revisionId: string; title?: string; status?: string; shares?: ShareWire[] };
type SharePreviewWire = { audienceAvailable: boolean; revision: RevisionWire; copyNotice?: string; members?: Array<{ displayName: string }> };

function fromVoiceResult<T>(result: Result<T>): LxResult<T> {
  if (result.status === "success" && result.data !== undefined) return { ok: true, data: result.data };
  const error = result.error;
  const status = null;
  const code = error?.code ?? "";
  return {
    ok: false,
    kind: code === "feature_disabled" ? "unavailable"
      : ["adult_token_required", "adult_relationship_required", "adult_not_invited", "co_learning_not_found", "invite_invalid"].includes(code) ? "forbidden"
      : ["co_learning_already_live", "stale_version", "stale_session", "session_already_live", "illegal_transition", "idempotency_key_conflict", "workload_conflict", "stale_version"].includes(code) ? "conflict"
          : code === "invite_expired" ? "expired"
            : "invalid",
    status,
    error: error?.code ?? null,
    body: error?.details ?? null,
  };
}

function intentKey(key: string): string {
  let value = keys.get(key);
  if (!value) {
    value = Crypto.randomUUID();
    keys.set(key, value);
  }
  return value;
}

function finishIntent(key: string): void {
  keys.delete(key);
}

function decodeBase64(value: string): Uint8Array {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const clean = value.replace(/[^A-Za-z0-9+/]/g, "").replace(/=+$/, "");
  const bytes = new Uint8Array(Math.floor(clean.length * 3 / 4));
  let buffer = 0;
  let bits = 0;
  let offset = 0;
  for (const character of clean) {
    buffer = (buffer << 6) | alphabet.indexOf(character);
    bits += 6;
    if (bits >= 8) {
      bits -= 8;
      bytes[offset++] = (buffer >> bits) & 0xff;
    }
  }
  return bytes.subarray(0, offset);
}

function hexDigest(bytes: ArrayBuffer): string {
  return [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function contributionKinds(value: unknown): ArtifactRevision["contributions"] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((item) => {
    const kind = typeof item === "string" ? item : item && typeof item === "object" ? (item as { kind?: unknown }).kind : null;
    if (typeof kind !== "string") return [];
    return [{
      kind: kind as ContributionKind,
      actorLabel: kind.includes("adult") ? "Grown-up" : kind.includes("ai_") ? "Tutor" : "Me",
    }];
  });
}

function revisionView(revision: RevisionWire): ArtifactRevision {
  const blocks = Array.isArray(revision?.content?.blocks) ? revision.content.blocks : [];
  const first = blocks[0] ?? {};
  const content: ArtifactContent = first.type === "media"
    ? { kind: "photo", mediaId: String(first.mediaId ?? ""), altText: String(first.altText ?? "") }
    : first.type === "drawing"
      ? { kind: "drawing", mediaId: String(first.mediaId ?? "") }
      : { kind: "text", text: blocks.map((block) => String(block.text ?? "")).join("\n") };
  return {
    revisionId: String(revision?.id ?? revision?.revisionId ?? ""),
    parentRevisionId: revision?.baseRevisionId ?? revision?.parentRevisionIds?.[0] ?? null,
    createdAt: String(revision?.createdAt ?? ""),
    content,
    contributions: contributionKinds(revision?.provenance?.contributions ?? revision?.contributions),
  };
}

function projectView(response: ProjectResponse): Project {
  const wire = "project" in response ? response.project : response;
  const artifacts = Array.isArray(response?.artifacts) ? response.artifacts : [];
  const milestones = Array.isArray(response?.milestones) ? response.milestones : [];
  return {
    projectId: String(wire.id ?? wire.projectId ?? ""),
    learnerId: String(wire.learnerId ?? ""),
    version: Number(wire.version ?? 0),
    question: String(wire.drivingQuestion ?? wire.question ?? ""),
    objectives: (wire.objectiveRefs ?? []).map((item) => ({
      objectiveId: String(item.ref ?? item.objectiveId ?? ""),
      label: String(item.label ?? item.ref ?? ""),
      subject: String(item.subjectKey ?? item.subject ?? ""),
    })),
    state: wire.status ?? wire.state,
    milestones: milestones.map((item) => ({
      milestoneId: String(item.id ?? item.milestoneId ?? ""),
      label: String(item.title ?? item.label ?? ""),
      state: item.status ?? item.state ?? "planned",
      version: Number(item.version ?? wire.version ?? 0),
    })),
    artifacts: artifacts.map((item) => {
      const revisions = (Array.isArray(item.revisions) ? item.revisions : [
        ...(Array.isArray(item.conflictedRevisions) ? item.conflictedRevisions : []),
        ...(item.head ? [item.head] : []),
      ]).map(revisionView);
      return {
        artifactId: String(item.id ?? item.artifactId ?? ""),
        title: String(item.title ?? ""),
        currentRevisionId: String(item.headRevisionId ?? item.currentRevisionId ?? ""),
        version: Number(item.version ?? 0),
        revisions,
        conflict: revisions.length > 1 ? {
          theirs: revisions[0].content.kind === "text" ? revisions[0].content.text : "",
          yours: revisions[1].content.kind === "text" ? revisions[1].content.text : "",
        } : null,
      };
    }),
    feedback: artifacts.flatMap((item) => (item.feedback ?? []).map((feedback) => ({
      feedbackId: String(feedback.id ?? ""),
      revisionId: String(feedback.revisionId ?? ""),
      source: feedback.authorKind === "adult" ? "adult" as const : "tutor_ai" as const,
      text: String(feedback.body ?? ""),
      currency: feedback.currency === "stale" ? "stale" as const : "current" as const,
      createdAt: String(feedback.createdAt ?? ""),
    }))),
    suggestions: artifacts.flatMap((item) => (item.openSuggestions ?? []).map((suggestion) => ({
      suggestionId: String(suggestion.id ?? ""),
      revisionId: String(suggestion.baseRevisionId ?? ""),
      source: suggestion.source === "adult" ? "adult" as const : "tutor_ai" as const,
      text: String(suggestion.proposedText ?? ""),
      state: suggestion.status ?? "proposed",
    }))),
  };
}

export async function listProjects(learnerId: string): Promise<LxResult<{ projects: ProjectSummary[] }>> {
  const result = await lxCall<{ projects: ProjectWire[] }>(`${LEARNING}/learners/${encode(learnerId)}/projects`);
  if (!result.ok) return result;
  return { ok: true, data: { projects: result.data.projects.map((project) => ({
    projectId: String(project.id), question: String(project.drivingQuestion), state: project.status, updatedAt: project.updatedAt,
  })) } };
}

export async function listProjectTemplates(_learnerId: string): Promise<LxResult<{ templates: ProjectTemplate[] }>> {
  const result = await lxCall<{ templates: TemplateWire[] }>(`${LEARNING}/projects/capabilities`);
  if (!result.ok) return result;
  const templates = result.data.templates.map((template) => {
    const mapped = {
      templateId: String(template.key),
      key: String(template.key),
      title: String(template.title),
      question: String(template.drivingQuestion),
      reviewStatus: template.reviewStatus,
      subjectKeys: template.subjectKeys ?? [],
      responseMethods: template.responseMethods ?? [],
      milestones: template.milestones ?? [],
      objectiveRefs: template.objectiveRefs ?? [],
      objectiveIds: (template.objectiveRefs ?? []).map((item) => String(item.ref)),
    } as ProjectTemplate;
    templateCache.set(mapped.templateId, mapped);
    return mapped;
  });
  return { ok: true, data: { templates } };
}

export async function createProject(input: { learnerId: string; templateId: string; objectiveIds: string[]; question: string }): Promise<LxResult<Project>> {
  const key = `project:${input.learnerId}:${input.templateId}:${input.question}`;
  const template = templateCache.get(input.templateId);
  const result = await lxCall<{ project: ProjectWire; milestones?: MilestoneWire[] }>(
    `${LEARNING}/learners/${encode(input.learnerId)}/projects`,
    {
      method: "POST",
      idempotencyKey: intentKey(key),
      body: {
        clientRequestId: intentKey(key),
        templateKey: input.templateId,
        title: input.question.slice(0, 120),
        drivingQuestion: input.question,
        objectiveRefs: input.objectiveIds,
        subjectKeys: template?.subjectKeys ?? [],
        responseMethods: template?.responseMethods ?? [],
        milestones: template?.milestones ?? [],
      },
    },
  );
  if (!result.ok) return result;
  finishIntent(key);
  return { ok: true, data: projectView(result.data) };
}

export async function getProject(projectId: string): Promise<LxResult<Project>> {
  const result = await lxCall<ProjectResponse>(`${LEARNING}/projects/${encode(projectId)}`);
  if (!result.ok) return result;
  const project = "project" in result.data ? result.data.project : result.data;
  const artifacts = await Promise.all((result.data.artifacts ?? []).map(async (artifact) => {
    const revisions = await lxCall<{ revisions: RevisionWire[] }>(`${LEARNING}/artifacts/${encode(artifact.id)}/revisions`);
    if (!revisions.ok) return { ...artifact, revisions: [] };
    return { ...artifact, revisions: revisions.data.revisions };
  }));
  const mapped = projectView({ ...result.data, project, artifacts });
  for (const artifact of mapped.artifacts) artifactVersions.set(artifact.artifactId, artifact.version);
  return { ok: true, data: mapped };
}

function wireContent(content: ArtifactContent) {
  if (content.kind === "text") return { blocks: [{ id: "text", type: "text", text: content.text }] };
  if (content.kind === "photo" || content.kind === "audio") return { blocks: [{ id: content.kind, type: "media", mediaId: content.mediaId }] };
  return { blocks: [{ id: "drawing", type: "drawing", mediaId: content.mediaId }] };
}

export async function saveArtifactRevision(
  _projectId: string,
  artifactId: string,
  input: { baseRevisionId: string | null; content: ArtifactContent; clientEditId?: string },
): Promise<LxResult<ArtifactRevision>> {
  const clientRevisionId = input.clientEditId ?? Crypto.randomUUID();
  const result = await lxCall<{ revision: RevisionWire }>(`${LEARNING}/artifacts/${encode(artifactId)}/revisions`, {
    method: "POST",
    idempotencyKey: clientRevisionId,
    body: { baseRevisionId: input.baseRevisionId, clientRevisionId, content: wireContent(input.content) },
  });
  return result.ok ? { ok: true, data: revisionView(result.data.revision) } : result;
}

export function resolveArtifactConflict(
  _projectId: string,
  artifactId: string,
  input: { keepRevisionId: string; discardRevisionId?: string; mergedContent?: ArtifactContent },
): Promise<LxResult<unknown>> {
  const key = `reconcile:${artifactId}:${input.keepRevisionId}:${input.discardRevisionId}:${JSON.stringify(input.mergedContent ?? null)}`;
  return lxCall(`${LEARNING}/artifacts/${encode(artifactId)}/reconcile`, {
    method: "POST",
    idempotencyKey: intentKey(key),
    body: {
      clientRevisionId: intentKey(key),
      keepRevisionIds: [input.keepRevisionId, ...(input.discardRevisionId ? [input.discardRevisionId] : [])],
      expectedVersion: artifactVersions.get(artifactId) ?? 0,
      ...(input.mergedContent ? { content: wireContent(input.mergedContent) } : {}),
    },
  }).then((result) => {
    if (result.ok) finishIntent(key);
    return result;
  });
}

export function requestTutorFeedback(projectId: string, revisionId: string) {
  return getProject(projectId).then((project) => {
    if (!project.ok) return project;
    const artifact = project.data.artifacts.find((item) => item.revisions.some((revision) => revision.revisionId === revisionId));
    if (!artifact) return { ok: false as const, kind: "invalid" as const, status: 400, error: "artifact_required", body: null };
    const key = `feedback:${artifact.artifactId}:${revisionId}`;
    return lxCall(`${LEARNING}/artifacts/${encode(artifact.artifactId)}/feedback`, {
      method: "POST", idempotencyKey: intentKey(key),
      body: { clientRequestId: intentKey(key), revisionId, body: "Please give feedback on this version." },
    }).then((result) => { if (result.ok) finishIntent(key); return result; });
  });
}

export function decideSuggestion(_projectId: string, suggestionId: string, decision: "accept" | "reject") {
  const key = `suggestion:${suggestionId}:${decision}`;
  return lxCall(`${LEARNING}/suggestions/${encode(suggestionId)}/decision`, {
    method: "POST", idempotencyKey: intentKey(key),
    body: { decision, ...(decision === "accept" ? { clientRevisionId: intentKey(key) } : {}) },
  }).then((result) => { if (result.ok) finishIntent(key); return result; });
}

export function completeMilestone(_projectId: string, milestoneId: string, baseVersion: number) {
  return lxCall(`${LEARNING}/milestones/${encode(milestoneId)}`, { method: "PATCH", body: { expectedVersion: baseVersion, status: "done" } });
}

export function completeProject(projectId: string, baseVersion: number): Promise<LxResult<Project>> {
  return lxCall<{ project: ProjectWire }>(`${LEARNING}/projects/${encode(projectId)}`, {
    method: "PATCH", body: { expectedVersion: baseVersion, status: "completed" },
  }).then((result) => result.ok ? getProject(projectId) : result);
}

export async function uploadProjectPhoto(projectId: string, uri: string, altText = "", mime?: string): Promise<LxResult<{ mediaId: string; state: string; reason?: string }>> {
  const description = altText.trim();
  const extension = uri.split("?")[0].split(".").pop()?.toLowerCase();
  const detectedMime = mime ?? (extension === "png" ? "image/png" : extension === "webp" ? "image/webp" : ["jpg", "jpeg"].includes(extension ?? "") ? "image/jpeg" : "");
  if (!description) return { ok: false, kind: "invalid", status: 400, error: "media_alt_text_required", body: null };
  if (!["image/jpeg", "image/png", "image/webp"].includes(detectedMime)) {
    return { ok: false, kind: "invalid", status: 415, error: "media_type_not_allowed", body: null };
  }
  try {
    const info = await FileSystem.getInfoAsync(uri);
    if (!info.exists || !("size" in info) || !info.size || info.size > 8 * 1024 * 1024) {
      return { ok: false, kind: "invalid", status: info.exists ? 413 : 400, error: "invalid_media_size", body: null };
    }
    const base64 = await FileSystem.readAsStringAsync(uri, { encoding: FileSystem.EncodingType.Base64 });
    const bytes = decodeBase64(base64);
    if (bytes.byteLength !== info.size) {
      return { ok: false, kind: "invalid", status: 400, error: "media_size_mismatch", body: null };
    }
    const digestInput = new Uint8Array(new ArrayBuffer(bytes.byteLength));
    digestInput.set(bytes);
    const sha256 = hexDigest(await Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, digestInput.buffer));
    const key = `project-media:${projectId}:${info.size}:${detectedMime}:${description}:${sha256}`;
    const uploadKey = intentKey(key);
    const intent = await lxCall<{ media: { id: string; status: string }; upload: { method: string; path: string } }>(
      `${LEARNING}/projects/${encode(projectId)}/media/intents`,
      {
        method: "POST",
        idempotencyKey: uploadKey,
        body: { uploadKey, kind: "photo", mime: detectedMime, bytes: info.size, sha256, altText: description },
      },
    );
    if (!intent.ok) return intent;
    const uploadPath = intent.data.upload.path.startsWith("/api/learning/")
      ? `/api/bff/learning${intent.data.upload.path}`
      : intent.data.upload.path;
    const uploaded = await lxCall<{ media: { id: string; status: string; rejectionReason?: string | null } }>(uploadPath, {
      method: "PUT",
      idempotencyKey: uploadKey,
      body: bytes,
      rawBody: true,
      contentType: detectedMime,
    });
    if (!uploaded.ok) return uploaded;
    finishIntent(key);
    return {
      ok: true,
      data: {
        mediaId: uploaded.data.media.id,
        state: uploaded.data.media.status,
        reason: uploaded.data.media.rejectionReason ?? undefined,
      },
    };
  } catch {
    return { ok: false, kind: "unavailable", status: null, error: "photo_upload_unavailable", body: null };
  }
}

export function saveReflection(input: {
  learnerId: string; workRef: { kind: string; id: string }; tried?: string; helped?: string;
  nextTry?: string; helpWanted?: string; mode: string; skipped: boolean; assistedBy?: string;
}) {
  const key = `reflection:${input.workRef.kind}:${input.workRef.id}:${input.skipped}:${input.tried ?? ""}`;
  const responses: Record<string, LearnerExpression> = {};
  const mode = input.assistedBy ? "adult_scribed" : "text";
  if (input.tried) responses.tried = { mode, value: input.tried.slice(0, 280), symbolRefs: [] };
  if (input.helped) responses.helped = { mode, value: input.helped.slice(0, 280), symbolRefs: [] };
  if (input.nextTry) responses.try_next = { mode, value: input.nextTry.slice(0, 280), symbolRefs: [] };
  if (input.helpWanted) responses.help_wanted = { mode, value: input.helpWanted.slice(0, 280), symbolRefs: [] };
  return submitLearnerVoiceReflection({
    clientRequestId: intentKey(key),
    ...(input.workRef.kind === "project" ? { projectId: input.workRef.id } : { lessonSessionId: input.workRef.id }),
    responses: input.skipped ? {} : responses as Partial<Record<ReflectionPrompt, LearnerExpression>>,
    skipped: input.skipped,
  }).then((response) => {
    const result = fromVoiceResult(response);
    if (result.ok) finishIntent(key);
    return result;
  });
}

export async function getPortfolio(learnerId: string): Promise<LxResult<{ entries: PortfolioEntry[] }>> {
  const result = await lxCall<{ entries: EntryWire[] }>(`${LEARNING}/learners/${encode(learnerId)}/portfolio/entries`);
  if (!result.ok) return result;
  const entries = result.data.entries.map((item) => {
    const mapped = {
      entryId: String(item.id), projectId: String(item.projectId), artifactId: String(item.artifactId),
      revisionId: String(item.revisionId), title: String(item.title ?? ""),
      visibility: item.status === "shared" ? "shared" as const : "private" as const,
      shares: (item.shares ?? []).map((share) => ({
        shareId: String(share.id), revisionId: String(share.revisionId),
        audience: [{ kind: share.audience as PortfolioShareAudience, label: (share.audienceNames ?? []).join(", ") || share.audience }],
        audienceNames: share.audienceNames ?? [], state: share.status, createdAt: share.createdAt,
        copyNotice: share.copyNotice, downloadedCopies: share.downloadedCopies,
      })),
    } as PortfolioEntry;
    portfolioCache.set(mapped.entryId, mapped);
    return mapped;
  });
  return { ok: true, data: { entries } };
}

export async function getSharedPortfolio(learnerId: string): Promise<LxResult<{ entries: PortfolioEntry[] }>> {
  const result = await lxCall<{ shares: ShareWire[] }>(`${LEARNING}/portfolio/shared-with-me?${q("learnerId", learnerId)}`);
  if (!result.ok) return result;
  const entries = result.data.shares.map((share) => {
    const entry: PortfolioEntry = {
      entryId: String(share.entryId), projectId: String(share.projectId ?? ""), artifactId: String(share.artifactId ?? ""),
      revisionId: String(share.revisionId), title: String(share.title ?? ""), visibility: "shared",
      shares: [{
      shareId: String(share.id ?? share.shareId), revisionId: String(share.revisionId),
        audience: [{ kind: share.audience as PortfolioShareAudience, label: String(share.audience) }],
        audienceNames: [], state: share.status, createdAt: String(share.createdAt ?? ""),
      }],
    };
    portfolioCache.set(entry.entryId, entry);
    return entry;
  });
  return { ok: true, data: { entries } };
}

export async function getPinnedRevision(entryId: string): Promise<LxResult<ArtifactRevision>> {
  const entry = portfolioCache.get(entryId);
  if (!entry) return { ok: false, kind: "invalid", status: 404, error: "portfolio_entry_not_found", body: null };
  const shareId = entry.shares[0]?.shareId;
  if (shareId) {
    const shared = await lxCall<{ revision: RevisionWire }>(`${LEARNING}/portfolio/shares/${encode(shareId)}`);
    return shared.ok ? { ok: true, data: revisionView(shared.data.revision) } : shared;
  }
  const result = await lxCall<{ revisions: RevisionWire[] }>(`${LEARNING}/artifacts/${encode(entry.artifactId)}/revisions`);
  if (!result.ok) return result;
  const revision = result.data.revisions.find((item) => item.id === entry.revisionId);
  return revision ? { ok: true, data: revisionView(revision) } : { ok: false, kind: "invalid", status: 404, error: "revision_not_found", body: null };
}

export function addPortfolioEntry(input: { learnerId: string; projectId: string; artifactId: string; revisionId: string; title: string }) {
  const key = `portfolio-entry:${input.learnerId}:${input.projectId}:${input.revisionId}`;
  return lxCall<{ entry: EntryWire }>(`${LEARNING}/learners/${encode(input.learnerId ?? "active")}/portfolio/entries`, {
    method: "POST", idempotencyKey: intentKey(key),
    body: { clientRequestId: intentKey(key), artifactId: input.artifactId, revisionId: input.revisionId, title: input.title },
  }).then((result) => {
    if (!result.ok) return result;
    finishIntent(key);
    const entry = result.data.entry;
    const mapped: PortfolioEntry = {
      entryId: String(entry.id), projectId: String(entry.projectId ?? input.projectId), artifactId: String(entry.artifactId),
      revisionId: String(entry.revisionId), title: String(entry.title), visibility: "private", shares: [],
    };
    portfolioCache.set(mapped.entryId, mapped);
    return { ok: true as const, data: mapped };
  });
}

function portfolioAudience(kind: string): PortfolioShareAudience | null {
  const audience = kind === "guardian" ? "guardians" : kind === "teacher" ? "teachers" : kind === "care_team" ? "care_team" : null;
  return audience && PORTFOLIO_SHARE_AUDIENCES.includes(audience) ? audience : null;
}

export function previewPortfolioShare(entryId: string, kind: string) {
  const audience = portfolioAudience(kind);
  if (!audience) return Promise.resolve({ ok: false as const, kind: "invalid" as const, status: 400, error: "invalid_audience", body: null });
  return lxCall<SharePreviewWire>(`${LEARNING}/portfolio/entries/${encode(entryId)}/shares/preview`, {
    method: "POST", body: { audience },
  }).then((result) => {
    if (!result.ok) return result;
    if (!result.data.audienceAvailable) {
      return { ok: false as const, kind: "invalid" as const, status: 422, error: "share_audience_unauthorized", body: result.data };
    }
    return { ok: true as const, data: {
      revision: revisionView(result.data.revision),
      copyNotice: String(result.data.copyNotice ?? ""),
      members: result.data.members ?? [],
    } };
  });
}

export function sharePortfolioEntry(entryId: string, input: { audience: Array<{ kind: "guardian" | "teacher" | "care_team"; relationshipId: string }>; revisionId: string }) {
  const entry = portfolioCache.get(entryId);
  if (!entry) return Promise.resolve({ ok: false as const, kind: "invalid" as const, status: 404, error: "portfolio_entry_not_found", body: null });
  const audience = portfolioAudience(input.audience[0]?.kind ?? "");
  if (!audience) return Promise.resolve({ ok: false as const, kind: "invalid" as const, status: 400, error: "invalid_audience", body: null });
  const key = `portfolio-share:${entryId}:${input.revisionId}:${audience}`;
  return previewPortfolioShare(entryId, input.audience[0].kind).then((preview) => {
    if (!preview.ok) return preview;
    const requestId = intentKey(key);
    return lxCall<{ share: ShareWire; members?: Array<{ displayName: string }>; copyNotice?: string }>(`${LEARNING}/portfolio/entries/${encode(entryId)}/shares`, {
      method: "POST", idempotencyKey: requestId,
      body: { clientRequestId: requestId, audience },
    }).then((result) => {
      if (!result.ok) return result;
      finishIntent(key);
      const share = result.data.share;
      const audienceNames = result.data.members?.map((member: { displayName: string }) => member.displayName) ?? preview.data.members.map((member: { displayName: string }) => member.displayName);
      return { ok: true as const, data: {
        shareId: String(share.id), revisionId: String(share.revisionId),
        audience: [{ kind: audience, label: audienceNames.join(", ") || audience }],
        audienceNames,
        state: "active" as const, createdAt: String(share.createdAt ?? ""),
        downloadedCopies: share.downloadedCopies, copyNotice: result.data.copyNotice ?? preview.data.copyNotice,
      } satisfies PortfolioShare };
    });
  });
}

export function revokePortfolioShare(shareId: string) {
  return lxCall(`${LEARNING}/portfolio/shares/${encode(shareId)}/revoke`, { method: "POST" });
}

function textExpression(value: string): LearnerExpression { return { mode: "text", value: value.slice(0, 280), symbolRefs: [] }; }

export async function getLearnerGoals(_learnerId: string): Promise<LxResult<{ goals: LearnerGoal[] }>> {
  const result = fromVoiceResult(await getLearnerVoiceOverview());
  if (!result.ok) return result;
  return { ok: true, data: { goals: result.data.goals.map((goal) => ({
    goalId: goal.id, version: goal.version, text: goal.statement.value ?? "", state: goal.status,
    nextStep: goal.nextStep?.value ?? null,
    workloadFit: goal.workloadFit === "exceeds_capacity" ? "over_budget" : goal.workloadFit,
  })) } };
}

export async function getSupportCard(learnerId: string): Promise<LxResult<SupportCard>> {
  void learnerId;
  const result = fromVoiceResult(await getLearnerSupportCard());
  if (!result.ok) return result;
  const card = result.data.card ?? { revisionId: null, revision: result.data.currentRevision, strengths: [], preferences: [], usefulSupports: [], requests: [] };
  return { ok: true, data: {
    revisionId: card.revisionId,
    version: card.revision,
    strengths: card.strengths.map((item) => item.expression?.value ?? item.key ?? ""),
    preferences: card.preferences.map((item) => item.expression.value ?? ""),
    helpfulSupport: card.usefulSupports.map((item) => item.expression.value ?? ""),
    // Design sweep P3: a keyed request is never flattened into its key.
    requests: card.requests.filter((item) => item.requestKey === "own_words").map((item) => item.expression?.value ?? "").filter(Boolean),
    keyedRequests: card.requests.flatMap((item) => item.requestKey === "own_words" ? [] : [{ requestKey: item.requestKey, expression: item.expression, context: item.context }]),
    shares: (card.shares ?? []).map((share) => ({
      shareId: share.id, cardVersion: card.revision,
      audience: [], state: share.ackStatus === "routed_for_review" ? "routed_for_review" : share.ackStatus === "acknowledged" ? "acknowledged" : "sent",
      acknowledgedAt: share.acknowledgedAt,
    })),
  } };
}

export async function getSupportAudiences(_learnerId: string): Promise<LxResult<{ audiences: SupportAudience[] }>> {
  return { ok: true, data: { audiences: VOICE_SHARE_AUDIENCES.map((kind) => ({
    relationshipId: kind, kind, label: kind, policyRequiredAdult: false,
  })) } };
}

export function createLearnerGoal(input: {
  learnerId: string; text?: string; mode: string; choiceId?: string; objectiveId?: string;
  projectId?: string; minutesPerWeek?: number | null; onWorkloadConflict?: "refuse" | "save_paused_and_ask_adult";
}) {
  const key = `goal:${input.learnerId}:${input.text ?? input.choiceId ?? ""}`;
  const statement: LearnerExpression = input.text ? textExpression(input.text) : { mode: "selection", value: input.choiceId ?? "", symbolRefs: [] };
  return createLearnerVoiceGoal({
    clientRequestId: intentKey(key), statement,
    ...(input.objectiveId ? { objectiveRefs: [input.objectiveId] } : {}),
    ...(input.projectId ? { projectId: input.projectId } : {}),
    ...(input.minutesPerWeek !== undefined ? { minutesPerWeek: input.minutesPerWeek } : {}),
    ...(input.onWorkloadConflict ? { onWorkloadConflict: input.onWorkloadConflict } : {}),
  }).then((response) => {
    const result = fromVoiceResult(response);
    if (!result.ok) return result;
    finishIntent(key);
    const goal = result.data.goal;
    return { ok: true as const, data: {
      goalId: goal.id, version: goal.version, text: goal.statement.value ?? "", state: goal.status,
      nextStep: goal.nextStep?.value ?? null,
      workloadFit: goal.workloadFit === "exceeds_capacity" ? "over_budget" : goal.workloadFit,
    } as LearnerGoal };
  });
}

export function updateLearnerGoal(goalId: string, input: { baseVersion: number; state: "paused" | "active" | "done" }) {
  return updateLearnerVoiceGoal(goalId, { expectedVersion: input.baseVersion, status: input.state }).then((response) => {
    const result = fromVoiceResult(response);
    return result.ok ? { ok: true as const, data: {
      goalId: result.data.goal.id, version: result.data.goal.version, text: result.data.goal.statement.value ?? "",
      state: result.data.goal.status, nextStep: result.data.goal.nextStep?.value ?? null,
      workloadFit: result.data.goal.workloadFit === "exceeds_capacity" ? "over_budget" : result.data.goal.workloadFit,
    } as LearnerGoal } : result;
  });
}

export function saveSupportCard(input: { learnerId: string; baseVersion: number; strengths: string[]; preferences: string[]; helpfulSupport: string[]; requests: string[]; keyedRequests?: KeyedSupportRequest[] }) {
  const keyed = input.keyedRequests ?? [];
  const key = `support-card:${input.learnerId}:${input.baseVersion}:${JSON.stringify([input.strengths, input.preferences, input.helpfulSupport, input.requests, keyed])}`;
  return createSupportCardRevision({
    clientRequestId: intentKey(key), expectedRevision: input.baseVersion,
    strengths: input.strengths.map((value) => ({ key: null, expression: textExpression(value) })),
    preferences: input.preferences.map((value) => ({ context: "general", expression: textExpression(value) })),
    usefulSupports: input.helpfulSupport.map((value) => ({ expression: textExpression(value), example: null })),
    requests: [
      ...keyed.map((item) => ({ requestKey: item.requestKey, expression: item.expression, context: item.context })),
      ...input.requests.map((value) => ({ requestKey: "own_words" as const, expression: textExpression(value), context: null })),
    ],
  }).then((response) => {
    const result = fromVoiceResult(response);
    if (!result.ok) return result;
    finishIntent(key);
    return { ok: true as const, data: result.data };
  });
}

export async function previewSupportCardShare(input: {
  learnerId: string;
  audienceId: string;
  cardVersion: number;
  revisionId?: string;
}): Promise<LxResult<SupportCardSharePreview>> {
  void input.learnerId;
  const audience = input.audienceId as VoiceShareAudience | undefined;
  if (!audience) {
    return { ok: false, kind: "invalid", status: 400, error: "invalid_audience", body: null };
  }
  let subjectId = input.revisionId ?? null;
  if (!subjectId) {
    const cardResult = fromVoiceResult(await getLearnerSupportCard());
    if (!cardResult.ok) return cardResult;
    subjectId = cardResult.data.card?.revisionId ?? null;
  }
  if (!subjectId) {
    return { ok: false, kind: "invalid", status: 404, error: "support_card_not_found", body: null };
  }
  const preview = fromVoiceResult(await previewLearnerVoiceShare({ subjectKind: "support_card", subjectId, audience }));
  if (!preview.ok) return preview;
  if (!preview.data.audienceAvailable) {
    return { ok: false, kind: "invalid", status: 422, error: "audience_unavailable", body: preview.data };
  }
  return {
    ok: true,
    data: {
      audienceId: input.audienceId,
      cardVersion: input.cardVersion,
      subjectId: preview.data.subjectId,
      previewDigest: preview.data.previewDigest,
      recipients: (preview.data.audience ?? []).map((member) => member.displayName).filter(Boolean),
      policyNotice: preview.data.policyNotice?.notice ?? null,
    },
  };
}

export function shareSupportCard(input: {
  learnerId: string; relationshipIds: string[]; cardVersion: number; revisionId?: string; previewDigest?: string;
}): Promise<LxResult<unknown>> {
  const audience = input.relationshipIds[0] as VoiceShareAudience | undefined;
  const key = `support-share:${input.learnerId}:${input.cardVersion}:${audience ?? ""}`;
  if (audience && input.revisionId && input.previewDigest) {
    return createLearnerVoiceShare({
      clientRequestId: intentKey(key),
      subjectKind: "support_card",
      subjectId: input.revisionId,
      audience,
      previewDigest: input.previewDigest,
    }).then((shareResponse) => {
      const result = fromVoiceResult(shareResponse);
      if (result.ok) finishIntent(key);
      return result;
    });
  }
  return getLearnerSupportCard().then((cardResponse) => {
    const cardResult = fromVoiceResult(cardResponse);
    if (!cardResult.ok || !audience || !cardResult.data.card?.revisionId) {
      return cardResult.ok
        ? { ok: false as const, kind: "invalid" as const, status: 404, error: "support_card_not_found", body: null }
        : cardResult;
    }
    const subjectId = input.revisionId ?? cardResult.data.card.revisionId;
    return previewLearnerVoiceShare({ subjectKind: "support_card", subjectId, audience }).then((previewResponse) => {
      const preview = fromVoiceResult(previewResponse);
      if (!preview.ok) return preview;
      return createLearnerVoiceShare({
        clientRequestId: intentKey(key),
        subjectKind: "support_card",
        subjectId: preview.data.subjectId,
        audience,
        previewDigest: preview.data.previewDigest,
      }).then((shareResponse) => {
        const result = fromVoiceResult(shareResponse);
        if (result.ok) finishIntent(key);
        return result;
      });
    });
  });
}

export function revokeSupportShare(shareId: string) {
  return revokeLearnerVoiceShare(shareId).then(fromVoiceResult);
}

export function getAdultSupportRequests(learnerId: string) {
  return listAdultSharedVoice(learnerId).then((response) => {
    const result = fromVoiceResult(response);
    return result.ok ? { ok: true as const, data: { requests: result.data.shares } } : result;
  });
}

export function acknowledgeSupportRequest(learnerId: string, shareId: string, status: "acknowledged" | "routed_for_review" = "acknowledged") {
  return acknowledgeLearnerVoiceShare(learnerId, shareId, status).then(fromVoiceResult);
}

export async function createCoLearningInvitation(lessonSessionId: string): Promise<LxResult<{ invitationId: string; coLearningId: string; sessionId: string; code: string; expiresAt: string; status: string; nextActions: string[] }>> {
  const key = `co-learning:${lessonSessionId}`;
  const result = fromVoiceResult(await createCoLearningInvitationRequest(lessonSessionId, "paired_device", intentKey(key)));
  if (!result.ok) return result;
  finishIntent(key);
  if (!("invite" in result.data)) return { ok: false, kind: "invalid", status: null, error: "learner_invite_unavailable", body: null };
  const invite = result.data.invite;
  return { ok: true, data: {
    invitationId: result.data.sessionId, coLearningId: result.data.sessionId, sessionId: result.data.sessionId,
    code: invite?.code ?? "", expiresAt: invite?.expiresAt ?? "", status: result.data.status, nextActions: result.data.nextActions,
  } };
}

export function getLearnerCoLearningStatus(sessionId: string) {
  return getCoLearningSessionRequest(sessionId).then(fromVoiceResult);
}

export function rotateCoLearningInviteCode(sessionId: string) {
  return rotateCoLearningInviteCodeRequest(sessionId).then(fromVoiceResult);
}

export function acceptCoLearningOffer(sessionId: string) {
  return acceptCoLearningOfferRequest(sessionId).then(fromVoiceResult);
}

export function declineCoLearningOffer(sessionId: string) {
  return declineCoLearningOfferRequest(sessionId).then(fromVoiceResult);
}

export function joinCoLearning(input: { code?: string }) {
  return joinCoLearningRequest(input.code ?? "").then((result) => {
    const mapped = fromVoiceResult(result);
    return mapped.ok ? { ok: true as const, data: { ...mapped.data, coLearningId: mapped.data.sessionId, state: mapped.data.status } } : mapped;
  });
}

export function getCoLearningSession(sessionId: string): Promise<LxResult<CoLearningStatusView>> {
  return getCoLearningSessionRequest(sessionId).then(fromVoiceResult);
}

export function getCoLearningDebrief(sessionId: string): Promise<LxResult<Debrief>> {
  return getCoLearningDebriefRequest(sessionId).then(fromVoiceResult);
}

export function getCoLearningCoach(sessionId: string): Promise<LxResult<CoachView>> {
  return getCoLearningCoachRequest(sessionId).then(fromVoiceResult);
}

export function recordCoLearningObservation(sessionId: string, input: { kind: string; answerExposed: boolean | "unsure"; stepId?: string }) {
  const observations: Record<string, "demonstrated" | "partial" | "not_yet" | "not_observed"> = {
    tried_independently: "demonstrated", needed_prompt: "partial", needed_demo: "partial", did_not_try: "not_yet", other: "not_observed",
  };
  const key = JSON.stringify(["co-learning-observation", sessionId, input.stepId, input.kind, input.answerExposed]);
  return recordCoLearningObservationRequest(sessionId, {
    ...(input.stepId ? { stepId: input.stepId } : {}),
    observation: observations[input.kind] ?? "not_observed",
    helpGiven: [input.answerExposed === true ? "showed_answer" : input.answerExposed === "unsure" ? "not_sure" : "none"],
  }, intentKey(key)).then((response) => {
    const result = fromVoiceResult(response);
    if (result.ok) finishIntent(key);
    return result;
  });
}

export function sendCoLearningAction(sessionId: string, action: Parameters<typeof sendCoLearningActionRequest>[1]["action"], expectedVersion: number, stepId?: string) {
  return sendCoLearningActionRequest(sessionId, { action, expectedVersion, ...(stepId ? { stepId } : {}) }).then(fromVoiceResult);
}

export function heartbeatCoLearning(sessionId: string) {
  return heartbeatCoLearningRequest(sessionId).then(fromVoiceResult);
}

export function endCoLearning(sessionId: string): Promise<LxResult<Debrief>> {
  return endCoLearningRequest(sessionId).then((response) => {
    const result = fromVoiceResult(response);
    if (!result.ok) return result;
    const data = result.data as AdultCoLearningStatus & { debrief?: Debrief | null };
    return data.debrief
      ? { ok: true as const, data: data.debrief }
      : { ok: false as const, kind: "invalid" as const, status: 409, error: "debrief_unavailable", body: null };
  });
}

export function leaveCoLearning(sessionId: string, _reason: string) {
  return leaveCoLearningRequest(sessionId).then(fromVoiceResult);
}

export function requestCoLearningHelp(sessionId: string) {
  return getCoLearningSessionRequest(sessionId).then(fromVoiceResult);
}

export function handBackCoLearning(sessionId: string, expectedVersion: number) {
  return sendCoLearningAction(sessionId, "hand_back", expectedVersion);
}

export async function getTeacherClasses(): Promise<LxResult<{ classes: Array<{ classId: string; name: string; role: "lead" | "co_teacher"; learnerCount: number }> }>> {
  const result = await listTeacherClasses();
  return result.status === "success" && result.data
    ? { ok: true as const, data: { classes: result.data.classes.map((item) => ({
      classId: item.classroomId, name: item.name, role: item.role, learnerCount: item.rosterCount,
    })) } }
    : fromVoiceResult(result) as LxResult<{ classes: Array<{ classId: string; name: string; role: "lead" | "co_teacher"; learnerCount: number }> }>;
}

export async function getClassObjectives(_classroomId: string): Promise<LxResult<{ objectives: Array<{ objectiveId: string; label: string; subject: string }> }>> {
  const result = await listTeacherAssignments();
  return result.status === "success" && result.data
    ? { ok: true as const, data: { objectives: result.data.map((item) => ({
      objectiveId: item.id, label: item.title, subject: item.subject, objectiveRef: item.objectiveSnapshot,
    })) } }
    : fromVoiceResult(result) as LxResult<{ objectives: Array<{ objectiveId: string; label: string; subject: string }> }>;
}

export function getClassPrepare(classroomId: string, assignmentId: string): Promise<LxResult<ClassroomPrepare>> {
  return getClassroomPrepare(classroomId, assignmentId).then(fromVoiceResult);
}

export function createClassGroup(classroomId: string, input: { objectiveId: string; name: string; learnerIds: string[] }) {
  return createClassroomGroupRequest(classroomId, { objectiveRef: input.objectiveId, displayName: input.name, learnerIds: input.learnerIds })
    .then((result) => {
      const mapped = fromVoiceResult(result);
      return mapped.ok ? { ok: true as const, data: { groupId: mapped.data.groupId, version: mapped.data.version } } : mapped;
    });
}

export function updateClassGroup(_classroomId: string, groupId: string, input: { name: string; learnerIds: string[]; baseVersion: number }) {
  return updateClassroomGroupRequest(groupId, { expectedVersion: input.baseVersion, displayName: input.name }).then(fromVoiceResult);
}

export function deleteClassGroup(_classroomId: string, groupId: string) {
  return dissolveClassroomGroup(groupId).then(fromVoiceResult);
}

export function getClassroomGroupsForClass(classroomId: string) {
  return getClassroomGroups(classroomId).then(fromVoiceResult);
}

export function createClassSession(input: { classId: string; objectiveId: string; assignmentIds: string[] }) {
  const key = `classroom-session:${input.classId}:${input.objectiveId}`;
  return createClassroomSessionRequest({ classroomId: input.classId, assignmentId: input.objectiveId, clientRequestId: intentKey(key) })
    .then((result) => { if (result.status === "success") finishIntent(key); return fromVoiceResult(result); });
}

export async function getClassroomLive(sessionId: string): Promise<LxResult<ClassroomLive>> {
  const [session, signals] = await Promise.all([getClassroomSession(sessionId), getClassroomSignals(sessionId)]);
  if (session.status !== "success" || !session.data) return fromVoiceResult(session) as LxResult<ClassroomLive>;
  if (signals.status !== "success" || !signals.data) return fromVoiceResult(signals) as LxResult<ClassroomLive>;
  if (session.data.sessionId !== sessionId || signals.data.sessionId !== sessionId) {
    return { ok: false, kind: "conflict", status: 409, error: "stale_session", body: null };
  }
  return { ok: true, data: { ...session.data, ...signals.data, seq: session.data.latestSeq } as ClassroomLive };
}

const classroomCommandKinds: Record<string, ClassroomCommandKind> = {
  pause_all: "pause_class",
  resume_all: "resume_class",
  start_group: "start_group_instruction",
  end_group: "end_group_instruction",
  pause_learner: "stop_learner",
  resume_learner: "resume_learner",
  end_session: "end_session",
};

export function sendClassroomCommand(sessionId: string, input: { type: string; targets?: { learnerIds?: string[]; groupId?: string }; expectedSeq: number }) {
  void input.expectedSeq;
  const key = `classroom-command:${sessionId}:${input.type}:${Crypto.randomUUID()}`;
  return sendClassroomCommandRequest(sessionId, {
    kind: classroomCommandKinds[input.type] ?? input.type as ClassroomCommandKind,
    targetKind: input.targets?.groupId ? "group" : input.targets?.learnerIds?.length ? "learner" : "all",
    ...(input.targets?.groupId ? { groupId: input.targets.groupId } : {}),
    ...(input.targets?.learnerIds?.[0] ? { learnerId: input.targets.learnerIds[0] } : {}),
    clientCommandId: intentKey(key),
  }).then((result) => { if (result.status === "success") finishIntent(key); return fromVoiceResult(result); });
}

export function getClassroomReview(sessionId: string): Promise<LxResult<ApiClassroomReview>> {
  return getClassroomReviewRequest(sessionId).then(fromVoiceResult);
}

export async function getLearnerClassroomSession(): Promise<LxResult<{
  active: boolean;
  state: EffectiveClassroomState;
  sessions?: LearnerClassroomSession[];
  session?: {
    sessionId: string;
    effectiveState: EffectiveClassroomState;
    classroomName?: string;
    lessonEntry?: LearnerClassroomSession["lessonEntry"];
  };
}>> {
  const result = await getLearnerClassroomSessions();
  if (result.status !== "success" || !result.data) {
    return fromVoiceResult(result) as LxResult<{
      active: boolean;
      state: EffectiveClassroomState;
      sessions?: LearnerClassroomSession[];
      session?: {
        sessionId: string;
        effectiveState: EffectiveClassroomState;
        classroomName?: string;
        lessonEntry?: LearnerClassroomSession["lessonEntry"];
      };
    }>;
  }
  const session = result.data.sessions[0];
  return {
    ok: true as const,
    data: {
      active: Boolean(session),
      state: session?.effectiveState ?? "working",
      sessions: result.data.sessions,
      ...(session
        ? {
            session: {
              sessionId: session.sessionId,
              effectiveState: session.effectiveState,
              classroomName: session.classroomName,
              lessonEntry: session.lessonEntry,
            },
          }
        : {}),
    },
  };
}

export function joinLearnerClassroom(sessionId: string): Promise<LxResult<{
  sessionId: string;
  effectiveState: EffectiveClassroomState;
  lessonEntry: LearnerClassroomSession["lessonEntry"];
}>> {
  return joinLearnerClassroomSessionRequest(sessionId).then(fromVoiceResult);
}

export function approveClassroomNextTeaching(approveVia: ApiClassroomReview["nextTeaching"][number]["approveVia"]) {
  return approveVia ? approveClassroomRecommendation(approveVia).then(fromVoiceResult)
    : Promise.resolve({ ok: false as const, kind: "invalid" as const, status: 400, error: "approval_unavailable", body: null });
}

export function getOfflineCatalog(learnerId: string): Promise<LxResult<{ packages: OfflineCatalogPackage[] }>> {
  return lxCall(`${LEARNING}/offline/catalog?${q("learnerId", learnerId)}`);
}

export function createOfflineGrant(input: {
  accountId: string; learnerId: string; packageId: string; deviceId: string; platform: "ios" | "android" | "web"; freeBytes: number;
}) {
  const key = `offline-grant:${input.accountId}:${input.learnerId}:${input.packageId}:${input.deviceId}:${input.platform}:${input.freeBytes}`;
  return lxCall<OfflineGrantResponse>(
    `${LEARNING}/offline/grants`,
    {
      method: "POST", idempotencyKey: intentKey(key),
      body: {
        clientRequestId: intentKey(key),
        learnerId: input.learnerId,
        packageId: input.packageId,
        deviceId: input.deviceId,
        platform: input.platform,
        freeBytes: input.freeBytes,
      },
    },
  ).then((result) => { if (result.ok) finishIntent(key); return result; });
}

export function getOfflineManifestKeys() {
  return lxCall<OfflineManifestKeySet>(`${LEARNING}/offline/manifest-keys`);
}

export function markOfflineGrantReady(grantId: string, deviceId: string, verified: Array<{ assetId: string; sha256: string; bytes: number }>, freeBytes: number) {
  return lxCall<OfflineReadyResponse>(`${LEARNING}/offline/grants/${encode(grantId)}/ready`, { method: "POST", body: { deviceId, verified, freeBytes } });
}

export function contactOfflineGrant(grantId: string, input: { deviceId: string; deviceNow: string; lastServerTime: string; monotonicElapsedSinceContactMs: number }) {
  return lxCall<OfflineContactResponse>(`${LEARNING}/offline/grants/${encode(grantId)}/contact`, { method: "POST", body: input });
}

export function reconcileOfflineGrant(grantId: string, input: { deviceId: string; ops: Array<{ opId: string; kind: OfflineOp["kind"]; payload: unknown }> }) {
  return lxCall<OfflineReconcileResponse>(`${LEARNING}/offline/grants/${encode(grantId)}/reconcile`, { method: "POST", body: input });
}

export function removeOfflineGrant(grantId: string, deviceId: string) {
  return lxCall(`${LEARNING}/offline/grants/${encode(grantId)}/remove`, { method: "POST", body: { deviceId } });
}

export function completeOfflineSession(sessionId: string, observation: unknown, opId: string) {
  return lxCall(`${LEARNING}/sessions/${encode(sessionId)}/complete`, {
    method: "POST",
    idempotencyKey: opId,
    body: observation,
  });
}

export type AnyLxResult = LxResult<unknown>;
