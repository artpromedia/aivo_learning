import { lxCall, type LxResult } from "./transport";

const TUTOR = "/api/bff/tutor/api/tutor";

export type CoLearningState =
  | "invited"
  | "active"
  | "handed_back"
  | "adult_disconnected"
  | "ended"
  | "expired"
  | "revoked";

export interface CoLearningSession {
  contractVersion: "lx.v1";
  coLearningId: string;
  sessionId: string;
  state: CoLearningState;
  version: number;
  learner: { learnerId: string; displayName: string };
  adultRole: "parent" | "caregiver" | "teacher" | "therapist";
  objective: { objectiveId: string; label: string; subject: string };
  device: "paired" | "shared";
  joinedAt: string | null;
  expiresAt: string | null;
}

export interface CoachView {
  contractVersion: "lx.v1";
  asOf: string;
  version: number;
  goalExplanation: string;
  currentStep: { stepId: string; label: string; phase: string };
  cue: { text: string; answerBearing: boolean } | null;
  listenFor: string[];
  options: Array<
    | "wait"
    | "ask_question"
    | "demonstrate_example"
    | "offer_hint"
    | "take_break"
    | "hand_back"
    | "request_support"
  >;
  lessonState: "in_step" | "on_break" | "independent_check" | "complete";
}

export interface Debrief {
  contractVersion: "lx.v1";
  demonstrated: string[];
  neededSupport: string[];
  offscreenFollowUp: { text: string; materials: string[]; optional: true } | null;
  nextCheck: { label: string; dueAt: string | null } | null;
  exposure: "none" | "answer_exposed" | "unconfirmed";
}

export interface LearnerCoLearningStatus {
  active: boolean;
  adultRole?: CoLearningSession["adultRole"];
  state?: CoLearningState;
}

export function createCoLearningInvitation(sessionId: string): Promise<LxResult<{
  invitationId: string;
  code: string;
  expiresAt: string;
  sessionId: string;
}>> {
  return lxCall(`${TUTOR}/co-learning/invitations`, { method: "POST", body: { sessionId } });
}

export function joinCoLearning(input: { code?: string; invitationId?: string }): Promise<LxResult<CoLearningSession>> {
  return lxCall(`${TUTOR}/co-learning/join`, { method: "POST", body: input });
}

export function getCoLearningSession(coLearningId: string): Promise<LxResult<CoLearningSession>> {
  return lxCall(`${TUTOR}/co-learning/${encodeURIComponent(coLearningId)}`);
}

export function getCoLearningCoach(coLearningId: string): Promise<LxResult<CoachView>> {
  return lxCall(`${TUTOR}/co-learning/${encodeURIComponent(coLearningId)}/coach`);
}

export function recordCoLearningObservation(
  coLearningId: string,
  input: {
    kind: "tried_independently" | "needed_prompt" | "needed_demo" | "did_not_try" | "other";
    helpGiven: CoachView["options"];
    note?: string;
    answerExposed: boolean | "unsure";
  },
): Promise<LxResult<{ observationId: string; countsAs: "observation" }>> {
  return lxCall(`${TUTOR}/co-learning/${encodeURIComponent(coLearningId)}/observations`, {
    method: "POST",
    body: input,
  });
}

export function handBackCoLearning(coLearningId: string, baseVersion: number): Promise<LxResult<CoLearningSession>> {
  return lxCall(`${TUTOR}/co-learning/${encodeURIComponent(coLearningId)}/handback`, {
    method: "POST",
    body: { baseVersion },
  });
}

export function leaveCoLearning(
  coLearningId: string,
  reason: "wrong_learner" | "done",
): Promise<LxResult<null>> {
  return lxCall(`${TUTOR}/co-learning/${encodeURIComponent(coLearningId)}/leave`, {
    method: "POST",
    body: { reason },
  });
}

export function endCoLearning(coLearningId: string, baseVersion: number): Promise<LxResult<Debrief>> {
  return lxCall(`${TUTOR}/co-learning/${encodeURIComponent(coLearningId)}/end`, {
    method: "POST",
    body: { baseVersion },
  });
}

export function getCoLearningDebrief(coLearningId: string): Promise<LxResult<Debrief>> {
  return lxCall(`${TUTOR}/co-learning/${encodeURIComponent(coLearningId)}/debrief`);
}

export function getLearnerCoLearningStatus(sessionId: string): Promise<LxResult<LearnerCoLearningStatus>> {
  return lxCall(`${TUTOR}/session/${encodeURIComponent(sessionId)}/co-learning`);
}

export function requestCoLearningHelp(sessionId: string): Promise<LxResult<{
  requestId: string;
  state: "sent" | "no_adult_available";
  fallback: "supported_route";
}>> {
  return lxCall(`${TUTOR}/co-learning/help-requests`, { method: "POST", body: { sessionId } });
}
