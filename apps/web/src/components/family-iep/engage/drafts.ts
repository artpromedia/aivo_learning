/**
 * On-device draft storage for the family engagement screens (W5 §6.4/§6.7).
 *
 * There is deliberately NO server persistence here: the canonical plane has
 * no family-scoped "change request" write (see the endpoint-gap entry in
 * docs/design-implementation/backend-dependency-ledger.md), so drafts live
 * in localStorage only and every screen says so honestly ("on this device
 * only"). All storage access is wrapped in try/catch — a private window or
 * blocked storage degrades to an empty draft, never a crash.
 */

export type RequestTopicKey = "goal" | "support" | "service" | "child" | "meeting" | "other";

/** Closed topic list from W5 §6.4 step 1 (message keys under familyIep.engage.request). */
export const REQUEST_TOPIC_KEYS: readonly RequestTopicKey[] = [
  "goal",
  "support",
  "service",
  "child",
  "meeting",
  "other",
];

export interface RequestDraft {
  topic: RequestTopicKey | null;
  concern: string;
  evidence: string;
  /**
   * Idempotency key minted once per draft and reused on every send attempt,
   * so a retried send replays the same persisted request instead of creating
   * a duplicate. Cleared with the draft.
   */
  clientRequestId: string | null;
  /** Payload fingerprint the key was minted for; an edited draft gets a new key. */
  clientRequestFor?: string | null;
  /** ISO timestamp of the last local save — device-local bookkeeping, not a server fact. */
  savedAt: string;
}

const REQUEST_KEY_PREFIX = "aivo.familyIep.engage.requestDraft.v1.";
const QUESTIONS_KEY_PREFIX = "aivo.familyIep.engage.meetingQuestions.v1.";

function readJson<T>(key: string): T | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

function writeJson(key: string, value: unknown): void {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* storage unavailable — the draft simply doesn't persist */
  }
}

function remove(key: string): void {
  try {
    window.localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

export function loadRequestDraft(learnerId: string): RequestDraft | null {
  const draft = readJson<RequestDraft>(REQUEST_KEY_PREFIX + learnerId);
  if (!draft || typeof draft !== "object") return null;
  return {
    topic: REQUEST_TOPIC_KEYS.includes(draft.topic as RequestTopicKey) ? draft.topic : null,
    concern: typeof draft.concern === "string" ? draft.concern : "",
    evidence: typeof draft.evidence === "string" ? draft.evidence : "",
    clientRequestId: typeof draft.clientRequestId === "string" ? draft.clientRequestId : null,
    clientRequestFor: typeof draft.clientRequestFor === "string" ? draft.clientRequestFor : null,
    savedAt: typeof draft.savedAt === "string" ? draft.savedAt : "",
  };
}

export function saveRequestDraft(
  learnerId: string,
  draft: Omit<RequestDraft, "savedAt" | "clientRequestId"> & { clientRequestId?: string | null },
): void {
  writeJson(REQUEST_KEY_PREFIX + learnerId, { clientRequestId: null, ...draft, savedAt: new Date().toISOString() });
}

export function clearRequestDraft(learnerId: string): void {
  remove(REQUEST_KEY_PREFIX + learnerId);
}

/** True when a non-empty request draft exists on this device for the learner. */
export function hasRequestDraft(learnerId: string): boolean {
  const draft = loadRequestDraft(learnerId);
  return !!draft && (draft.topic !== null || draft.concern.trim() !== "" || draft.evidence.trim() !== "");
}

export function loadMeetingQuestions(learnerId: string): string[] {
  const list = readJson<unknown>(QUESTIONS_KEY_PREFIX + learnerId);
  if (!Array.isArray(list)) return [];
  return list.filter((q): q is string => typeof q === "string" && q.trim() !== "");
}

export function saveMeetingQuestions(learnerId: string, questions: string[]): void {
  writeJson(QUESTIONS_KEY_PREFIX + learnerId, questions);
}
