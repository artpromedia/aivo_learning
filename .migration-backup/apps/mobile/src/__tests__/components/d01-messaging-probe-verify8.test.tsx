/**
 * D01 §2 verifier round-8 probe on the REAL native `Messages` screen (contract C02).
 *
 *  W1. `historyWithheld` arriving AFTER this session holds a bubble comms-svc
 *      returned on a 201: the withheld note says the history is not shown, so
 *      no message may still render beneath it (no cutoff line either); the
 *      composer is closed with the revoked explanation and the draft kept.
 */
import * as React from "react";
import { act, fireEvent, render, screen } from "@testing-library/react-native";
import enMessages from "@messages/en.json";
import { LocaleProvider } from "@mobile/i18n";

jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({ role: "parent", scenario: "populated", setScreen: jest.fn() }),
  useSessionUserId: () => "parent-1",
  useSessionTenantId: () => "tenant-1",
}));

const mockListConversations = jest.fn();
const mockListThread = jest.fn();
const mockListLearnersForParent = jest.fn();
const mockSendMessage = jest.fn();

jest.mock("@mobile/shared", () => {
  const actual = jest.requireActual("@mobile/shared");
  return {
    ...actual,
    api: {
      ...actual.api,
      listConversations: (...a: unknown[]) => mockListConversations(...a),
      listThread: (...a: unknown[]) => mockListThread(...a),
      listLearnersForParent: (...a: unknown[]) => mockListLearnersForParent(...a),
      sendMessage: (...a: unknown[]) => mockSendMessage(...a),
    },
  };
});

import { Messages } from "@mobile/screens/Messages";

const S = enMessages.parent.messages.states;
const SEND_LABEL = enMessages.mobile.pages.messages.send;
const MIA = "learner-mia";

const access = (state: "current" | "ended", reason: string | null, extra: Record<string, unknown> = {}) => ({
  state,
  reason,
  endedAt: null,
  visibleThrough: null,
  historyWithheld: false,
  ...extra,
});
const CURRENT = access("current", null);
const REVOKED_WITHHELD = access("ended", "access_revoked", { historyWithheld: true });

const convo = (a: Record<string, unknown>) => ({
  id: "t-mia",
  name: "Ms. Rivera",
  initials: "MR",
  avatarColor: "#6366f1",
  preview: "See you Thursday",
  lastAt: "2026-09-21T14:05:00.000Z",
  unread: 0,
  archived: false,
  learnerId: MIA,
  participants: [],
  access: a,
});

const HISTORY = [
  { id: "m-1", conversationId: "t-mia", authorId: "u-rivera", mine: false, body: "Mia read aloud for ten minutes today.", sentAt: "2026-09-21T13:00:00.000Z" },
];
const persistedRow = (body: string, id = "m-2") => ({
  status: "success",
  data: { id, conversationId: "t-mia", authorId: "parent-1", mine: true, body, sentAt: "2026-09-21T14:10:00.000Z" },
});
const refusal403 = (error: string, a: Record<string, unknown>) => ({
  status: "error",
  error: { code: "SVC_403", message: error, ref: "AIVO-SVC-403", details: { error, access: a } },
});

beforeEach(() => {
  jest.clearAllMocks();
  mockListConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [convo(CURRENT)] }));
  mockListThread.mockImplementation(() => Promise.resolve({ status: "success", data: { messages: HISTORY, access: CURRENT } }));
  mockListLearnersForParent.mockResolvedValue({ status: "success", data: [{ id: MIA, firstName: "Mia", lastName: "Chen" }] });
});

const rx = (s: string) => new RegExp(s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
const input = () => screen.getByPlaceholderText(/.+/);

async function openThread() {
  render(
    <LocaleProvider>
      <Messages />
    </LocaleProvider>,
  );
  const row = await screen.findByText("Ms. Rivera");
  fireEvent.press(row);
  await screen.findByText("Mia read aloud for ten minutes today.");
}

async function pressSend() {
  await act(async () => {
    fireEvent.press(screen.getByText(SEND_LABEL));
  });
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
}

describe("D01 messaging probe (verify-8) — native Messages", () => {
  it("W1. historyWithheld after a 201 this session: the withheld note renders, and no message — not even the bubble the server returned earlier — may still render beneath it", async () => {
    mockSendMessage
      .mockResolvedValueOnce(persistedRow("Thank you!"))
      .mockResolvedValueOnce(refusal403("access_revoked", REVOKED_WITHHELD));
    await openThread();
    fireEvent.changeText(input(), "Thank you!");
    await pressSend();
    expect(await screen.findByText("Thank you!")).toBeTruthy();

    // The seat then ends WITHOUT a trustworthy cutoff: every later read
    // returns no history and `historyWithheld`.
    mockListConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [convo(REVOKED_WITHHELD)] }));
    mockListThread.mockImplementation(() => Promise.resolve({ status: "success", data: { messages: [], access: REVOKED_WITHHELD } }));
    fireEvent.changeText(input(), "One more thing.");
    await pressSend();

    expect(await screen.findByTestId("messages-banner-revoked")).toBeTruthy();
    expect(screen.getByText(rx(S.revokedTitle))).toBeTruthy();
    expect(input().props.editable).toBe(false);
    expect(input().props.value).toBe("One more thing.");
    const note = await screen.findByTestId("messages-history-withheld");
    expect(note).toBeTruthy();
    expect(screen.getByText(S.historyWithheldTitle)).toBeTruthy();
    expect(screen.queryByTestId("messages-history-cutoff")).toBeNull();
    expect(mockSendMessage).toHaveBeenCalledTimes(2);
    // The note says "its history isn't shown": the earlier 201 bubble and the
    // pre-end history must not still be rendered as messages beneath it.
    expect(screen.queryByText("Mia read aloud for ten minutes today.")).toBeNull();
    expect(screen.queryByText("Thank you!")).toBeNull();
  });
});
