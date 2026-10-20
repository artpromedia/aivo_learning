import type {
  ArtifactRevision, ClassroomLive, CoachView, CoLearningSession, Debrief, LearnerGoal, LxCapabilities,
  OfflineManifest, OfflineOp, OfflineOpResult, PortfolioEntry, PortfolioShare, Project, ProjectSummary,
  ProjectTemplate, SupportAudience, SupportCard,
} from "./types";
import { lxCall, type LxResult } from "./transport";

const LEARNING = "/api/bff/learning/api/learning";
const FAMILY = "/api/bff/family/api/family";
const TUTOR = "/api/bff/tutor/api/tutor";
const CONTENT = "/api/bff/content/api/content";
const q = (key: string, value: string) => `${key}=${encodeURIComponent(value)}`;

export const getLxCapabilities = (learnerId?: string) =>
  lxCall<LxCapabilities>(`/api/bff/learning/api/learning/experience-capabilities${learnerId ? `?${q("learnerId", learnerId)}` : ""}`);

export const listProjects = (learnerId: string) =>
  lxCall<{ projects: ProjectSummary[] }>(`${LEARNING}/projects?${q("learnerId", learnerId)}`);
export const listProjectTemplates = (learnerId: string) =>
  lxCall<{ templates: ProjectTemplate[] }>(`${LEARNING}/projects/templates?${q("learnerId", learnerId)}`);
export const createProject = (body: { learnerId: string; templateId: string; objectiveIds: string[]; question: string }) =>
  lxCall<Project>(`${LEARNING}/projects`, { method: "POST", body });
export const getProject = (projectId: string) =>
  lxCall<Project>(`${LEARNING}/projects/${encodeURIComponent(projectId)}`);
export const completeMilestone = (projectId: string, milestoneId: string, baseVersion: number) =>
  lxCall(`${LEARNING}/projects/${encodeURIComponent(projectId)}/milestones/${encodeURIComponent(milestoneId)}/complete`, { method: "POST", body: { baseVersion } });
export const completeProject = (projectId: string, baseVersion: number) =>
  lxCall<Project>(`${LEARNING}/projects/${encodeURIComponent(projectId)}/complete`, { method: "POST", body: { baseVersion } });
export const saveArtifactRevision = (projectId: string, artifactId: string, body: { baseRevisionId: string; content: ArtifactRevision["content"]; clientEditId: string }) =>
  lxCall<ArtifactRevision>(`${LEARNING}/projects/${encodeURIComponent(projectId)}/artifacts/${encodeURIComponent(artifactId)}/revisions`, {
    method: "POST",
    body,
    idempotencyKey: body.clientEditId,
  });
export const resolveArtifactConflict = (projectId: string, artifactId: string, body: { keepRevisionId: string; discardRevisionId?: string; mergedContent?: ArtifactRevision["content"] }) =>
  lxCall(`${LEARNING}/projects/${encodeURIComponent(projectId)}/artifacts/${encodeURIComponent(artifactId)}/resolve`, { method: "POST", body });
export const requestTutorFeedback = (projectId: string, revisionId: string, tutorId?: string) =>
  lxCall(`${LEARNING}/projects/${encodeURIComponent(projectId)}/feedback-requests`, { method: "POST", body: { revisionId, ...(tutorId ? { tutorId } : {}) } });
export const decideSuggestion = (projectId: string, suggestionId: string, decision: "accept" | "reject") =>
  lxCall(`${LEARNING}/projects/${encodeURIComponent(projectId)}/suggestions/${encodeURIComponent(suggestionId)}/decision`, { method: "POST", body: { decision } });
export const uploadProjectPhoto = (projectId: string, uri: string, altText: string) => {
  const form = new FormData();
  form.append("altText", altText);
  form.append("file", { uri, name: "project-photo.jpg", type: "image/jpeg" } as unknown as Blob);
  return lxCall<{ uploadId: string; state: "pending_upload" | "processing" | "ready" | "rejected"; reason?: string }>(
    `${LEARNING}/projects/${encodeURIComponent(projectId)}/uploads`, { method: "POST", body: form },
  );
};
export const saveProjectReflection = (projectId: string, body: { text?: string; mode: string; skipped: boolean }) =>
  lxCall(`${LEARNING}/projects/${encodeURIComponent(projectId)}/reflection`, { method: "POST", body });

export const getPortfolio = (learnerId: string) =>
  lxCall<{ entries: PortfolioEntry[] }>(`${LEARNING}/portfolio?${q("learnerId", learnerId)}`);
export const getSharedPortfolio = () =>
  lxCall<{ entries: PortfolioEntry[] }>(`${LEARNING}/portfolio/shared-with-me`);
export const getPinnedRevision = (entryId: string) =>
  lxCall<ArtifactRevision>(`${LEARNING}/portfolio/entries/${encodeURIComponent(entryId)}/revision`);
export const addPortfolioEntry = (body: { projectId: string; revisionId: string; reflection?: string }) =>
  lxCall<PortfolioEntry>(`${LEARNING}/portfolio/entries`, { method: "POST", body });
