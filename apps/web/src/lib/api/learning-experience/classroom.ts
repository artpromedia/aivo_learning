import { lxCall, type LxResult } from "./transport";

const LEARNING = "/api/bff/learning/api/learning";

export interface ClassroomObjective {
  objectiveId: string;
  label: string;
  subject: string;
}

export interface TeacherClass {
  classId: string;
  name: string;
  role: "lead" | "co_teacher";
  learnerCount: number;
}

export interface ClassroomPrepare {
  objective: ClassroomObjective;
  learners: Array<{
    learnerId: string;
    displayName: string;
    accessNeeds: string[];
    evidence: "none" | "emerging" | "secure";
    prerequisiteGap: boolean;
  }>;
  previews: Array<{ experienceId: string; label: string }>;
  assignments: Array<{ assignmentId: string; version: number; state: string }>;
}

export interface ClassroomSession {
  contractVersion: "lx.v1";
  sessionId: string;
  classId: string;
  objectiveId: string;
  state: "active" | "paused" | "ended";
  seq: number;
}

export interface ClassroomLive {
  contractVersion: "lx.v1";
  sessionId: string;
  classId: string;
  seq: number;
  state: "active" | "paused" | "ended";
  asOf: string;
  learners: Array<{
    learnerId: string;
    displayName: string;
    attendance: "joined" | "not_joined" | "absent" | "left";
    connection: "online" | "stale" | "offline";
    personalBreak: boolean;
    accessIssue: boolean;
    helpRequest: { requestedAt: string } | null;
    evidenceSignal: { kind: "progressing" | "insufficient_evidence" | "misconception"; observedAt: string } | null;
    groupId: string | null;
  }>;
}

export interface ClassroomReview {
  nextTeaching: Array<{ text: string; evidenceRefs: string[] }>;
  misconceptions: Array<{ label: string; learnerCount: number; evidenceRefs: string[] }>;
  checkIns: Array<{ learnerId: string; displayName: string; reason: string }>;
  workToReview: Array<{ learnerId: string; projectId?: string; revisionId?: string; assignmentId?: string }>;
}

export function listTeacherClasses(): Promise<LxResult<{ classes: TeacherClass[] }>> {
  return lxCall("/api/bff/family/api/family/teacher/classes");
}

export function listClassroomObjectives(classId: string): Promise<LxResult<{ objectives: ClassroomObjective[] }>> {
  return lxCall(`${LEARNING}/classes/${encodeURIComponent(classId)}/objectives`);
}

export function getClassroomPrepare(classId: string, objectiveId: string): Promise<LxResult<ClassroomPrepare>> {
  return lxCall(`${LEARNING}/classes/${encodeURIComponent(classId)}/prepare?objectiveId=${encodeURIComponent(objectiveId)}`);
}

export function createClassroomGroup(
  classId: string,
  input: { objectiveId: string; name: string; learnerIds: string[] },
): Promise<LxResult<{ groupId: string; version: number }>> {
  return lxCall(`${LEARNING}/classes/${encodeURIComponent(classId)}/groups`, { method: "POST", body: input });
}

export function updateClassroomGroup(
  classId: string,
  groupId: string,
  input: { objectiveId: string; name: string; learnerIds: string[] },
): Promise<LxResult<{ groupId: string; version: number }>> {
  return lxCall(`${LEARNING}/classes/${encodeURIComponent(classId)}/groups/${encodeURIComponent(groupId)}`, {
    method: "PATCH",
    body: input,
  });
}

export function deleteClassroomGroup(classId: string, groupId: string): Promise<LxResult<unknown>> {
  return lxCall(`${LEARNING}/classes/${encodeURIComponent(classId)}/groups/${encodeURIComponent(groupId)}`, {
    method: "DELETE",
  });
}

export function createClassroomSession(input: {
  classId: string;
  objectiveId: string;
  assignmentIds: string[];
}): Promise<LxResult<ClassroomSession>> {
  return lxCall(`${LEARNING}/classroom/sessions`, { method: "POST", body: input });
}

export function getClassroomLive(sessionId: string): Promise<LxResult<ClassroomLive>> {
  return lxCall(`${LEARNING}/classroom/sessions/${encodeURIComponent(sessionId)}/live`);
}

export function sendClassroomCommand(
  sessionId: string,
  input: {
    type: "pause_all" | "resume_all" | "start_group" | "end_group" | "pause_learner" | "resume_learner" | "end_session";
    targets?: { groupId?: string; learnerIds?: string[] };
    expectedSeq: number;
  },
): Promise<LxResult<{
  commandId: string;
  seq: number;
  expiresAt: string;
  applied: string[];
  skipped: Array<{ learnerId: string; reason: "personal_break" | "access_issue" | "not_joined" }>;
}>> {
  return lxCall(`${LEARNING}/classroom/sessions/${encodeURIComponent(sessionId)}/commands`, {
    method: "POST",
    body: input,
  });
}

export function getClassroomReview(sessionId: string): Promise<LxResult<ClassroomReview>> {
  return lxCall(`${LEARNING}/classroom/sessions/${encodeURIComponent(sessionId)}/review`);
}

export function getLearnerClassroomSession(): Promise<LxResult<{
  active: boolean;
  sessionId?: string;
  state?: "joined" | "paused_by_teacher" | "group" | "ended";
  assignmentId?: string;
}>> {
  return lxCall(`${LEARNING}/classroom/my-session`);
}
