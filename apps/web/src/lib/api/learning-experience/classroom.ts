import type {
  ClassroomCommandKind,
  ClassroomLearnerSignal,
  ClassroomSessionStatus,
  EffectiveClassroomState,
} from "@aivo/aivo-intelligence-contracts";
import type { Result } from "@/lib/contracts/types";
import { learningRead, learningWrite, newIdempotencyKey } from "./transport";

export interface TeacherClass {
  classroomId: string;
  name: string;
  subject: string | null;
  gradeLevel: string | null;
  role: "lead" | "co_teacher";
  rosterCount: number;
  liveSessionId: string | null;
}

export interface TeacherAssignment {
  id: string;
  title: string;
  subject: string;
  status: string;
  version: number;
  objectiveSnapshot: Record<string, unknown> | null;
  learnerIds: string[];
}

export interface ClassroomPrepare {
  contract: string;
  audience: "teacher_only";
  classroom: { classroomId: string; name: string; role: "lead" | "co_teacher" };
  assignment: {
    assignmentId: string;
    version: number;
    status: string;
    title: string;
    subject: string;
    objectiveSnapshot: unknown;
    objectiveRef: string | null;
  };
  learners: Array<{
    learnerId: string;
    displayName: string;
    inAssignment: boolean;
    evidence: unknown;
    accessNeeds: string[];
    preview: { method: "GET"; path: string };
    supportCard: { service: "family-svc"; path: string };
  }>;
  representativePreview: { method: "GET"; path: string } | null;
  evidenceNote: string;
}

export interface ClassroomGroup {
  groupId: string;
  classroomId: string;
  objectiveRef: string;
  displayName: string;
  status: "active" | "dissolved";
  version: number;
  learnerIds: string[];
  createdAt: string;
  dissolvedAt: string | null;
}

export interface ClassroomRoster {
  contract: string;
  classroomId: string;
  role: "lead" | "co_teacher";
  learners: Array<{ learnerId: string; displayName: string; enrolledAt: string }>;
}

export interface ClassroomSession {
  sessionId: string;
  classroomId: string;
  assignmentId: string;
  assignmentVersion: number;
  objectiveRef: string | null;
  status: ClassroomSessionStatus;
  classMode: "individual" | "class_paused" | "group_instruction";
  groupInstructionGroupId: string | null;
  latestSeq: number;
  version: number;
  startedAt: string;
  endsBy: string;
  endedAt: string | null;
  endReason: string | null;
  role?: "lead" | "co_teacher";
}

export interface ClassroomLiveSignals {
  contract: string;
  sessionId: string;
  status: ClassroomSessionStatus;
  classMode: ClassroomSession["classMode"];
  asOf: string;
  learners: ClassroomLearnerSignal[];
  note: string;
}

export interface ClassroomCommandResponse {
  command: {
    commandId: string;
    sessionId: string;
    seq: number;
    kind: ClassroomCommandKind;
    targetKind: "all" | "group" | "learner";
    groupId: string | null;
    learnerId: string | null;
    issuedAt: string;
    expiresAt: string;
    disposition: "applied" | "refused";
    refusalReason: string | null;
  };
  session: ClassroomSession;
  replayed: boolean;
}

export interface ClassroomReview {
  contract: "classroom-review/v1";
  sessionId: string;
  status: ClassroomSessionStatus;
  asOf: string;
  assignment: { id: string; version: number; title: string; objectiveRef: string | null };
  attendance: Record<string, number>;
  understanding: Array<{
    learnerId: string;
    displayName: string;
    joinStatus: string;
    evidence: { attempted: number; correct: number; supported: number; lastEvidenceAt: string | null; status: string };
  }>;
  misconceptions: Array<{ misconceptionId: string; label: string; learnerIds: string[]; evidenceCount: number; lastObservedAt: string }>;
  misconceptionsReason: string | null;
  needsCheckIn: Array<{ learnerId: string; displayName: string; reasons: string[] }>;
  workToReview: Array<{ helpRequestId: string; learnerId: string; kind: string; status: string; createdAt: string }>;
  nextTeaching: Array<{
    kind: string;
    title: string;
    reason: string;
    learnerIds: string[];
    approveVia: { method: "POST"; path: string; body: Record<string, unknown> } | null;
    misconceptionId?: string;
  }>;
}

export interface LearnerClassroomSession {
  sessionId: string;
  classroomName: string;
  assignmentId: string;
  assignmentVersion: number;
  joinStatus: string;
  effectiveState: EffectiveClassroomState;
  join: { method: "POST"; path: string };
  lessonEntry: {
    action: "prepare_lesson";
    path: string;
    body: { assignmentId: string; assignmentVersion: number; tutorSlug?: string };
  } | null;
}

export interface LearnerClassroomState {
  sessionId: string;
  status: ClassroomSessionStatus;
  classMode: ClassroomSession["classMode"];
  effectiveState: EffectiveClassroomState;
  personalState: string;
  joinStatus: string;
  commandsSince: Array<{ seq: number; kind: ClassroomCommandKind }>;
  lastAckedSeq: number;
  latestSeq: number;
  serverTime: string;
  accessControlsAvailable: boolean;
}