export const sharePortfolioEntry = (entryId: string, body: { audience: Array<{ kind: "guardian" | "teacher" | "care_team"; relationshipId: string }>; revisionId: string }) =>
  lxCall<PortfolioShare>(`${LEARNING}/portfolio/entries/${encodeURIComponent(entryId)}/shares`, { method: "POST", body });
export const revokePortfolioShare = (shareId: string) =>
  lxCall(`${LEARNING}/portfolio/shares/${encodeURIComponent(shareId)}`, { method: "DELETE" });

export const getLearnerGoals = (learnerId: string) =>
  lxCall<{ goals: LearnerGoal[] }>(`${FAMILY}/learner/goals?${q("learnerId", learnerId)}`);
export const createLearnerGoal = (body: { learnerId: string; text?: string; mode: "text" | "speech" | "picture" | "choice" | "aac"; choiceId?: string; objectiveId?: string; projectId?: string }) =>
  lxCall<LearnerGoal>(`${FAMILY}/learner/goals`, { method: "POST", body });
export const updateLearnerGoal = (goalId: string, body: { baseVersion: number; text?: string; state?: "active" | "paused" | "done" }) =>
  lxCall<LearnerGoal>(`${FAMILY}/learner/goals/${encodeURIComponent(goalId)}`, { method: "PATCH", body });
export const saveReflection = (body: { learnerId: string; workRef: { kind: string; id: string }; tried?: string; helped?: string; nextTry?: string; helpWanted?: string; mode: string; skipped: boolean; assistedBy?: "adult" }) =>
  lxCall(`${FAMILY}/learner/reflections`, { method: "POST", body });
export const getSupportCard = (learnerId: string) =>
  lxCall<SupportCard>(`${FAMILY}/learner/support-card?${q("learnerId", learnerId)}`);
export const saveSupportCard = (body: { learnerId: string; baseVersion: number; strengths: string[]; preferences: string[]; helpfulSupport: string[]; requests: string[] }) =>
  lxCall<SupportCard>(`${FAMILY}/learner/support-card`, { method: "PUT", body });
export const getSupportAudiences = (learnerId: string) =>
  lxCall<{ audiences: SupportAudience[] }>(`${FAMILY}/learner/support-card/audiences?${q("learnerId", learnerId)}`);
export const shareSupportCard = (body: { learnerId: string; relationshipIds: string[]; cardVersion: number }) =>
  lxCall(`${FAMILY}/learner/support-card/shares`, { method: "POST", body });
export const revokeSupportShare = (shareId: string) =>
  lxCall(`${FAMILY}/learner/support-card/shares/${encodeURIComponent(shareId)}`, { method: "DELETE" });
export const getAdultSupportRequests = () =>
  lxCall<{ requests: Array<{ shareId: string; learnerName: string; sharedBy: string; state: string; card: SupportCard }> }>(`${FAMILY}/adult/support-requests`);
export const acknowledgeSupportRequest = (shareId: string, note?: string) =>
  lxCall(`${FAMILY}/adult/support-requests/${encodeURIComponent(shareId)}/acknowledge`, { method: "POST", body: { ...(note ? { note } : {}) } });

export const createCoLearningInvitation = (sessionId: string) =>
  lxCall<{ invitationId: string; code: string; expiresAt: string; sessionId: string }>(`${TUTOR}/co-learning/invitations`, { method: "POST", body: { sessionId } });
export const joinCoLearning = (body: { code?: string; invitationId?: string }) =>
  lxCall<CoLearningSession>(`${TUTOR}/co-learning/join`, { method: "POST", body });
export const getCoLearningSession = (coLearningId: string) =>
  lxCall<CoLearningSession>(`${TUTOR}/co-learning/${encodeURIComponent(coLearningId)}`);
export const getCoLearningCoach = (coLearningId: string) =>
  lxCall<CoachView>(`${TUTOR}/co-learning/${encodeURIComponent(coLearningId)}/coach`);
export const recordCoLearningObservation = (coLearningId: string, body: { kind: string; helpGiven: string[]; note?: string; answerExposed: boolean | "unsure" }) =>
  lxCall(`${TUTOR}/co-learning/${encodeURIComponent(coLearningId)}/observations`, { method: "POST", body });
export const handBackCoLearning = (coLearningId: string, baseVersion: number) =>
  lxCall<CoLearningSession>(`${TUTOR}/co-learning/${encodeURIComponent(coLearningId)}/handback`, { method: "POST", body: { baseVersion } });
export const leaveCoLearning = (coLearningId: string, reason: "wrong_learner" | "done") =>
  lxCall<null>(`${TUTOR}/co-learning/${encodeURIComponent(coLearningId)}/leave`, { method: "POST", body: { reason } });
export const endCoLearning = (coLearningId: string, baseVersion: number) =>
  lxCall<Debrief>(`${TUTOR}/co-learning/${encodeURIComponent(coLearningId)}/end`, { method: "POST", body: { baseVersion } });
export const getCoLearningDebrief = (coLearningId: string) =>
  lxCall<Debrief>(`${TUTOR}/co-learning/${encodeURIComponent(coLearningId)}/debrief`);
