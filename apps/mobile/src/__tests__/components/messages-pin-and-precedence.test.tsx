/**
 * D01 §2 fix-4 — on the REAL native `Messages` screen (contract C02):
 *
 *   F1 — the 409 PIN survives a later refusal of the same words: a transient
 *        403 while pinned words are held carries the pin through the block,
 *        and when the pause lifts the next Send still carries the child the
 *        words were composed for — never the child the row now names; an
 *        END (403 access_revoked) keeps the composer closed and sends nothing;
 *   F2 — the list row and the thread read are weighed by one rule: an end on
 *        either is immutable, otherwise the later (read) statement decides,
 *        so a paused row never closes the composer over a later current read;
 *   F3 — the last thread read is held through a FAILED re-read: the
 *        transcript stays under a stale note with Refresh, never a blank pane.
 */
import * as React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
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

const M = enMessages.parent.messages;
const S = M.states;
const SEND_LABEL = enMessages.mobile.pages.messages.send;
const CUTOFF = "2026-09-20T09:30:00.000Z";
const MIA = "learner-mia";
const THEO = "learner-theo";
const rx = (s: string) => new RegExp(s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));

const access = (state: string, reason: string | null, extra: Record<string, unknown> = {}) => ({
  state, reason, endedAt: null, visibleThrough: null, historyWithheld: false, ...extra,
});
const CURRENT = access("current", null);
const SUSPENDED = access("suspended", "access_suspended", { visibleThrough: CUTOFF });
const REVOKED = access("ended", "access_revoked", { endedAt: CUTOFF, visibleThrough: CUTOFF });

const convo = (learnerId: string | null, a: Record<string, unknown>) => ({
  id: "t-mia", name: "Ms. Rivera", initials: "MR", avatarColor: "#6366f1", preview: "See you Thursday",
  lastAt: "2026-09-21T14:05:00.000Z", unread: 0, archived: false, learnerId,
  participants: [{ id: "u-rivera", displayName: "Ms. Rivera", role: "teacher", self: false }],
  access: a,
});
const HISTORY = [
  { id: "m-1", conversationId: "t-mia", authorId: "u-rivera", mine: false, body: "Mia read aloud for ten minutes today.", sentAt: "2026-09-21T13:00:00.000Z" },
];
const AFTER_CUTOFF = { id: "m-9", conversationId: "t-mia", authorId: "u-rivera", mine: false, body: "Sent after the pause lifted.", sentAt: "2026-09-21T10:00:00.000Z" };
const thread = (messages: unknown[], a: Record<string, unknown> | null = null) => ({ status: "success", data: { messages, access: a } });
const READ_FAILED = { status: "error", error: { code: "SVC_503", message: "comms request failed", ref: "AIVO-SVC-503" } };
const MISMATCH = {
  status: "error",
  error: { code: "SVC_409", message: "learner_mismatch", ref: "AIVO-SVC-409", details: { error: "learner_mismatch", threadLearnerId: THEO } },
};
const refusal403 = (error: string, a: Record<string, unknown>) => ({
  status: "error",
  error: { code: "SVC_403", message: error, ref: "AIVO-SVC-403", details: { error, access: a } },
});
const DRAFT = "Could we review the reading goal?";

beforeEach(() => {
  jest.clearAllMocks();
  mockListThread.mockResolvedValue(thread(HISTORY));
  mockListLearnersForParent.mockResolvedValue({
    status: "success",
    data: [{ id: MIA, firstName: "Mia", lastName: "Chen" }, { id: THEO, firstName: "Theo", lastName: "Chen" }],
  });
});

