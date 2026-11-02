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
  useRouteIntent: () => null,
  useSessionTenantId: () => "tenant-1",
  useApp: () => ({ scenario: "populated", role: "therapist", setScreen: jest.fn() }),
}));

const LEARNER = "5e4b6fd1-b51d-4462-b2c3-ac5f97964142";
const OTHER = "2d1f5ff6-7bdd-47ac-9b27-564f5696283b";
const SESSION = "0a8c7d3e-1111-4222-8333-444455556666";

const mockListNotes = jest.fn(async (_filter?: { sessionId?: string; learnerId?: string }) => ({ status: "success", data: [] as unknown[] }));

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
      listSessionNotes: (filter?: { sessionId?: string; learnerId?: string }) => mockListNotes(filter),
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
    const rendered = render(<TherapistNotes />);
    fireEvent.press(await screen.findByTestId(`therapist-client-${LEARNER}`));
    fireEvent.changeText(screen.getByTestId("therapist-note-input"), NOTE);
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
    const testIds: string[] = [];
    const collectTestIds = (node: unknown) => {
      if (Array.isArray(node)) {
        node.forEach(collectTestIds);
      } else if (node && typeof node === "object") {
        const treeNode = node as { props?: { testID?: string }; children?: unknown };
        if (treeNode.props?.testID) testIds.push(treeNode.props.testID);
        collectTestIds(treeNode.children);
      }
    };
    collectTestIds(rendered.toJSON());
    const bannerIndex = testIds.indexOf("therapist-note-saved");
    const actionIndex = testIds.indexOf("therapist-file-note");
    expect(bannerIndex).toBeGreaterThanOrEqual(0);
    expect(actionIndex).toBeGreaterThan(bannerIndex);
    const [first, retry] = sent();
    expect(first).toMatchObject({ sessionId: SESSION, learnerId: LEARNER, body: NOTE, state: "final" });
    expect(first.clientRequestId.length).toBeLessThanOrEqual(64);
    expect(retry.clientRequestId).toBe(first.clientRequestId);
    // Filed: the working copy is cleared and the shared history re-read.
    const input = screen.getByTestId("therapist-note-input");
    expect(input.props.value).toBe("");
    fireEvent.changeText(input, "");
    expect(screen.getByTestId("therapist-note-saved")).toBeTruthy();
    fireEvent.changeText(input, "A genuine correction");
    expect(screen.queryByTestId("therapist-note-saved")).toBeNull();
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

/**
 * h4 (P05 review): the component suite used to answer every history read
 * with [], so "the same note is visible after refresh" was proven only by the
 * family-svc route test. The history here is a server-shaped fake — it
 * filters exactly as GET /api/family/therapist/session-notes does, and an
 * UNFILTERED read returns the whole caseload, as the real route does.
 */
describe("TherapistNotes — the history is the filed note, in the selected context", () => {
  const stored: Array<Record<string, unknown>> = [];
  const serverList = async (filter?: { sessionId?: string; learnerId?: string }) => ({
    status: "success",
    data: stored.filter(
      (n) => (!filter?.sessionId || n.sessionId === filter.sessionId) && (!filter?.learnerId || n.learnerId === filter.learnerId),
    ) as unknown[],
  });

  beforeEach(() => {
    stored.length = 0;
    mockListNotes.mockImplementation(serverList);
  });
  afterEach(() => {
    mockListNotes.mockImplementation(async () => ({ status: "success", data: [] as unknown[] }));
  });

  it("the filed note is in the history, and still there after navigating away and back", async () => {
    const answer = filed(true);
    // The service stores what it answered 201 for.
    fetchMock.mockImplementationOnce(async () => {
      stored.push(answer.body.note);
      return { ok: true, status: answer.status, json: async () => answer.body } as Response;
    });
    const first = render(<TherapistNotes />);
    fireEvent.press(await screen.findByTestId(`therapist-client-${LEARNER}`));
    fireEvent.changeText(await screen.findByTestId("therapist-note-input"), NOTE);
    fireEvent.press(screen.getByTestId("therapist-file-note"));
    await screen.findByText("Note filed — this session no longer needs one.");
    // The composer is cleared, so the text on screen is the HISTORY's row.
    expect(screen.getByTestId("therapist-note-input").props.value).toBe("");
    expect(await screen.findByText(NOTE)).toBeTruthy();

    // Navigate away and back: a fresh mount reads the history again.
    first.unmount();
    render(<TherapistNotes />);
    fireEvent.press(await screen.findByTestId(`therapist-client-${LEARNER}`));
    expect(await screen.findByText(NOTE)).toBeTruthy();
    expect(screen.getByText("Version 1")).toBeTruthy();
    expect(mockListNotes).toHaveBeenLastCalledWith({ sessionId: SESSION });
  });

  it("a learner with NO session never shows another child's notes (no unfiltered caseload read)", async () => {
    stored.push({ ...filed(true).body.note, id: "note-alpha", body: "Alpha clinical wording", learnerId: LEARNER, sessionId: SESSION });
    // OTHER is first in the caseload and has no session.
    render(<TherapistNotes />);
    expect(await screen.findByText("No sessions on file")).toBeTruthy();
    await waitFor(() => expect(mockListNotes).toHaveBeenCalledWith({ learnerId: OTHER }));
    expect(mockListNotes.mock.calls.every(([f]) => !!f && (!!f.sessionId || !!f.learnerId))).toBe(true);
    expect(screen.queryByText("Alpha clinical wording")).toBeNull();

    // Selecting the learner who owns the note shows it — scoped, not hidden.
    fireEvent.press(screen.getByTestId(`therapist-client-${LEARNER}`));
    expect(await screen.findByText("Alpha clinical wording")).toBeTruthy();
  });
});