export const getLearnerCoLearningStatus = (sessionId: string) =>
  lxCall<{ active: boolean; adultRole?: CoLearningSession["adultRole"]; state?: CoLearningSession["state"] }>(`${TUTOR}/session/${encodeURIComponent(sessionId)}/co-learning`);
export const requestCoLearningHelp = (sessionId: string) =>
  lxCall(`${TUTOR}/co-learning/help-requests`, { method: "POST", body: { sessionId } });

export const getTeacherClasses = () =>
  lxCall<{ classes: Array<{ classId: string; name: string; role: "lead" | "co_teacher"; learnerCount: number }> }>(`${FAMILY}/teacher/classes`);
export const getClassObjectives = (classId: string) =>
  lxCall<{ objectives: Array<{ objectiveId: string; label: string; subject: string }> }>(`${LEARNING}/classes/${encodeURIComponent(classId)}/objectives`);
export const getClassPrepare = (classId: string, objectiveId: string) =>
  lxCall<{ objective: { objectiveId: string; label: string; subject: string }; learners: Array<{ learnerId: string; displayName: string; accessNeeds: string[]; evidence: string; prerequisiteGap: boolean }>; previews: Array<{ experienceId: string; label: string }>; assignments: Array<{ assignmentId: string; version: number; state: string }> }>(`${LEARNING}/classes/${encodeURIComponent(classId)}/prepare?${q("objectiveId", objectiveId)}`);
export const createClassGroup = (classId: string, body: { objectiveId: string; name: string; learnerIds: string[] }) =>
  lxCall<{ groupId: string; version: number }>(`${LEARNING}/classes/${encodeURIComponent(classId)}/groups`, { method: "POST", body });
export const updateClassGroup = (classId: string, groupId: string, body: { name?: string; learnerIds?: string[]; baseVersion: number }) =>
  lxCall(`${LEARNING}/classes/${encodeURIComponent(classId)}/groups/${encodeURIComponent(groupId)}`, { method: "PATCH", body });
export const deleteClassGroup = (classId: string, groupId: string) =>
  lxCall(`${LEARNING}/classes/${encodeURIComponent(classId)}/groups/${encodeURIComponent(groupId)}`, { method: "DELETE" });
export const createClassSession = (body: { classId: string; objectiveId: string; assignmentIds: string[] }) =>
  lxCall<{ sessionId: string; classId: string; objectiveId: string; state: string; seq: number }>(`${LEARNING}/classroom/sessions`, { method: "POST", body });
export const getClassroomLive = (sessionId: string) =>
  lxCall<ClassroomLive>(`${LEARNING}/classroom/sessions/${encodeURIComponent(sessionId)}/live`);
export const sendClassroomCommand = (sessionId: string, body: { type: "pause_all" | "resume_all" | "start_group" | "end_group" | "pause_learner" | "resume_learner" | "end_session"; targets?: { groupId?: string; learnerIds?: string[] }; expectedSeq: number }) =>
  lxCall<{ commandId: string; seq: number; expiresAt: string; applied: string[]; skipped: Array<{ learnerId: string; reason: string }> }>(`${LEARNING}/classroom/sessions/${encodeURIComponent(sessionId)}/commands`, { method: "POST", body });
export const getClassroomReview = (sessionId: string) =>
  lxCall<{ nextTeaching: Array<{ text: string; evidenceRefs: string[] }>; misconceptions: Array<{ label: string; learnerCount: number; evidenceRefs: string[] }>; checkIns: Array<{ learnerId: string; displayName: string; reason: string }>; workToReview: Array<{ learnerId: string; projectId?: string; revisionId?: string; assignmentId?: string }> }>(`${LEARNING}/classroom/sessions/${encodeURIComponent(sessionId)}/review`);
export const getLearnerClassroomSession = () =>
  lxCall<{ active: boolean; sessionId?: string; state?: "joined" | "paused_by_teacher" | "group" | "ended"; assignmentId?: string }>(`${LEARNING}/classroom/my-session`);

export const getOfflineCatalog = (learnerId: string) =>
  lxCall<{ packages: Array<{ packageId: string; version: string; title: string; objectives: string[]; sizeBytes: number; accessModes: string[]; languages: string[]; supports: OfflineManifest["supports"] }> }>(`${CONTENT}/offline/catalog?${q("learnerId", learnerId)}`);
export const authorizeOfflinePackage = (packageId: string, body: { learnerId: string; version: string; platform: "ios" | "android" }) =>
  lxCall<OfflineManifest>(`${CONTENT}/offline/packages/${encodeURIComponent(packageId)}/authorize`, { method: "POST", body });
export const reconcileOfflineOperations = (
  body: { learnerId: string; packageId: string; packageVersion: string; deviceId: string; ops: OfflineOp[] },
  options?: { idempotencyKey?: string },
) => lxCall<{ results: OfflineOpResult[] }>(`${LEARNING}/offline/reconcile`, { method: "POST", body, ...options });

export type AnyLxResult = LxResult<unknown>;
