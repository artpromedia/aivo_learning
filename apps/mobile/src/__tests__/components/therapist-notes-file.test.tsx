/**
 * P05 — therapist "File note", rendered against the REAL shared write
 * (`api.saveSessionNote` → BFF transport) with only `fetch` stubbed.
 *
 * Scheduled mobile E2E run 35815707186 (Android shard 3, job 107041748555):
 * therapist-journey typed its note, tapped `therapist-file-note`, and ended
 * on "Something went wrong on our side. Your data is safe — please try
 * again." The screen minted `${learnerId}::${sessionId}:${Date.now()}` (88
 * characters) as the idempotency key; family-svc stores 64, so the INSERT
 * failed (SQLSTATE 22001) on every first save.
 *
 * Pinned:
 *   - the key the screen sends fits the column, and a retry of the same
 *     submission re-sends the SAME key (no duplicate clinical record);
 *   - a failure keeps the typed text, the learner and the session;
 *   - an edit after a failure goes out under a fresh key;
 *   - success is claimed only from the server's envelope, and notes-due
 *     clearing is reported only when the server says so;
 *   - the typed refusals reach their own copy (learner mismatch, version
 *     conflict) instead of the generic conflict banner.
 */
import * as React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react-native";

jest.mock("@mobile/AppContext", () => ({
  useSessionTenantId: () => "tenant-1",
  useApp: () => ({ scenario: "populated", role: "therapist", setScreen: jest.fn() }),
}));

const LEARNER = "5e4b6fd1-b51d-4462-b2c3-ac5f97964142";
const OTHER = "2d1f5ff6-7bdd-47ac-9b27-564f5696283b";
const SESSION = "0a8c7d3e-1111-4222-8333-444455556666";

const mockListNotes = jest.fn(async () => ({ status: "success", data: [] as unknown[] }));

jest.mock("@mobile/shared", () => {
  const actual = jest.requireActual("@mobile/shared");
  const ok = (data: unknown) => Promise.resolve({ status: "success", data });
  return {
    ...actual,
    api: {
      // The REAL saveSessionNote (and transport) — only reads are faked.
      ...actual.api,
      listCaseload: () =>
        ok([
          { id: OTHER, name: "Alpha E2E" },
          { id: LEARNER, name: "Alpha E2E" },
        ]),
      listTherapySessions: () =>
        ok([{ id: SESSION, learnerId: LEARNER, title: "SLP session", kind: "therapy", startsAt: new Date().toISOString(), endsAt: null, hasNote: false }]),
      listSessionNotes: () => mockListNotes(),
    },
  };
});

import { TherapistNotes } from "@mobile/screens/TherapistNotes";

const NOTE = "Maestro journey check — articulation practice, /s/ blends in structured play.";
let answers: Array<{ status: number; body: unknown }> = [];
const fetchMock = jest.fn(async (url: string, _init?: RequestInit) => {
  if (!String(url).includes("/api/family/therapist/session-notes")) throw new Error(`unexpected fetch ${url}`);
  const next = answers.shift() ?? { status: 500, body: { error: "unexpected" } };
  return { ok: next.status < 300, status: next.status, json: async () => next.body } as Response;
});
const sent = () => fetchMock.mock.calls.map(([, init]) => JSON.parse(String((init as RequestInit).body)));

async function openComposerFor(learnerId: string) {
  render(<TherapistNotes />);
  fireEvent.press(await screen.findByTestId(`therapist-client-${learnerId}`));
  const input = await screen.findByTestId("therapist-note-input");
  fireEvent.changeText(input, NOTE);
  return input;
}

const filed = (clearedNotesDue: boolean) => ({
  status: 201,
  body: {
    note: { id: "note-1", sessionId: SESSION, learnerId: LEARNER, authorUserId: "t", authorLinkId: null, state: "final", visibility: "care_team", body: NOTE, structured: {}, version: 1, supersedesId: null, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() },
    clearedNotesDue,
    deduped: false,
  },
});

