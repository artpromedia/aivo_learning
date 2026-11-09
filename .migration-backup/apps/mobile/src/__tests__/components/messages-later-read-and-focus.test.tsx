/**
 * D01 §2 fix-5 — on the REAL native `Messages` screen (contract C02):
 *
 *   F1 — a transient block ends only on a list read that lands AFTER the
 *        refusal: a list read issued BEFORE the send (the re-read a 409
 *        triggers) that resolves during the send's flight is an OLDER
 *        statement and leaves the 403 access_suspended standing; the
 *        refusal's OWN later read that says current still lifts it, with the
 *        mismatch pin restored;
 *   F2 — the composer closing from the READ path over a held 409 (the re-read
 *        returns the row ended) is explained by the ACCESS banner, with the
 *        mismatch banner still there and the closed input's hint the access
 *        copy — the state the native focus rule lands on. (`findNodeHandle`
 *        yields no tag under the test renderer, so `setAccessibilityFocus`
 *        itself is pinned structurally in `messages-access-states.test.ts`
 *        and proved on device.)
 */
import * as React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import enMessages from "@messages/en.json";

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({ role: "parent", scenario: "populated", setScreen: jest.fn() }),
  useSessionUserId: () => "user-1",
  useSessionTenantId: () => "tenant-1",
}));

const mockListConversations = jest.fn();
const mockListThread = jest.fn();
const mockSendMessage = jest.fn();
const mockListLearnersForParent = jest.fn();

jest.mock("@mobile/shared", () => {
  const actual = jest.requireActual("@mobile/shared");
  return {
    ...actual,
    api: {
      ...actual.api,
      listConversations: (...a: unknown[]) => mockListConversations(...a),
      listThread: (...a: unknown[]) => mockListThread(...a),
      sendMessage: (...a: unknown[]) => mockSendMessage(...a),
      listLearnersForParent: (...a: unknown[]) => mockListLearnersForParent(...a),
    },
  };
});

import { Messages } from "@mobile/screens/Messages";

const S = enMessages.parent.messages.states;
const SEND_LABEL = enMessages.mobile.pages.messages.send;
const CUTOFF = "2026-09-20T09:30:00.000Z";
const MIA = "learner-mia";
const THEO = "learner-theo";

const access = (state: string, reason: string | null, extra: Record<string, unknown> = {}) => ({
  state, reason, endedAt: null, visibleThrough: null, historyWithheld: false, ...extra,
});
const CURRENT = access("current", null);
const SUSPENDED = access("suspended", "access_suspended", { visibleThrough: CUTOFF });
const REVOKED = access("ended", "access_revoked", { endedAt: CUTOFF, visibleThrough: CUTOFF });

const convo = (a: Record<string, unknown>, learnerId: string | null = MIA) => ({
  id: "t-mia", name: "Ms. Rivera", initials: "MR", avatarColor: "#6366f1", preview: "See you Thursday",
  lastAt: "2026-09-21T14:05:00.000Z", unread: 0, archived: false, learnerId,
  participants: [{ id: "u-rivera", displayName: "Ms. Rivera", role: "teacher", self: false }],
  access: a,
});
const HISTORY = [
  { id: "m-1", conversationId: "t-mia", authorId: "u-rivera", mine: false, body: "Mia read aloud for ten minutes today.", sentAt: "2026-09-21T13:00:00.000Z" },
];
const thread = (a: Record<string, unknown> | null) => ({ status: "success", data: { messages: HISTORY, access: a } });
const MISMATCH = {
  status: "error",
  error: { code: "SVC_409", message: "learner_mismatch", ref: "AIVO-SVC-409", details: { error: "learner_mismatch", threadLearnerId: THEO } },
};
const refusal403 = (error: string, a: Record<string, unknown>) => ({
  status: "error",
  error: { code: "SVC_403", message: error, ref: "AIVO-SVC-403", details: { error, access: a } },
});
const DRAFT = "Could we review the reading goal?";

function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => { resolve = r; });
  return { promise, resolve };
}

beforeEach(() => {
  jest.clearAllMocks();
  // Once-queues survive `clearAllMocks`; no test may inherit another's responses.
  mockSendMessage.mockReset();
  mockListLearnersForParent.mockResolvedValue({
    status: "success",
    data: [{ id: MIA, firstName: "Mia", lastName: "Chen" }, { id: THEO, firstName: "Theo", lastName: "Chen" }],
  });
});

const input = () => screen.getByPlaceholderText(/.+/);
const intents = () => mockSendMessage.mock.calls.map((c) => c[2]);
async function openThread() {
  render(<Messages />);
  fireEvent.press(await screen.findByText("Ms. Rivera"));
  await screen.findByText(HISTORY[0].body);
}
async function pressSend() {
  await act(async () => { fireEvent.press(screen.getByText(SEND_LABEL)); });
}
async function flush() {
  await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
}

