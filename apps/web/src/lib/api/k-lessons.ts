/**
 * Client for the kindergarten lesson sessions (tutor-svc, contracts K2 + K5;
 * docs/backend-prek12-adaptive-2026-11-08/contracts-k1-k6.md). Shared by web
 * and mobile through the BFF tutor proxy.
 *
 *   GET  /api/tutor/k-lessons/eligibility?learnerId=&tutorKey=
 *   POST /api/tutor/k-lessons/open
 *   GET  /api/tutor/k-lessons/:sessionId/steps
 *   POST /api/tutor/k-lessons/:sessionId/steps/:stepId/answer
 *   POST /api/tutor/k-lessons/:sessionId/steps/:stepId/skip
 *   POST /api/tutor/k-lessons/:sessionId/complete
 *   GET  /api/tutor/k-lessons/:sessionId/receipt
 *   GET  /api/tutor/k-lessons/learners/:learnerId/try-at-home
 *   POST /api/tutor/k-lessons/learners/:learnerId/try-at-home/ack
 *
 * Correctness only ever arrives from the server (`KStepResult`); a step never
 * carries a key, and `answerKStep` maps a 409 `SURFACE_TASK_CHANGED` onto the
 * `KResult` envelope the K screens branch on (reload the steps).
 */
import type { ID, Result } from "../contracts/types";
import type { KAnswerWork, KDraftWork, KResponseMode, KStepWorkReceipt } from "@aivo/lesson-shell/client";
import type {
  KDeliveryState,
  KOutcome,
  KResult,
  KStep,
  KStepResult,
  KTryAtHomeTask,
  submissionFor,
} from "@/components/learner/kindergarten/kModel";
import { viaService, viaServiceWrite } from "./wire/transport";
import { discoveryFailure } from "@/lib/discovery-hold";
import type { KSupportEvidence, KSupportProfile } from "@/lib/lesson-shell/k-supports";

export const K_LESSON_CONTRACT = "k-lesson/1" as const;

export type KServerDeliveryState = "none" | "pending" | "retrying" | "dead_letter" | "delivered";

export interface KDelivery {
  state: KServerDeliveryState;
  rows: number;
  delivered: number;
  pending: number;
  retrying: number;
  deadLetter: number;
}

export interface KLessonEligibility {
  eligible: boolean;
  planningBand: string | null;
  planningBandSource: string;
}

export interface KLessonSession {
  contract: typeof K_LESSON_CONTRACT;
  sessionId: string;
  planId: string;
  planVersion: number;
  tutorKey: string;
  tutorName: string;
  functioningLevel: KStep["functioningLevel"];
  planningBand: "K";
  skill: { skillId: string; title: string };
  firstStepId: string | null;
  steps: KStep[];
  supportProfile?: KSupportProfile;
  work?: {
    contractVersion: string;
    resumeStepId: string | null;
    responseModes: Partial<Record<KStep["interaction"], KResponseMode[]>>;
    drafts: Record<string, unknown>;
    receipts: Record<string, KStepWorkReceipt>;
  };
}

export type KExtendedAnswerBody = ReturnType<typeof submissionFor> & KAnswerWork;
export type KDraftBody = ReturnType<typeof submissionFor> & KDraftWork;

export interface KDraftWriteResult {
  saved: true;
  replayed: boolean;
  revision: number;
  savedAt: string;
  receipt: KStepWorkReceipt | null;
  withdrawn?: true;
}

export interface KLessonCompletion {
  status: "completed";
  outcomes: KOutcome[];
  delivery: KDelivery;
  outcomeRecordId: string | null;
}

export interface KLessonReceipt {
  sessionId: string;
  status: "open" | "completed";
  outcomes: KOutcome[];
  delivery: KDelivery;
}

export interface KTryAtHomeTaskWire extends KTryAtHomeTask {
  skillId: string;
  subject: string;
  acknowledged: { outcome: "tried" | "not_yet"; at: string; byRole: string } | null;
}

export interface KTryAtHomeList {
  learnerId: string;
  tasks: KTryAtHomeTaskWire[];
}

export type KTryAtHomeAck =
  | { changed: false; taskId: string; outcome: "tried" | "not_yet" }
  | { changed: true; taskId: string; outcome: "tried" | "not_yet"; previous?: "tried" | "not_yet" };

