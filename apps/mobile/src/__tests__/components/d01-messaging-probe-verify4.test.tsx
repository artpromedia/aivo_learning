/**
 * D01 §2 verifier round-4 probe on the REAL native `Messages` screen: a
 * transient `403 access_suspended` must not be reopened by a list read that
 * was issued BEFORE the send (the re-read a 409 triggers) and merely resolved
 * during the send's flight — that read is an OLDER statement than the
 * refusal. The reopen effect keys "later" on the row object the `send`
 * closure captured when Send was pressed, so the fresh-but-older row lifts
 * the block the moment the 403 lands.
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

const SEND_LABEL = enMessages.mobile.pages.messages.send;
const CUTOFF = "2026-09-20T09:30:00.000Z";
const MIA = "learner-mia";
const THEO = "learner-theo";

const access = (state: string, reason: string | null, extra: Record<string, unknown> = {}) => ({
  state, reason, endedAt: null, visibleThrough: null, historyWithheld: false, ...extra,
});
const CURRENT = access("current", null);
const SUSPENDED = access("suspended", "access_suspended", { visibleThrough: CUTOFF });

const convo = (learnerId: string | null, a: Record<string, unknown>) => ({
  id: "t-mia", name: "Ms. Rivera", initials: "MR", avatarColor: "#6366f1", preview: "See you Thursday",
  lastAt: "2026-09-21T14:05:00.000Z", unread: 0, archived: false, learnerId,
  participants: [{ id: "u-rivera", displayName: "Ms. Rivera", role: "teacher", self: false }],
  access: a,
});
const HISTORY = [
  { id: "m-1", conversationId: "t-mia", authorId: "u-rivera", mine: false, body: "Mia read aloud for ten minutes today.", sentAt: "2026-09-21T13:00:00.000Z" },
];
const MISMATCH = {
  status: "error",
  error: { code: "SVC_409", message: "learner_mismatch", ref: "AIVO-SVC-409", details: { error: "learner_mismatch", threadLearnerId: THEO } },
};
const refusal403 = (error: string, a: Record<string, unknown>) => ({
  status: "error",
  error: { code: "SVC_403", message: error, ref: "AIVO-SVC-403", details: { error, access: a } },
});

function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((r) => { resolve = r; });
  return { promise, resolve };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockListLearnersForParent.mockResolvedValue({
    status: "success",
    data: [{ id: MIA, firstName: "Mia", lastName: "Chen" }, { id: THEO, firstName: "Theo", lastName: "Chen" }],
  });
});

const input = () => screen.getByPlaceholderText(/.+/);
async function pressSend() {
  await act(async () => { fireEvent.press(screen.getByText(SEND_LABEL)); });
}
async function flush() {
  await act(async () => { await new Promise((r) => setTimeout(r, 0)); });
}

describe("native Messages probe (verify-4) — an older list read must not reopen a transient 403", () => {
  it("409 (list re-read in flight) → Send again → that older read resolves current → the Send is answered 403 access_suspended → the composer stays closed with the paused banner", async () => {
    const list2 = deferred<unknown>();
    const laterLists = deferred<unknown>();
    let reads = 0;
    mockListConversations.mockImplementation(() => {
      reads += 1;
      if (reads === 1) return Promise.resolve({ status: "success", data: [convo(MIA, CURRENT)] });
      if (reads === 2) return list2.promise;
      return laterLists.promise;
    });
    const laterThreads = deferred<unknown>();
    let threadReads = 0;
    mockListThread.mockImplementation(() => {
      threadReads += 1;
      if (threadReads === 1) return Promise.resolve({ status: "success", data: { messages: HISTORY, access: CURRENT } });
      return laterThreads.promise;
    });
    const send2 = deferred<unknown>();
    mockSendMessage.mockResolvedValueOnce(MISMATCH).mockImplementationOnce(() => send2.promise);

    render(<Messages />);
    fireEvent.press(await screen.findByText("Ms. Rivera"));
    await screen.findByText(HISTORY[0].body);

    // Send #1 → 409: pinned, the list re-read (read 2) is in flight.
    fireEvent.changeText(input(), "Could we review the reading goal?");
    await pressSend();
    await screen.findByTestId("messages-banner-mismatch");
    expect(reads).toBe(2);

    // Send #2 while read 2 is still in flight.
    await pressSend();
    expect(mockSendMessage).toHaveBeenCalledTimes(2);

    // The OLDER read resolves during send #2's flight: same row, fresh object, current.
    await act(async () => { list2.resolve({ status: "success", data: [convo(MIA, CURRENT)] }); });
    await flush();

    // The service answers send #2: PAUSED — the newest statement; its own re-reads are still in flight.
    await act(async () => { send2.resolve(refusal403("access_suspended", SUSPENDED)); });
    await flush();
    await flush();
    expect(input().props.value).toBe("Could we review the reading goal?");
    expect(screen.queryByTestId("messages-banner-paused")).not.toBeNull();
    expect(input().props.editable).toBe(false);
  });
});
