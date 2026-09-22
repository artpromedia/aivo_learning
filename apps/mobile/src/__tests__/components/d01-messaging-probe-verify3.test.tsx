/**
 * D01 §2 verifier round-3 probe on the REAL native `Messages` screen: the
 * mismatch PIN must survive a transient access refusal. Words composed for
 * Mia are held after a 409 (the re-read row now says the thread is about
 * Theo); a later Send is refused with a transient `403 access_suspended`;
 * when the pause lifts (a later list read says `current`) the composer
 * reopens with the draft — and the NEXT Send must still carry Mia as the
 * intent, never Theo. The board's rule ("draft never redirected to another
 * child/thread") has no exception for a pause in between.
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

beforeEach(() => {
  jest.clearAllMocks();
  mockListThread.mockResolvedValue({ status: "success", data: { messages: HISTORY, access: null } });
  mockListLearnersForParent.mockResolvedValue({
    status: "success",
    data: [{ id: MIA, firstName: "Mia", lastName: "Chen" }, { id: THEO, firstName: "Theo", lastName: "Chen" }],
  });
});

const input = () => screen.getByPlaceholderText(/.+/);
const intents = () => mockSendMessage.mock.calls.map((c) => c[2]);
async function pressSend() {
  await act(async () => { fireEvent.press(screen.getByText(SEND_LABEL)); });
}

describe("native Messages probe (verify-3) — the mismatch pin across a transient 403", () => {
  it("after 409 (pinned to Mia) → 403 access_suspended → pause lifted, the next Send still carries Mia, never Theo", async () => {
    let reads = 0;
    mockListConversations.mockImplementation(() => {
      reads += 1;
      // Read 1 labels the thread Mia; every later read labels it Theo and CURRENT (fresh objects, as JSON parsing yields).
      return Promise.resolve({ status: "success", data: [convo(reads === 1 ? MIA : THEO, CURRENT)] });
    });
    mockSendMessage
      .mockResolvedValueOnce(MISMATCH)
      .mockResolvedValueOnce(refusal403("access_suspended", SUSPENDED))
      .mockResolvedValueOnce({ status: "success", data: { id: "m-2", conversationId: "t-mia", authorId: "user-1", mine: true, body: "Could we review the reading goal?", sentAt: "2026-09-21T14:10:00.000Z" } });

    render(<Messages />);
    fireEvent.press(await screen.findByText("Ms. Rivera"));
    await screen.findByText("Mia read aloud for ten minutes today.");

    // 1. 409: pinned to Mia; the pane relabels to Theo after the re-read.
    fireEvent.changeText(input(), "Could we review the reading goal?");
    await pressSend();
    await screen.findByTestId("messages-banner-mismatch");
    await waitFor(() => expect(screen.getByTestId("messages-about")).toHaveTextContent(M.about.replace("{child}", "Theo")));
    expect(intents()).toEqual([MIA]);

    // 2. Retry → transient 403 (paused) → the later read says current → the composer reopens with the draft.
    await pressSend();
    expect(intents()).toEqual([MIA, MIA]);
    await waitFor(() => expect(input().props.editable).toBe(true));
    expect(screen.queryByText(new RegExp(S.pausedTitle))).toBeNull();
    expect(input().props.value).toBe("Could we review the reading goal?");

    // 3. The words are still the ones composed for Mia; nothing released them.
    await pressSend();
    expect(mockSendMessage).toHaveBeenCalledTimes(3);
    expect(intents()[2]).not.toBe(THEO);
    expect(intents()).toEqual([MIA, MIA, MIA]);
  });
});