/** The step projection's stale-task refusal (the client reloads the steps). */
export const K_SURFACE_TASK_CHANGED = "SURFACE_TASK_CHANGED";

function unavailable<T>(): Promise<Result<T>> {
  return Promise.resolve({
    status: "error",
    error: { code: "TUTOR_UNAVAILABLE", message: "The tutor service is not available.", ref: "AIVO-TUTOR-503" },
  } as Result<T>);
}

const enc = encodeURIComponent;

/**
 * The completion screen's three-state save indicator from the server's
 * delivery state: nothing enqueued is already saved; a dead letter is still
 * "retrying" to the learner (an operator owns the dead letter).
 */
export function deliveryStateFor(state: KServerDeliveryState | null | undefined): KDeliveryState {
  switch (state) {
    case "none":
    case "delivered":
      return "delivered";
    case "retrying":
    case "dead_letter":
      return "retrying";
    default:
      return "pending";
  }
}

export interface KLessonAssignmentRef {
  assignmentId?: string;
  assignmentVersion?: number;
}

export async function getKLessonEligibility(
  learnerId: ID,
  tutorKey: string,
  assignment?: KLessonAssignmentRef,
): Promise<Result<KLessonEligibility>> {
  const qs = new URLSearchParams({ learnerId, tutorKey });
  if (assignment?.assignmentId) {
    qs.set("assignmentId", assignment.assignmentId);
    if (typeof assignment.assignmentVersion === "number" && Number.isInteger(assignment.assignmentVersion)) {
      qs.set("assignmentVersion", String(assignment.assignmentVersion));
    }
  }
  return viaService<KLessonEligibility, KLessonEligibility>(
    "tutor",
    `/api/tutor/k-lessons/eligibility?${qs.toString()}`,
    (w) => w,
    () => unavailable<KLessonEligibility>(),
  );
}

export async function openKLesson(input: {
  learnerId: ID;
  tutorKey: string;
  assignmentId?: string;
  assignmentVersion?: number;
}): Promise<Result<KLessonSession>> {
  return viaServiceWrite<KLessonSession, KLessonSession>(
    "tutor",
    "/api/tutor/k-lessons/open",
    { method: "POST", body: input },
    (w) => w,
    () => unavailable<KLessonSession>(),
  );
}

export async function getKLessonSteps(sessionId: ID): Promise<Result<KLessonSession>> {
  return viaService<KLessonSession, KLessonSession>(
    "tutor",
    `/api/tutor/k-lessons/${enc(sessionId)}/steps`,
    (w) => w,
    () => unavailable<KLessonSession>(),
  );
}

export async function reportKStepSupportEvidence(
  sessionId: ID, stepId: string, taskVersion: number, evidence: KSupportEvidence,
): Promise<Result<{ status: "recorded" }>> {
  return viaServiceWrite<{ status: "recorded" }, { status: "recorded" }>(
    "tutor",
    `/api/tutor/k-lessons/${enc(sessionId)}/steps/${enc(stepId)}/support-evidence`,
    { method: "POST", body: { taskVersion, ...evidence } },
    (wire) => wire,
    () => unavailable<{ status: "recorded" }>(),
  );
}

/** `KLessonStep.onSubmit`: the submission as built by `submissionFor`, the server's verdict back. */
export async function answerKStep(sessionId: ID, body: ReturnType<typeof submissionFor> | KExtendedAnswerBody): Promise<KResult<KStepResult>> {
  const res = await viaServiceWrite<KStepResult, KStepResult>(
    "tutor",
    `/api/tutor/k-lessons/${enc(sessionId)}/steps/${enc(body.stepId)}/answer`,
    { method: "POST", body },
    (w) => w,
    () => unavailable<KStepResult>(),
  );
  return toKResult(res);
}

export async function saveKStepDraft(sessionId: ID, body: KDraftBody): Promise<KResult<KDraftWriteResult>> {
  const res = await viaServiceWrite<KDraftWriteResult, KDraftWriteResult>(
    "tutor",
    `/api/tutor/k-lessons/${enc(sessionId)}/steps/${enc(body.stepId)}/draft`,
    { method: "PUT", body },
    (wire) => wire,
    () => unavailable<KDraftWriteResult>(),
  );
  return toKResult(res);
}