/** Read 1 on open; read 2 DEFERRED (the 409's re-read, issued BEFORE the next send); later reads = the refusal's own. */
function wire() {
  const list2 = deferred<unknown>();
  const laterLists = deferred<unknown>();
  const laterThreads = deferred<unknown>();
  let reads = 0;
  mockListConversations.mockImplementation(() => {
    reads += 1;
    if (reads === 1) return Promise.resolve({ status: "success", data: [convo(CURRENT)] });
    if (reads === 2) return list2.promise;
    return laterLists.promise;
  });
  let threadReads = 0;
  mockListThread.mockImplementation(() => {
    threadReads += 1;
    return threadReads === 1 ? Promise.resolve(thread(CURRENT)) : laterThreads.promise;
  });
  const send2 = deferred<unknown>();
  mockSendMessage.mockResolvedValueOnce(MISMATCH).mockImplementationOnce(() => send2.promise);
  return { list2, laterLists, laterThreads, send2, reads: () => reads };
}
async function refuseAfterOlderRead(w: ReturnType<typeof wire>) {
  fireEvent.changeText(input(), DRAFT);
  await pressSend();
  await screen.findByTestId("messages-banner-mismatch");
  expect(w.reads()).toBe(2);
  await pressSend();
  expect(mockSendMessage).toHaveBeenCalledTimes(2);
  await act(async () => { w.list2.resolve({ status: "success", data: [convo(CURRENT)] }); });
  await flush();
  await act(async () => { w.send2.resolve(refusal403("access_suspended", SUSPENDED)); });
  await flush();
  await flush();
}

describe("native Messages — a transient block ends only on a list read that lands AFTER the refusal (fix-5 / verifier round-4 F1)", () => {
  it("REGRESSION (verify-4): 409 (list re-read in flight) → Send again → that OLDER read resolves current → 403 access_suspended → the composer stays closed with the paused banner, the access hint, the draft and the cutoff from the 403 body", async () => {
    const w = wire();
    await openThread();
    await refuseAfterOlderRead(w);
    expect(w.reads()).toBe(3);
    expect(input().props.value).toBe(DRAFT);
    expect(input().props.editable).toBe(false);
    expect(screen.queryByTestId("messages-banner-paused")).not.toBeNull();
    expect(input().props.accessibilityHint).toBe(`${S.pausedTitle}. ${S.pausedBody}`);
    expect(screen.getByTestId("messages-history-cutoff")).toBeTruthy();
    expect(intents()).toEqual([MIA, MIA]);
  });

  it("the refusal's OWN re-reads — landing AFTER it and saying current — still end the pause: editable composer with the draft, the mismatch banner BACK (pin restored), no paused banner, no cutoff; the next Send still carries Mia", async () => {
    const w = wire();
    await openThread();
    await refuseAfterOlderRead(w);
    expect(input().props.editable).toBe(false);
    await act(async () => {
      w.laterThreads.resolve(thread(CURRENT));
      w.laterLists.resolve({ status: "success", data: [convo(CURRENT)] });
    });
    await flush();
    await flush();
    expect(input().props.editable).toBe(true);
    expect(input().props.value).toBe(DRAFT);
    expect(input().props.accessibilityHint).toBeUndefined();
    expect(screen.queryByTestId("messages-banner-paused")).toBeNull();
    expect(screen.queryByTestId("messages-banner-mismatch")).not.toBeNull();
    expect(screen.queryByTestId("messages-history-cutoff")).toBeNull();
    // Send #3 (under the restored pin) is refused again, as the service refuses pinned words.
    mockSendMessage.mockResolvedValueOnce(MISMATCH);
    await pressSend();
    expect(intents()).toEqual([MIA, MIA, MIA]);
    expect(screen.queryByTestId("messages-banner-mismatch")).not.toBeNull();
    expect(input().props.value).toBe(DRAFT);
  });
});

describe("native Messages — the composer closing from the READ path over a held 409 lands on the ACCESS explanation (fix-5 / verifier round-4 F2, mobile parity)", () => {
  it("409 (keyboard in the composer) → the 409's list re-read returns the row REVOKED → not editable, the revoked banner AND the mismatch banner, the hint is the access copy, the draft intact, nothing sent", async () => {
    let reads = 0;
    mockListConversations.mockImplementation(() => {
      reads += 1;
      return Promise.resolve({ status: "success", data: [convo(reads === 1 ? CURRENT : REVOKED)] });
    });
    mockListThread.mockResolvedValue(thread(CURRENT));
    mockSendMessage.mockResolvedValueOnce(MISMATCH);
    await openThread();
    fireEvent.changeText(input(), DRAFT);
    fireEvent(input(), "focus");
    await pressSend();
    await screen.findByTestId("messages-banner-revoked");
    expect(reads).toBe(2);
    const field = screen.getByPlaceholderText(S.composerOff);
    expect(field.props.editable).toBe(false);
    expect(field.props.value).toBe(DRAFT);
    expect(field.props.accessibilityHint).toBe(`${S.revokedTitle}. ${S.revokedBody}`);
    expect(screen.queryByTestId("messages-banner-mismatch")).not.toBeNull();
    expect(screen.getByTestId("messages-history-cutoff")).toBeTruthy();
    expect(screen.queryAllByText(DRAFT)).toHaveLength(0);
    expect(mockSendMessage).toHaveBeenCalledTimes(1);
  });
});
