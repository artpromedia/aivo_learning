/**
 * D01 §2 verifier round-12 probe on the REAL native `Messages` screen (contract C02).
 *
 *  W-Z1. 403 access_suspended (bounded) → the refusal's re-reads FAIL (stale
 *        note with Refresh) → the school revokes → Refresh lands the thread
 *        read `ended / access_revoked`. Expected: `messages-banner-revoked`
 *        (assertive alert) and a hint that says the access was removed — not
 *        `messages-banner-paused` promising "until it's restored".
 *  W-Z2. The same refusal whose own re-reads land `ended / access_revoked`
 *        (list row AND read): the newer statement is an END.
 *  W-Z3. Control (expected green): 403 access_revoked with the same re-reads.
 */
import * as React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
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

const access = (state: string, reason: string | null, extra: Record<string, unknown> = {}) => ({
  state,
  reason,
  endedAt: null,
  visibleThrough: null,
  historyWithheld: false,
  ...extra,
});
const CURRENT = access("current", null);
const SINCE = "2026-09-21T10:00:00.000Z";
const CUTOFF = "2026-09-21T11:30:00.000Z";
const PAUSED = access("suspended", "access_suspended", { visibleThrough: SINCE });
const REVOKED = access("ended", "access_revoked", { endedAt: CUTOFF, visibleThrough: CUTOFF });

const convo = (a: Record<string, unknown>) => ({
  id: "t-mia",
  name: "Ms. Rivera",
  initials: "MR",
  avatarColor: "#6366f1",
  preview: "",
  lastAt: "2026-09-21T14:05:00.000Z",
  unread: 0,
  archived: false,
  learnerId: MIA,
  participants: [{ id: "u-rivera", displayName: "Ms. Rivera", role: "teacher", self: false }],
  access: a,
});
const HISTORY = [
  { id: "m-1", conversationId: "t-mia", authorId: "u-rivera", mine: false, body: "Mia read aloud for ten minutes today.", sentAt: "2026-09-21T13:00:00.000Z" },
];
const thread = (messages: unknown[], a: Record<string, unknown> | null) => ({ status: "success", data: { messages, access: a } });
const READ_FAILED = { status: "error", error: { code: "SVC_503", message: "comms request failed", ref: "AIVO-SVC-503" } };
const refusal403 = (error: string, a: Record<string, unknown>) => ({
  status: "error",
  error: { code: "SVC_403", message: error, ref: "AIVO-SVC-403", details: { error, access: a } },
});

beforeEach(() => {
  jest.clearAllMocks();
  mockListConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [convo(CURRENT)] }));
  mockListThread.mockImplementation(() => Promise.resolve(thread(HISTORY, CURRENT)));
  mockListLearnersForParent.mockResolvedValue({ status: "success", data: [{ id: MIA, firstName: "Mia", lastName: "Chen" }] });
});

const input = () => screen.getByPlaceholderText(/.+/);

async function tick() {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
}

async function openAndRefuse(code: string, body: Record<string, unknown>, reReads: { list: unknown; read: unknown }) {
  render(
    <LocaleProvider>
      <Messages />
    </LocaleProvider>,
  );
  fireEvent.press(await screen.findByText("Ms. Rivera"));
  await screen.findByPlaceholderText(/.+/);
  await screen.findByText("Mia read aloud for ten minutes today.");
  fireEvent.changeText(input(), "Hi there");
  mockSendMessage.mockResolvedValueOnce(refusal403(code, body));
  mockListConversations.mockImplementationOnce(() => Promise.resolve(reReads.list));
  mockListThread.mockImplementationOnce(() => Promise.resolve(reReads.read));
  await act(async () => {
    fireEvent.press(screen.getByText(SEND_LABEL));
  });
  await tick();
  expect(mockSendMessage).toHaveBeenCalledTimes(1);
}

function expectRevokedEnd() {
  expect(screen.getByTestId("messages-banner-revoked")).toBeTruthy();
  expect(screen.queryByTestId("messages-banner-paused")).toBeNull();
  expect(screen.getByTestId("messages-banner-revoked").props.accessibilityRole).toBe("alert");
  expect(input().props.editable).toBe(false);
  expect(input().props.value).toBe("Hi there");
  expect(input().props.accessibilityHint).toBe(`${S.revokedTitle}. ${S.revokedBody}`);
  expect(screen.getByTestId("messages-history-cutoff")).toBeTruthy();
  expect(screen.queryByText(/until it.s restored/i)).toBeNull();
}

describe("native Messages — verifier round-12: a transient refusal must yield to a LATER statement that the seat ENDED", () => {
  it("W-Z1. 403 access_suspended, re-reads FAIL, Refresh lands the read ended/access_revoked: the revoked alert and hint — never the paused banner promising restoration", async () => {
    await openAndRefuse("access_suspended", PAUSED, { list: READ_FAILED, read: READ_FAILED });
    expect(await screen.findByTestId("messages-banner-paused")).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId("messages-history-stale")).toBeTruthy());
    expect(input().props.accessibilityHint).toBe(`${S.pausedTitle}. ${S.pausedBody}`);
    // The school ends the relationship; the reader presses Refresh on the stale note.
    mockListThread.mockImplementation(() => Promise.resolve(thread(HISTORY, REVOKED)));
    mockListConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [convo(REVOKED)] }));
    await act(async () => {
      fireEvent.press(screen.getByText(S.refresh));
    });
    await tick();
    await waitFor(() => expect(screen.queryByTestId("messages-history-stale")).toBeNull());
    expectRevokedEnd();
  });

  it("W-Z2. 403 access_suspended whose own re-reads land ended/access_revoked (row and read): the END decides", async () => {
    await openAndRefuse("access_suspended", PAUSED, {
      list: { status: "success", data: [convo(REVOKED)] },
      read: thread(HISTORY, REVOKED),
    });
    await waitFor(() => expect(screen.getByTestId("messages-history-cutoff")).toBeTruthy());
    expectRevokedEnd();
  });

  it("W-Z3. control — 403 access_revoked whose re-reads land the same END: consistent", async () => {
    await openAndRefuse("access_revoked", REVOKED, {
      list: { status: "success", data: [convo(REVOKED)] },
      read: thread(HISTORY, REVOKED),
    });
    await waitFor(() => expect(screen.getByTestId("messages-history-cutoff")).toBeTruthy());
    expectRevokedEnd();
  });
});
