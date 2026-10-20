import type {
  CoLearningAdultAction,
  CoLearningAdultRelationship,
  CoLearningCoachView,
  CoLearningDebrief,
  CoLearningHelpGiven,
  CoLearningInitiator,
  CoLearningLearnerView,
  CoLearningMode,
  CoLearningObservation,
  CoLearningStatus,
} from "@aivo/aivo-intelligence-contracts";
import type { Result } from "@/lib/contracts/types";
import { learningRead, learningWrite, newIdempotencyKey } from "./transport";

export type CoachView = CoLearningCoachView;
export type Debrief = CoLearningDebrief;

export interface AdultLessonSummary {
  title: string;
  subject: string | null;
  goal: { objective: string; whyItMatters: string | null };
}

export interface AdultCoLearningStatus {
  contract: "co-learning/v1";
  sessionId: string;
  learnerId: string;
  lessonSessionId: string;
  status: CoLearningStatus;
  version: number;
  mode: CoLearningMode;
  initiatedBy: CoLearningInitiator;
  joinedByMe: boolean;
  joinedAt: string | null;
  handedBackAt: string | null;
  inviteExpiresAt: string | null;
  endedAt: string | null;
  debriefAvailable: boolean;
  lesson?: AdultLessonSummary | null;
}

export type CoLearningStatusView = CoLearningLearnerView | AdultCoLearningStatus;

export interface CoLearningActionResult extends AdultCoLearningStatus {
  itemEffect?: "none" | "access_support" | "assisted" | "unconfirmed" | "exposed";
  freshCheckRequired?: boolean;
  replayed?: boolean;
  supportRequest?: {
    status: string;
    reason?: string;
    nextActions?: CoLearningLearnerView["nextActions"];
    caseId?: string;
  };
}

export interface AdultLiveLessons {
  contract: "co-learning/v1";
  learnerId: string;
  relationship: CoLearningAdultRelationship;
  lessons: Array<{
    lessonSessionId: string;
    status: string;
    subject: string | null;
    tutorSlug: string | null;
    objective: string | null;
    startedAt: string | null;
  }>;
  coLearning: Array<AdultCoLearningStatus & { joinedByMe: boolean }>;
}

export function createCoLearningInvitation(
  lessonSessionId: string,
  mode: CoLearningMode = "paired_device",
  clientRequestId = newIdempotencyKey(),
): Promise<Result<CoLearningStatusView>> {
  return learningWrite("/api/learning/co-learning/sessions", "POST", {
    clientRequestId,
    lessonSessionId,
    mode,
  });
}

export function rotateCoLearningInviteCode(sessionId: string): Promise<Result<CoLearningLearnerView>> {
  return learningWrite(
    `/api/learning/co-learning/sessions/${encodeURIComponent(sessionId)}/invite-code`,
    "POST",
  );
}

export function joinCoLearning(code: string): Promise<Result<AdultCoLearningStatus>> {
  return learningWrite("/api/learning/co-learning/join", "POST", { code });
}

export function acceptCoLearningOffer(sessionId: string, clientEventId = newIdempotencyKey()): Promise<Result<CoLearningLearnerView>> {
  return learningWrite(
    `/api/learning/co-learning/sessions/${encodeURIComponent(sessionId)}/accept`,
    "POST",
    { clientEventId },
  );
}

export function declineCoLearningOffer(sessionId: string, clientEventId = newIdempotencyKey()): Promise<Result<CoLearningLearnerView>> {
  return learningWrite(
    `/api/learning/co-learning/sessions/${encodeURIComponent(sessionId)}/decline`,
    "POST",
    { clientEventId },
  );
}

export function getCoLearningSession(sessionId: string): Promise<Result<CoLearningStatusView>> {
  return learningRead(`/api/learning/co-learning/sessions/${encodeURIComponent(sessionId)}`);
}

export function getCoLearningCoach(sessionId: string): Promise<Result<CoachView>> {
  return learningRead(`/api/learning/co-learning/sessions/${encodeURIComponent(sessionId)}/coach`);
}

export function sendCoLearningAction(
  sessionId: string,
  input: {
    action: CoLearningAdultAction;
    stepId?: string;
    helpGiven?: CoLearningHelpGiven[];
    expectedVersion?: number;
  },
  clientEventId = newIdempotencyKey(),
): Promise<Result<CoLearningActionResult>> {
  return learningWrite(
    `/api/learning/co-learning/sessions/${encodeURIComponent(sessionId)}/actions`,
    "POST",
    { ...input, clientEventId },
  );
}

export function recordCoLearningObservation(
  sessionId: string,
  input: {
    stepId?: string;
    observation: CoLearningObservation;
    helpGiven?: CoLearningHelpGiven[];
    note?: string;
  },
  clientEventId = newIdempotencyKey(),
): Promise<Result<{
  recorded: true;
  replayed: boolean;
  itemEffect: "none" | "access_support" | "assisted" | "unconfirmed" | "exposed";
  evidenceStatus: "adult_observation_not_validated";
}>> {
  return learningWrite(
    `/api/learning/co-learning/sessions/${encodeURIComponent(sessionId)}/observations`,
    "POST",
    { ...input, clientEventId },
  );
}

export function heartbeatCoLearning(sessionId: string): Promise<Result<unknown>> {
  return learningWrite(
    `/api/learning/co-learning/sessions/${encodeURIComponent(sessionId)}/heartbeat`,
    "POST",
  );
}

export function leaveCoLearning(sessionId: string): Promise<Result<CoLearningStatusView>> {
  return learningWrite(
    `/api/learning/co-learning/sessions/${encodeURIComponent(sessionId)}/end`,
    "POST",
  );
}

export function endCoLearning(sessionId: string): Promise<Result<CoLearningLearnerView | (AdultCoLearningStatus & { debrief: Debrief | null; replayed?: boolean })>> {
  return learningWrite(
    `/api/learning/co-learning/sessions/${encodeURIComponent(sessionId)}/end`,
    "POST",
  );
}

export function getCoLearningDebrief(sessionId: string): Promise<Result<Debrief>> {
  return learningRead(`/api/learning/co-learning/sessions/${encodeURIComponent(sessionId)}/debrief`);
}

export function getAdultLiveLesson(learnerId: string): Promise<Result<AdultLiveLessons>> {
  return learningRead(`/api/learning/co-learning/learners/${encodeURIComponent(learnerId)}/live`);
}
