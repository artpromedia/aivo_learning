/**
 * P05 — session-note idempotency keys (shared by the mobile Notes/Sessions
 * screens and the web Notes page).
 *
 * The pre-P05 key `${learnerId}::${sessionId}:${Date.now()}` was 88
 * characters against family-svc's varchar(64) column: every first save was a
 * 500 ("Something went wrong on our side", run 35815707186 / job
 * 107041748555).
 */
import { describe, it, expect } from "vitest";
import {
  SESSION_NOTE_REQUEST_ID_MAX,
  mintSessionNoteRequestId,
  sessionNoteRequestFor,
  type SessionNoteSubmission,
} from "@/lib/therapy/sessionNoteRequest";

const LEARNER = "5e4b6fd1-b51d-4462-b2c3-ac5f97964142";
const SESSION = "2d1f5ff6-7bdd-47ac-9b27-564f5696283b";
const submission: SessionNoteSubmission = { learnerId: LEARNER, sessionId: SESSION, state: "final", body: "Worked /s/ blends." };

describe("session-note request ids", () => {
  it("the retired key shape did not fit the column; minted keys always do", () => {
    expect(`${LEARNER}::${SESSION}:${Date.now()}`.length).toBeGreaterThan(SESSION_NOTE_REQUEST_ID_MAX);
    for (let i = 0; i < 200; i++) {
      const id = mintSessionNoteRequestId(Date.now() + i * 1_000_000_000);
      expect(id.length).toBeLessThanOrEqual(SESSION_NOTE_REQUEST_ID_MAX);
      expect(id).toMatch(/^sn-[0-9a-z]+-[0-9a-z]{12}$/);
    }
  });

  it("minted keys do not repeat", () => {
    const ids = new Set(Array.from({ length: 500 }, () => mintSessionNoteRequestId(1_790_000_000_000)));
    expect(ids.size).toBe(500);
  });

  it("a retry of the SAME submission reuses its key (one note, never two)", () => {
    const first = sessionNoteRequestFor(null, submission);
    expect(sessionNoteRequestFor(first, { ...submission })).toBe(first);
    // Surrounding whitespace is not a different note.
    expect(sessionNoteRequestFor(first, { ...submission, body: `  ${submission.body}\n` }).id).toBe(first.id);
  });

  it("a DIFFERENT submission gets a fresh key", () => {
    const first = sessionNoteRequestFor(null, submission);
    for (const changed of [
      { ...submission, body: "Edited after the failed attempt." },
      { ...submission, state: "draft" as const },
      { ...submission, sessionId: "33333333-3333-4333-8333-333333333333" },
      { ...submission, learnerId: "44444444-4444-4444-8444-444444444444" },
    ]) {
      expect(sessionNoteRequestFor(first, changed).id).not.toBe(first.id);
    }
  });
});
