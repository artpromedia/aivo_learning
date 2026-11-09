/**
 * Idempotency keys for canonical session-note writes (GL-F06, P05).
 *
 * Shared by every composer that calls `api.saveSessionNote` — the mobile
 * TherapistNotes / TherapistSessions screens and the web Notes page — so the
 * two rules below cannot drift between clients.
 *
 * 1. A key is SHORT and opaque. The composers used to mint
 *    `${learnerId}::${sessionId}:${Date.now()}` — 88 characters against
 *    family-svc's varchar(64) column — and every first save was a 500
 *    (scheduled mobile E2E 35815707186, job 107041748555: therapist "File
 *    note" ended on "Something went wrong on our side"). The learner and
 *    session already travel in the request body; the key only has to tell
 *    one submission from another.
 *
 * 2. A key names ONE submission: this learner, this session, this state,
 *    this text. A retry of the same submission reuses its key, so a
 *    double-tap or a lost response cannot file a second clinical record; a
 *    DIFFERENT submission (the text was edited, or a draft is now being
 *    filed) gets a fresh key, so it can never be answered with a note that
 *    does not hold what the author wrote.
 *
 * Dependency-free on purpose: mobile's node-strip-types tests import it
 * directly.
 */

/** family-svc `therapy_session_note_entries.client_request_id` is varchar(64). */
export const SESSION_NOTE_REQUEST_ID_MAX = 64;

export type SessionNoteWriteState = "draft" | "final";

export interface SessionNoteSubmission {
  learnerId: string;
  sessionId: string;
  state: SessionNoteWriteState;
  body: string;
}

export interface SessionNoteRequestSlot {
  /** Sent as `clientRequestId`. */
  id: string;
  /** The submission the key names; any other submission gets a new key. */
  fingerprint: string;
}

/** What makes two submits "the same write" — the server compares the same things. */
export function sessionNoteFingerprint(s: SessionNoteSubmission): string {
  return JSON.stringify([s.learnerId, s.sessionId, s.state, s.body.trim()]);
}

const ALPHABET = "0123456789abcdefghijklmnopqrstuvwxyz";

function randomSuffix(length: number): string {
  const c = (globalThis as { crypto?: { getRandomValues?: (a: Uint8Array) => Uint8Array } }).crypto;
  const bytes = new Uint8Array(length);
  let filled = false;
  if (c?.getRandomValues) {
    try {
      c.getRandomValues(bytes);
      filled = true;
    } catch {
      /* fall through — RN/Hermes may not provide it */
    }
  }
  let out = "";
  for (let i = 0; i < length; i++) {
    const n = filled ? bytes[i] : Math.floor(Math.random() * 256);
    out += ALPHABET[n % ALPHABET.length];
  }
  return out;
}

/** A fresh opaque key, well inside the column (≈25 characters). */
export function mintSessionNoteRequestId(now: number = Date.now()): string {
  return `sn-${now.toString(36)}-${randomSuffix(12)}`;
}

/**
 * The key for `submission`: the previous slot when it names this exact
 * submission (a retry), otherwise a freshly minted one.
 */
export function sessionNoteRequestFor(
  previous: SessionNoteRequestSlot | null | undefined,
  submission: SessionNoteSubmission,
  mint: () => string = mintSessionNoteRequestId,
): SessionNoteRequestSlot {
  const fingerprint = sessionNoteFingerprint(submission);
  if (previous && previous.fingerprint === fingerprint) return previous;
  return { id: mint(), fingerprint };
}