export async function withdrawKStepDraft(
  sessionId: ID,
  stepId: string,
  body: { taskId: string; taskVersion: number; baseRevision: number },
): Promise<KResult<KDraftWriteResult>> {
  const res = await viaServiceWrite<KDraftWriteResult, KDraftWriteResult>(
    "tutor",
    `/api/tutor/k-lessons/${enc(sessionId)}/steps/${enc(stepId)}/draft/withdraw`,
    { method: "POST", body },
    (wire) => wire,
    () => unavailable<KDraftWriteResult>(),
  );
  return toKResult(res);
}

export async function skipKStep(sessionId: ID, stepId: string): Promise<KResult<{ nextStepId: string | null }>> {
  const res = await viaServiceWrite<{ nextStepId: string | null }, { nextStepId: string | null }>(
    "tutor",
    `/api/tutor/k-lessons/${enc(sessionId)}/steps/${enc(stepId)}/skip`,
    { method: "POST", body: {} },
    (w) => w,
    () => unavailable<{ nextStepId: string | null }>(),
  );
  return toKResult(res);
}

export async function completeKLesson(sessionId: ID): Promise<Result<KLessonCompletion>> {
  return viaServiceWrite<KLessonCompletion, KLessonCompletion>(
    "tutor",
    `/api/tutor/k-lessons/${enc(sessionId)}/complete`,
    { method: "POST", body: {} },
    (w) => w,
    () => unavailable<KLessonCompletion>(),
  );
}

export async function getKLessonReceipt(sessionId: ID): Promise<Result<KLessonReceipt>> {
  return viaService<KLessonReceipt, KLessonReceipt>(
    "tutor",
    `/api/tutor/k-lessons/${enc(sessionId)}/receipt`,
    (w) => w,
    () => unavailable<KLessonReceipt>(),
  );
}

export async function getKTryAtHomeTasks(learnerId: ID): Promise<Result<KTryAtHomeList>> {
  return viaService<KTryAtHomeList, KTryAtHomeList>(
    "tutor",
    `/api/tutor/k-lessons/learners/${enc(learnerId)}/try-at-home`,
    (w) => w,
    () => unavailable<KTryAtHomeList>(),
  );
}

export async function ackKTryAtHomeTask(
  learnerId: ID,
  input: { taskId: string; outcome: "tried" | "not_yet" },
): Promise<Result<KTryAtHomeAck>> {
  return viaServiceWrite<KTryAtHomeAck, KTryAtHomeAck>(
    "tutor",
    `/api/tutor/k-lessons/learners/${enc(learnerId)}/try-at-home/ack`,
    { method: "POST", body: input },
    (w) => w,
    () => unavailable<KTryAtHomeAck>(),
  );
}

/**
 * `Result<T>` → the K screens' `KResult<T>`. A 409 whose body says
 * `SURFACE_TASK_CHANGED` keeps that code as `error` so `isTaskChanged`
 * recognises it; every other failure keeps its HTTP status and code.
 */
export function toKResult<T>(res: Result<T>): KResult<T> {
  if (res.status === "success" && res.data !== undefined) return { ok: true, data: res.data };
  const err = res.error;
  const details = (err?.details ?? {}) as { error?: unknown; httpStatus?: unknown; body?: { error?: unknown } };
  const status = typeof details.httpStatus === "number" ? details.httpStatus : statusFromCode(err?.code);
  const routeError = typeof details.body?.error === "string"
    ? details.body.error
    : typeof details.error === "string" ? details.error : undefined;
  const taskChanged = status === 409 && (routeError === K_SURFACE_TASK_CHANGED || err?.message === K_SURFACE_TASK_CHANGED);
  const discovery = discoveryFailure(err);
  return {
    ok: false,
    status,
    error: taskChanged ? K_SURFACE_TASK_CHANGED : routeError ?? err?.code ?? "unknown",
    ...(discovery ? { discovery } : {}),
  };
}

function statusFromCode(code: string | undefined): number | undefined {
  const m = code?.match(/^SVC_(\d{3})$/);
  return m ? Number(m[1]) : undefined;
}