beforeEach(() => {
  (globalThis as { fetch?: unknown }).fetch = fetchMock;
  fetchMock.mockClear();
  mockListNotes.mockClear();
  answers = [];
});

describe("TherapistNotes — File note through the real client", () => {
  it("sends a key that fits, keeps the draft on a server failure, and retries under the SAME key", async () => {
    answers = [{ status: 500, body: { error: "session_note_write_failed", ref: "req-1" } }, filed(true)];
    await openComposerFor(LEARNER);
    fireEvent.press(screen.getByTestId("therapist-file-note"));
    await screen.findByText(/Something went wrong on our side/);
    // Nothing lost: text, learner and session are exactly as typed.
    expect(screen.getByTestId("therapist-note-input").props.value).toBe(NOTE);
    expect(screen.getByText("New note for Alpha E2E")).toBeTruthy();
    // The failure is correlatable (status + the service's request id) — and
    // carries nothing from the note itself.
    const ref = screen.getByTestId("therapist-note-error-ref").props.children as string;
    expect(ref).toBe("Support reference: AIVO-SVC-500 · req-1");
    expect(ref).not.toContain("articulation");

    fireEvent.press(screen.getByTestId("therapist-file-note"));
    await screen.findByText("Note filed — this session no longer needs one.");
    const [first, retry] = sent();
    expect(first).toMatchObject({ sessionId: SESSION, learnerId: LEARNER, body: NOTE, state: "final" });
    expect(first.clientRequestId.length).toBeLessThanOrEqual(64);
    expect(retry.clientRequestId).toBe(first.clientRequestId);
    // Filed: the working copy is cleared and the shared history re-read.
    expect(screen.getByTestId("therapist-note-input").props.value).toBe("");
    expect(mockListNotes.mock.calls.length).toBeGreaterThanOrEqual(2);
  });

  it("an edit after a failure is a different submission — it goes out under a fresh key", async () => {
    answers = [{ status: 500, body: { error: "session_note_write_failed" } }, filed(true)];
    const input = await openComposerFor(LEARNER);
    fireEvent.press(screen.getByTestId("therapist-file-note"));
    await screen.findByText(/Something went wrong on our side/);
    fireEvent.changeText(input, `${NOTE} Added cueing detail.`);
    fireEvent.press(screen.getByTestId("therapist-file-note"));
    await screen.findByText("Note filed — this session no longer needs one.");
    const [first, edited] = sent();
    expect(edited.body).toBe(`${NOTE} Added cueing detail.`);
    expect(edited.clientRequestId).not.toBe(first.clientRequestId);
  });

  it("Save draft never claims the session's note is filed", async () => {
    answers = [{ status: 201, body: { ...filed(false).body, note: { ...filed(false).body.note, state: "draft" } } }];
    await openComposerFor(LEARNER);
    fireEvent.press(screen.getByText("Save draft"));
    await screen.findByText("Draft saved — the note is not filed yet.");
    expect(sent()[0].state).toBe("draft");
    expect(screen.getByTestId("therapist-note-input").props.value).toBe(NOTE);
  });

  it("typed refusals reach their own copy, not the generic conflict banner", async () => {
    answers = [
      { status: 409, body: { error: "learner_mismatch", detail: "…", sessionLearnerId: OTHER } },
      { status: 409, body: { error: "version_conflict", currentVersion: 2, currentBody: "colleague's note" } },
    ];
    await openComposerFor(LEARNER);
    fireEvent.press(screen.getByTestId("therapist-file-note"));
    await screen.findByText(/written for a different learner/);
    const reads = mockListNotes.mock.calls.length;
    fireEvent.press(screen.getByTestId("therapist-file-note"));
    await screen.findByText(/Someone else filed a note while you were writing/);
    // The history is re-read so the next filing carries the current version.
    await waitFor(() => expect(mockListNotes.mock.calls.length).toBeGreaterThan(reads));
    expect(screen.queryByText(/Something changed while you were working/)).toBeNull();
    expect(screen.getByTestId("therapist-note-input").props.value).toBe(NOTE);
  });
});
