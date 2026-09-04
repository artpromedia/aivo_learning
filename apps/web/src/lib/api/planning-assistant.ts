/**
 * Planning Assistant API (WS13) — the two role-separated assistant session
 * families on family-svc, through the BFF.
 *
 * Split module (like holiday.ts / classroom-sync.ts): pages import these
 * functions DIRECTLY so the prod-surface-contract checker classifies call
 * sites against this file. Every write returns the SERVER's receipt —
 * callers must never render success without one (no optimistic success).
 * Fixture fallback is always an honest `unavailable` envelope.
 */
import type { Result } from "../contracts/types";
import { viaService, viaServiceWrite } from "./wire/transport";

const FAMILY = "family";

async function down<T>(): Promise<Result<T>> {
  return {
    status: "error",
    error: {
      code: "FAMILY_SERVICE_UNAVAILABLE",
      message: "The planning assistant is unavailable right now.",
      ref: "AIVO-ASSISTANT-503",
    },
  };
}

/* --------------------------------- Types -------------------------------- */

export type AssistantWorkflow = "teacher_syllabus" | "parent_holiday_learning";

/** Server-computed session statuses (subset the UI renders; forward-open). */
export type AssistantSessionStatus =
  | "CREATED"
  | "COLLECTING_CONTEXT"
  | "PROCESSING_SOURCE"
  | "NEEDS_INPUT"
  | "TOOL_RUNNING"
  | "PROPOSAL_READY"
  | "VALIDATING"
  | "READY_FOR_REVIEW"
  | "READY_FOR_APPROVAL"
  | "APPLIED"
  | "CANCELLED"
  | "EXPIRED"
  | string;

export interface AssistantTurnWire {
  seq: number;
  actorType: "user" | "assistant" | "system";
  visibleContent: string | null;
  structuredAction: Record<string, unknown> | null;
  stateAfter: string;
  createdAt: string;
}

export interface AssistantProposalWire {
  id: string;
  proposalType: string;
  status: "DRAFT" | "APPLIED" | "REJECTED" | "SUPERSEDED" | string;
  diff: Record<string, unknown> | null;
  createdAt: string;
}

export interface AssistantSessionWire {
  id: string;
  workflow: AssistantWorkflow;
  status: AssistantSessionStatus;
  sessionVersion: number;
  learnerId: string | null;
  curriculumDocumentId: string | null;
  curriculumVersionId: string | null;
  holidayPlanId: string | null;
  lastModelServingMode: string | null;
  lastErrorCode: string | null;
  expiresAt: string | null;
  createdAt: string;
  turns?: AssistantTurnWire[];
  proposals?: AssistantProposalWire[];
  /** Latest succeeded redacted outputs of workbench read tools, by name. */
  workbench?: Record<string, unknown>;
  /**
   * Pinned resolved education context (CTX program): the canonical facts the
   * session was created against. Clients render the confirmed summary and an
   * honest needs-confirmation note (with a link to the canonical editor) —
   * the assistant itself never re-asks or edits foundational context.
   */
  educationContext?: {
    schoolingMode: string | null;
    complete: boolean;
    missing: string[];
    facts: Record<string, string>;
    summaryLine: string;
  } | null;
}

/** Source evidence: pipeline state + the SANITIZED delimited excerpt. */
export interface AssistantSourceEvidence {
  document: {
    id: string;
    fileName: string;
    malwareScanStatus: string;
    extractionStatus: string;
    parseStatus: string;
  } | null;
  sourceExcerpt: string | null;
  injectionSignalsDetected: number;
  truncated: boolean;
}

/** One user-visible turn outcome — action or a TYPED fallback, never both. */
export interface AssistantTurnOutcome {
  kind: "action" | "fallback";
  displayMessage: string | null;
  action: Record<string, unknown> | null;
  fallbackReason: string | null;
  state: string;
  sessionVersion: number;
  toolRuns: number;
  replayed: boolean;
  servingMode: string | null;
}

/** The server's persistence receipt — the ONLY basis for success UI. */
export interface AssistantApplyReceipt {
  appliedAt: string;
  proposalHash: string;
}

export interface TeacherApplyResult {
  applied: boolean;
  proposalId: string;
  versionId: string;
  diff: Record<string, unknown> | null;
  receipt: AssistantApplyReceipt;
}

export interface ParentApplyResult {
  applied: number;
  failed: Array<Record<string, unknown>>;
  planVersion: number;
  receipt: AssistantApplyReceipt;
}

/** Server-resolved (kill-switch aware) surface availability — the native
 *  clients' equivalent of the web's server-rendered flag gates. */
export interface AssistantAvailability {
  teacherWorkflow: boolean;
  parentWorkflow: boolean;
}

export async function getAssistantAvailability(): Promise<Result<AssistantAvailability>> {
  return viaService<AssistantAvailability, AssistantAvailability>(
    FAMILY,
    "/api/family/planning-assistant/availability",
    (w) => w,
    down,
  );
}

/* ------------------------------ Teacher mode ----------------------------- */

const TEACHER_BASE = "/api/teacher/curriculum/assistant/sessions";