export function listTeacherClasses(): Promise<Result<{ contract: string; classes: TeacherClass[] }>> {
  return learningRead("/api/learning/teacher/classes");
}

export function listTeacherAssignments(): Promise<Result<TeacherAssignment[]>> {
  return learningRead("/api/learning/assignments");
}

export function getClassroomRoster(classroomId: string): Promise<Result<ClassroomRoster>> {
  return learningRead(`/api/learning/classes/${encodeURIComponent(classroomId)}/roster`);
}

export function getClassroomPrepare(classroomId: string, assignmentId: string): Promise<Result<ClassroomPrepare>> {
  return learningRead(
    `/api/learning/classes/${encodeURIComponent(classroomId)}/prepare?assignmentId=${encodeURIComponent(assignmentId)}`,
  );
}

export function getClassroomGroups(classroomId: string): Promise<Result<{ contract: string; groups: ClassroomGroup[] }>> {
  return learningRead(`/api/learning/classes/${encodeURIComponent(classroomId)}/groups`);
}

export function createClassroomGroup(
  classroomId: string,
  input: { objectiveRef: string; displayName: string; learnerIds: string[]; clientRequestId?: string },
): Promise<Result<ClassroomGroup>> {
  return learningWrite(`/api/learning/classes/${encodeURIComponent(classroomId)}/groups`, "POST", {
    ...input,
    clientRequestId: input.clientRequestId ?? newIdempotencyKey(),
  });
}

export function updateClassroomGroup(
  groupId: string,
  input: { expectedVersion: number; displayName?: string; addLearnerIds?: string[]; removeLearnerIds?: string[] },
): Promise<Result<ClassroomGroup>> {
  return learningWrite(`/api/learning/groups/${encodeURIComponent(groupId)}`, "PATCH", input);
}

export function dissolveClassroomGroup(groupId: string): Promise<Result<ClassroomGroup>> {
  return learningWrite(`/api/learning/groups/${encodeURIComponent(groupId)}/dissolve`, "POST");
}

export function createClassroomSession(input: {
  classroomId: string;
  assignmentId: string;
  clientRequestId?: string;
}): Promise<Result<ClassroomSession>> {
  return learningWrite(`/api/learning/classes/${encodeURIComponent(input.classroomId)}/live-sessions`, "POST", {
    clientRequestId: input.clientRequestId ?? newIdempotencyKey(),
    assignmentId: input.assignmentId,
  });
}

export function getClassroomSession(sessionId: string): Promise<Result<ClassroomSession>> {
  return learningRead(`/api/learning/classroom-sessions/${encodeURIComponent(sessionId)}`);
}

export function getClassroomSignals(sessionId: string): Promise<Result<ClassroomLiveSignals>> {
  return learningRead(`/api/learning/classroom-sessions/${encodeURIComponent(sessionId)}/signals`);
}

export function sendClassroomCommand(
  sessionId: string,
  input: {
    kind: ClassroomCommandKind;
    targetKind?: "all" | "group" | "learner";
    groupId?: string;
    learnerId?: string;
    clientCommandId?: string;
  },
): Promise<Result<ClassroomCommandResponse>> {
  const { clientCommandId = newIdempotencyKey(), ...command } = input;
  return learningWrite(`/api/learning/classroom-sessions/${encodeURIComponent(sessionId)}/commands`, "POST", {
    ...command,
    clientCommandId,
  });
}

export function getClassroomReview(sessionId: string): Promise<Result<ClassroomReview>> {
  return learningRead(`/api/learning/classroom-sessions/${encodeURIComponent(sessionId)}/review`);
}

export function getLearnerClassroomSessions(): Promise<Result<{ contract: string; sessions: LearnerClassroomSession[] }>> {
  return learningRead("/api/learning/learner/classroom-sessions");
}

export function getLearnerClassroomState(sessionId: string): Promise<Result<LearnerClassroomState>> {
  return learningRead(`/api/learning/classroom-sessions/${encodeURIComponent(sessionId)}/me`);
}

export function acknowledgeClassroomSequence(sessionId: string, seq: number): Promise<Result<{ sessionId: string; seq: number; applied: boolean }>> {
  return learningWrite(`/api/learning/classroom-sessions/${encodeURIComponent(sessionId)}/me/ack`, "POST", { seq });
}

export function joinLearnerClassroomSession(sessionId: string): Promise<Result<{
  sessionId: string;
  effectiveState: EffectiveClassroomState;
  lessonEntry: LearnerClassroomSession["lessonEntry"];
}>> {
  return learningWrite(`/api/learning/classroom-sessions/${encodeURIComponent(sessionId)}/join`, "POST");
}

export function approveClassroomRecommendation(
  approveVia: { method: "POST"; path: string; body: Record<string, unknown> },
): Promise<Result<unknown>> {
  if (approveVia.method !== "POST" || approveVia.path !== "/api/learning/assignments") {
    return Promise.resolve({
      status: "error",
      error: { code: "UNSUPPORTED_APPROVAL_ROUTE", message: "The recommendation cannot be approved from this screen." },
    });
  }
  return learningWrite(approveVia.path, approveVia.method, approveVia.body);
}