const input = () => screen.getByPlaceholderText(/.+/);
const intents = () => mockSendMessage.mock.calls.map((c) => c[2]);
/** Read 1 labels the thread Mia; every later read labels it Theo and CURRENT (fresh objects, as JSON parsing yields). */
function relabelledCurrent() {
  let reads = 0;
  mockListConversations.mockImplementation(() => {
    reads += 1;
    return Promise.resolve({ status: "success", data: [convo(reads === 1 ? MIA : THEO, CURRENT)] });
  });
  return () => reads;
}
async function openThread() {
  render(<Messages />);
  fireEvent.press(await screen.findByText("Ms. Rivera"));
  await screen.findByText("Mia read aloud for ten minutes today.");
}
async function pressSend() {
  await act(async () => { fireEvent.press(screen.getByText(SEND_LABEL)); });
}

describe("native Messages — the 409 pin survives a later refusal of the same words (fix-4 / verifier F1)", () => {
  it("REGRESSION (verify-3 §5.1): 409 (pinned to Mia) → 403 access_suspended → pause lifted → the mismatch banner is BACK naming Mia and the next Send still carries Mia, never Theo", async () => {
    relabelledCurrent();
    mockSendMessage
      .mockResolvedValueOnce(MISMATCH)
      .mockResolvedValueOnce(refusal403("access_suspended", SUSPENDED))
      .mockResolvedValueOnce({ status: "success", data: { id: "m-2", conversationId: "t-mia", authorId: "user-1", mine: true, body: DRAFT, sentAt: "2026-09-21T14:10:00.000Z" } });
    await openThread();
    fireEvent.changeText(input(), DRAFT);
    await pressSend();
    await screen.findByTestId("messages-banner-mismatch");
    await waitFor(() => expect(screen.getByTestId("messages-about")).toHaveTextContent(M.about.replace("{child}", "Theo")));
    expect(intents()).toEqual([MIA]);

    await pressSend();
    expect(intents()).toEqual([MIA, MIA]);
    await waitFor(() => expect(input().props.editable).toBe(true));
    expect(screen.queryByTestId("messages-banner-paused")).toBeNull();
    expect(input().props.value).toBe(DRAFT);
    // The pin is back with its banner, naming the child the words were composed for.
    expect(screen.getByTestId("messages-banner-mismatch")).toHaveTextContent(rx(S.mismatchBody.replace("{child}", "Mia")));

    await pressSend();
    expect(intents()).toEqual([MIA, MIA, MIA]);
    expect(intents()[2]).not.toBe(THEO);
    await screen.findByText(DRAFT);
    expect(screen.queryByTestId("messages-banner-mismatch")).toBeNull();
  });

  it("control: 409 (pinned) → 403 access_revoked is an END — non-editable composer with the access hint, the revoked banner replacing the mismatch one, the draft kept, a further press sends nothing", async () => {
    relabelledCurrent();
    mockSendMessage.mockResolvedValueOnce(MISMATCH).mockResolvedValueOnce(refusal403("access_revoked", REVOKED));
    await openThread();
    fireEvent.changeText(input(), DRAFT);
    await pressSend();
    await screen.findByTestId("messages-banner-mismatch");
    await pressSend();
    await screen.findByTestId("messages-banner-revoked");
    expect(intents()).toEqual([MIA, MIA]);
    expect(screen.queryByTestId("messages-banner-mismatch")).toBeNull();
    const field = screen.getByPlaceholderText(S.composerOff);
    expect(field.props.editable).toBe(false);
    expect(field.props.value).toBe(DRAFT);
    expect(field.props.accessibilityHint).toBe(`${S.revokedTitle}. ${S.revokedBody}`);
    expect(screen.getByTestId("messages-history-cutoff")).toBeTruthy();
    await pressSend();
    expect(mockSendMessage).toHaveBeenCalledTimes(2);
    expect(screen.queryAllByText(DRAFT)).toHaveLength(0);
  });
});