export async function createTeacherAssistantSession(body: {
  curriculumRequestId?: string;
  curriculumVersionId?: string;
  classroomId?: string;
  locale?: string;
}): Promise<Result<AssistantSessionWire>> {
  return viaServiceWrite<AssistantSessionWire, AssistantSessionWire>(
    FAMILY,
    TEACHER_BASE,
    { method: "POST", body },
    (w) => w,
    down,
  );
}

export async function getTeacherAssistantSession(
  sessionId: string,
): Promise<Result<AssistantSessionWire>> {
  return viaService<AssistantSessionWire, AssistantSessionWire>(
    FAMILY,
    `${TEACHER_BASE}/${encodeURIComponent(sessionId)}`,
    (w) => w,
    down,
  );
}

export async function sendTeacherAssistantTurn(
  sessionId: string,
  body: { message?: string; clientEventId?: string; locale?: string },
): Promise<Result<AssistantTurnOutcome>> {
  return viaServiceWrite<AssistantTurnOutcome, AssistantTurnOutcome>(
    FAMILY,
    `${TEACHER_BASE}/${encodeURIComponent(sessionId)}/turns`,
    { method: "POST", body },
    (w) => w,
    down,
  );
}

export async function getTeacherAssistantSourceEvidence(
  sessionId: string,
): Promise<Result<AssistantSourceEvidence>> {
  return viaService<AssistantSourceEvidence, AssistantSourceEvidence>(
    FAMILY,
    `${TEACHER_BASE}/${encodeURIComponent(sessionId)}/source`,
    (w) => w,
    down,
  );
}

export async function attachTeacherAssistantSource(
  sessionId: string,
  documentId: string,
): Promise<Result<{ ok: boolean; status: string }>> {
  return viaServiceWrite<{ ok: boolean; status: string }, { ok: boolean; status: string }>(
    FAMILY,
    `${TEACHER_BASE}/${encodeURIComponent(sessionId)}/source`,
    { method: "POST", body: { documentId } },
    (w) => w,
    down,
  );
}

export async function applyTeacherAssistantProposal(
  sessionId: string,
  proposalId: string,
): Promise<Result<TeacherApplyResult>> {
  return viaServiceWrite<TeacherApplyResult, TeacherApplyResult>(
    FAMILY,
    `${TEACHER_BASE}/${encodeURIComponent(sessionId)}/proposals/${encodeURIComponent(proposalId)}/apply`,
    { method: "POST", body: {} },
    (w) => w,
    down,
  );
}

export async function cancelTeacherAssistantSession(
  sessionId: string,
): Promise<Result<{ cancelled: boolean }>> {
  return viaServiceWrite<{ cancelled: boolean }, { cancelled: boolean }>(
    FAMILY,
    `${TEACHER_BASE}/${encodeURIComponent(sessionId)}/cancel`,
    { method: "POST", body: {} },
    (w) => w,
    down,
  );
}

/* ------------------------------- Parent mode ----------------------------- */

function parentBase(learnerId: string): string {
  return `/api/family/learners/${encodeURIComponent(learnerId)}/holiday-assistant/sessions`;
}

export async function createParentAssistantSession(
  learnerId: string,
  body: { locale?: string } = {},
): Promise<Result<AssistantSessionWire>> {
  return viaServiceWrite<AssistantSessionWire, AssistantSessionWire>(
    FAMILY,
    parentBase(learnerId),
    { method: "POST", body },
    (w) => w,
    down,
  );
}

export async function getParentAssistantSession(
  learnerId: string,
  sessionId: string,
): Promise<Result<AssistantSessionWire>> {
  return viaService<AssistantSessionWire, AssistantSessionWire>(
    FAMILY,
    `${parentBase(learnerId)}/${encodeURIComponent(sessionId)}`,
    (w) => w,
    down,
  );
}

export async function sendParentAssistantTurn(
  learnerId: string,
  sessionId: string,
  body: { message?: string; clientEventId?: string; locale?: string },
): Promise<Result<AssistantTurnOutcome>> {
  return viaServiceWrite<AssistantTurnOutcome, AssistantTurnOutcome>(
    FAMILY,
    `${parentBase(learnerId)}/${encodeURIComponent(sessionId)}/turns`,
    { method: "POST", body },
    (w) => w,
    down,
  );
}

export async function applyParentAssistantProposal(
  learnerId: string,
  sessionId: string,
  proposalId: string,
): Promise<Result<ParentApplyResult>> {
  return viaServiceWrite<ParentApplyResult, ParentApplyResult>(
    FAMILY,
    `${parentBase(learnerId)}/${encodeURIComponent(sessionId)}/proposals/${encodeURIComponent(proposalId)}/apply`,
    { method: "POST", body: {} },
    (w) => w,
    down,
  );
}

export async function cancelParentAssistantSession(
  learnerId: string,
  sessionId: string,
): Promise<Result<{ cancelled: boolean }>> {
  return viaServiceWrite<{ cancelled: boolean }, { cancelled: boolean }>(
    FAMILY,
    `${parentBase(learnerId)}/${encodeURIComponent(sessionId)}/cancel`,
    { method: "POST", body: {} },
    (w) => w,
    down,
  );
}
