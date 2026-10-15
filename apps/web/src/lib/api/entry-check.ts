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

export interface EntryCheckEvidenceRow {
  id: string;
  constructId: string;
  evidenceClass: "provisional" | "not_assessed";
  validCount: number;
  correctCount: number;
  policyVersion: string;
}

export interface OfferResponse {
  status?: "unavailable";
  reason?: string;
  session?: EntryCheckSession;
}

const noFallback = <T,>(label: string) => (): Promise<Result<T>> =>
  Promise.resolve({ status: "error", error: { code: "UNAVAILABLE", message: `${label} unavailable`, ref: "AIVO-EC" } });

export const offerEntryCheck = (learnerId: string, domain: string) =>
  viaServiceWrite<OfferResponse, OfferResponse>(SVC, path(learnerId), { method: "POST", body: { domain } }, (w) => w, noFallback("entry check"));

export const getEntryCheck = (learnerId: string, sessionId: string) =>
  viaService<{ session: EntryCheckSession; attempts: EntryCheckAttemptRow[] }, { session: EntryCheckSession; attempts: EntryCheckAttemptRow[] }>(
    SVC, path(learnerId, `/${sessionId}`), (w) => w, noFallback("entry check"),
  );

export const entryCheckAccessCheck = (learnerId: string, sessionId: string, taskSet: "auditory" | "visual", accessBarriers: string[] = []) =>
  viaServiceWrite<{ session: EntryCheckSession }, EntryCheckSession>(SVC, path(learnerId, `/${sessionId}/access-check`), { method: "POST", body: { taskSet, accessBarriers } }, (w) => w.session, noFallback("entry check"));

export interface AttemptInput {
  attemptKey: string;
  taskId: string;
  modality?: string;
  tapOffsetsMs?: number[];
  deviceLatencyMs?: number | null;
  playbackFailed?: boolean;
}

export const postEntryCheckAttempt = (learnerId: string, sessionId: string, input: AttemptInput) =>
  viaServiceWrite<{ attempt: { attemptKey: string; result: string; retryIndex: number }; opportunityExhausted?: boolean; replayed?: boolean; position?: number }, { result: string; opportunityExhausted: boolean; position: number | null }>(
    SVC, path(learnerId, `/${sessionId}/attempts`), { method: "POST", body: input },
    (w) => ({ result: w.attempt.result, opportunityExhausted: w.opportunityExhausted === true, position: w.position ?? null }),
    noFallback("entry check"),
  );

const act = (learnerId: string, sessionId: string, action: "pause" | "resume" | "skip" | "complete") =>
  viaServiceWrite<{ session: EntryCheckSession; evidence?: EntryCheckEvidenceRow[] }, { session: EntryCheckSession; evidence: EntryCheckEvidenceRow[] }>(
    SVC, path(learnerId, `/${sessionId}/${action}`), { method: "POST" },
    (w) => ({ session: w.session, evidence: w.evidence ?? [] }), noFallback("entry check"),
  );

export const pauseEntryCheck = (l: string, s: string) => act(l, s, "pause");
export const resumeEntryCheck = (l: string, s: string) => act(l, s, "resume");
export const skipEntryCheck = (l: string, s: string) => act(l, s, "skip");
export const completeEntryCheck = (l: string, s: string) => act(l, s, "complete");