describe("native Messages — read-path precedence between the list row and the thread read (fix-4 / verifier F2)", () => {
  it("REGRESSION (verify-3 §5.2): a SUSPENDED row over a LATER thread read that says current and returns a message after the row's cutoff → composer editable, no banner, no cutoff, nothing re-read", async () => {
    mockListConversations.mockResolvedValue({ status: "success", data: [convo(MIA, SUSPENDED)] });
    mockListThread.mockResolvedValue(thread([...HISTORY, AFTER_CUTOFF], CURRENT));
    await openThread();
    await screen.findByText(AFTER_CUTOFF.body);
    expect(input().props.editable).toBe(true);
    expect(input().props.accessibilityHint).toBeUndefined();
    expect(screen.queryByTestId("messages-banner-paused")).toBeNull();
    expect(screen.queryByTestId("messages-history-cutoff")).toBeNull();
    expect(mockListThread).toHaveBeenCalledTimes(1);
  });

  it("control: an END on the row is immutable — a thread read that says current never reopens it", async () => {
    mockListConversations.mockResolvedValue({ status: "success", data: [convo(MIA, REVOKED)] });
    mockListThread.mockResolvedValue(thread(HISTORY, CURRENT));
    await openThread();
    expect(screen.getByTestId("messages-banner-revoked")).toBeTruthy();
    expect(screen.getByPlaceholderText(S.composerOff).props.editable).toBe(false);
    expect(screen.getByTestId("messages-history-cutoff")).toBeTruthy();
  });

  it("a current row over a later thread read that says SUSPENDED closes the composer with the paused status and the cutoff from the read", async () => {
    mockListConversations.mockResolvedValue({ status: "success", data: [convo(MIA, CURRENT)] });
    mockListThread.mockResolvedValue(thread(HISTORY, SUSPENDED));
    await openThread();
    expect(screen.getByTestId("messages-banner-paused")).toBeTruthy();
    expect(screen.getByPlaceholderText(S.composerOff).props.editable).toBe(false);
    expect(screen.getByTestId("messages-history-cutoff")).toBeTruthy();
  });
});

describe("native Messages — the thread read is held through a FAILED re-read (fix-4 / verifier F3, mobile parity)", () => {
  it("REGRESSION: 403 access_suspended → the list re-read says current (pause lifted) but the thread re-read FAILS → the transcript stays under a stale note with Refresh (no error state), composer editable with the draft; Refresh re-reads", async () => {
    mockListConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [convo(MIA, CURRENT)] }));
    let threadReads = 0;
    mockListThread.mockImplementation(() => {
      threadReads += 1;
      return Promise.resolve(threadReads === 1 ? thread(HISTORY) : READ_FAILED);
    });
    mockSendMessage.mockResolvedValueOnce(refusal403("access_suspended", SUSPENDED));
    await openThread();
    fireEvent.changeText(input(), "Thank you!");
    await pressSend();
    await waitFor(() => expect(threadReads).toBeGreaterThan(1));
    await screen.findByTestId("messages-history-stale");
    expect(screen.getByText("Mia read aloud for ten minutes today.")).toBeTruthy();
    expect(screen.getByTestId("messages-history-stale")).toHaveTextContent(rx(S.staleTitle));
    await waitFor(() => expect(input().props.editable).toBe(true));
    expect(input().props.value).toBe("Thank you!");
    expect(screen.queryAllByText("Thank you!")).toHaveLength(0);
    const before = threadReads;
    await act(async () => { fireEvent.press(screen.getByText(S.refresh)); });
    await waitFor(() => expect(threadReads).toBe(before + 1));
  });

  it("a FIRST load that fails still renders the error state (nothing held to fall back on)", async () => {
    mockListConversations.mockResolvedValue({ status: "success", data: [convo(MIA, CURRENT)] });
    mockListThread.mockResolvedValue(READ_FAILED);
    render(<Messages />);
    fireEvent.press(await screen.findByText("Ms. Rivera"));
    await waitFor(() => expect(screen.queryByTestId("messages-history-stale")).toBeNull());
    expect(screen.queryByText("Mia read aloud for ten minutes today.")).toBeNull();
  });
});
