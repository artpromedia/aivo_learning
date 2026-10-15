/**
 * D01 bounded entry check (learning-svc) — wire client for the learner
 * check flow and the adult summary. Mirrors
 * services/learning-svc/src/routes/entry-check.ts exactly; all reads/writes
 * go through the BFF (`/api/bff/learning/...`). The client never scores an
 * attempt and never fabricates a session — a domain without a policy comes
 * back as {status:"unavailable"}.
 */
import type { Result } from "@/lib/contracts/types";
import { viaService, viaServiceWrite } from "./wire/transport";

const SVC = "learning";
const path = (learnerId: string, rest = "") =>
  `/api/learning/learners/${encodeURIComponent(learnerId)}/entry-check${rest}`;

export type EntryCheckStatus =
  | "offered"
  | "access_setup"
  | "active"
  | "paused"
  | "skipped"
  | "completed"
  | "unavailable";

export interface EntryCheckSession {
  id: string;
  learnerId: string;
  domain: string;
  policyVersion: string;
  constructs: string[];
  status: EntryCheckStatus;
  taskSet: "auditory" | "visual" | null;
  accessBarriers: string[];
  bound: number;
  position: number;
  createdAt: string | null;
  completedAt: string | null;
}

export interface EntryCheckAttemptRow {
  attemptKey: string;
  opportunityIndex: number;
  constructId: string;
  taskId: string;
  modality: string;
  result: "valid" | "inconclusive" | "access_barrier";
  retryIndex: number;
  createdAt: string | null;
}

/** Server-owned projection of the next task — never carries an answer key. */
export type EntryCheckTask =
  | { taskId: string; kind: "timing"; modality: "auditory" | "visual_pulse"; bpm: number; leadInBeats: number; tapBeats: number }
  | { taskId: string; kind: "choice"; modality: "visual"; pulse: number[]; options: { id: string; pattern: string[] }[] };

/** Progress + next-task block the server returns on every read/mutation. */
export interface EntryCheckProgress {
  scoredCount: number;
  bound: number;
  position: number;
  inconclusiveRetriesLeft: number | null;
  currentTask: EntryCheckTask | null;
}

export interface EntryCheckEvidenceRow {
  id: string;
  constructId: string;
  evidenceClass: "provisional" | "not_assessed";
  validCount: number;
  correctCount: number;
  policyVersion: string;
}

export interface OfferResponse extends Partial<EntryCheckProgress> {
  status?: "unavailable";
  reason?: string;
  session?: EntryCheckSession;
}

export interface SessionResponse extends EntryCheckProgress {
  session: EntryCheckSession;
}

const noFallback = <T,>(label: string) => (): Promise<Result<T>> =>
  Promise.resolve({ status: "error", error: { code: "UNAVAILABLE", message: `${label} unavailable`, ref: "AIVO-EC" } });

export const offerEntryCheck = (learnerId: string, domain: string) =>
  viaServiceWrite<OfferResponse, OfferResponse>(SVC, path(learnerId), { method: "POST", body: { domain } }, (w) => w, noFallback("entry check"));

export const getEntryCheck = (learnerId: string, sessionId: string) =>
  viaService<SessionResponse & { attempts: EntryCheckAttemptRow[]; evidence?: EntryCheckEvidenceRow[] }, SessionResponse & { attempts: EntryCheckAttemptRow[]; evidence: EntryCheckEvidenceRow[] }>(
    SVC, path(learnerId, `/${sessionId}`), (w) => ({ ...w, evidence: w.evidence ?? [] }), noFallback("entry check"),
  );

/** Spec-conformant access check: the client reports ONLY the audio outcome
 *  and its measured latency; the server picks taskSet + barriers. */
export const entryCheckAccessCheck = (learnerId: string, sessionId: string, audio: "ok" | "failed" | "declined", calibratedLatencyMs?: number) =>
  viaServiceWrite<SessionResponse, SessionResponse>(SVC, path(learnerId, `/${sessionId}/access-check`), { method: "PATCH", body: { audio, calibratedLatencyMs } }, (w) => w, noFallback("entry check"));

export interface AttemptInput {
  attemptKey: string;
  taskId: string;
  tapOffsetsMs?: number[];
  deviceLatencyMs?: number | null;
  choiceId?: string;
  playbackFailed?: boolean;
}

export interface AttemptResult extends Partial<EntryCheckProgress> {
  result: string;
  opportunityExhausted: boolean;
  replayed: boolean;
}

export const postEntryCheckAttempt = (learnerId: string, sessionId: string, input: AttemptInput) =>
  viaServiceWrite<{ attempt: { attemptKey: string; result: string; retryIndex: number }; opportunityExhausted?: boolean; replayed?: boolean } & Partial<EntryCheckProgress>, AttemptResult>(
    SVC, path(learnerId, `/${sessionId}/attempts`), { method: "POST", body: input },
    (w) => ({ result: w.attempt.result, opportunityExhausted: w.opportunityExhausted === true, replayed: w.replayed === true, scoredCount: w.scoredCount, bound: w.bound, position: w.position, inconclusiveRetriesLeft: w.inconclusiveRetriesLeft, currentTask: w.currentTask }),
    noFallback("entry check"),
  );

const act = (learnerId: string, sessionId: string, action: "pause" | "resume" | "skip" | "complete") =>
  viaServiceWrite<SessionResponse & { evidence?: EntryCheckEvidenceRow[] }, SessionResponse & { evidence: EntryCheckEvidenceRow[] }>(
    SVC, path(learnerId, `/${sessionId}/${action}`), { method: "POST" },
    (w) => ({ ...w, evidence: w.evidence ?? [] }), noFallback("entry check"),
  );

export const pauseEntryCheck = (l: string, s: string) => act(l, s, "pause");
export const resumeEntryCheck = (l: string, s: string) => act(l, s, "resume");
export const skipEntryCheck = (l: string, s: string) => act(l, s, "skip");
export const completeEntryCheck = (l: string, s: string) => act(l, s, "complete");
