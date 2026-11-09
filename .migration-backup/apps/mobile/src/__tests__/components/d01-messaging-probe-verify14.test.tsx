/**
 * D01 §2 verifier round-14 probe on the REAL native `Messages` screen (contract C02).
 *
 *  W-AB1. A WITHHELD transient replacement: 403 access_pending (bounded) →
 *         the re-reads land `suspended` + historyWithheld → the paused banner
 *         (polite), the hint built from `pausedBodyWithheld`, the PAUSED note,
 *         NO bubble, NO cutoff, nothing pending.
 *  W-AB2. Double replacement: 403 access_pending → the list re-read lands
 *         `suspended` while the thread re-read FAILS (row alone replaces —
 *         paused banner + stale note) → the stale note's Refresh lands the
 *         thread read `ended / access_revoked` → the revoked alert replaces
 *         the pause (the re-recorded refs still let a later read supersede).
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
const PENDING = access("pending", "access_pending", { visibleThrough: SINCE });
const PAUSED_LATER = access("suspended", "access_suspended", { visibleThrough: CUTOFF });
const PAUSED_WITHHELD = access("suspended", "access_suspended", { historyWithheld: true });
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
const rx = (s: string) => new RegExp(s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));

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

describe("native Messages — verifier round-14: fix-14 from the angles the twins do not drive", () => {
  it("W-AB1. a WITHHELD transient replacement: paused banner (polite), hint from pausedBodyWithheld, the PAUSED note, no bubble, no cutoff, nothing pending", async () => {
    await openAndRefuse("access_pending", PENDING, {
      list: { status: "success", data: [convo(PAUSED_WITHHELD)] },
      read: thread([], PAUSED_WITHHELD),
    });
    expect(await screen.findByTestId("messages-banner-paused")).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId("messages-history-withheld")).toBeTruthy());
    expect(screen.queryByTestId("messages-banner-pending")).toBeNull();
    expect(screen.queryByTestId("messages-banner-revoked")).toBeNull();
    expect(screen.queryByTestId("messages-banner-expired")).toBeNull();
    expect(screen.getByTestId("messages-banner-paused").props.accessibilityLiveRegion).toBe("polite");
    expect(screen.getByTestId("messages-banner-paused")).toHaveTextContent(rx(S.pausedBodyWithheld));
    expect(screen.queryByText(rx(S.pausedBody))).toBeNull();
    expect(screen.queryByText(rx(S.pendingBody))).toBeNull();
    expect(screen.queryByText(rx(S.pendingBodyWithheld))).toBeNull();
    expect(screen.getByTestId("messages-history-withheld")).toHaveTextContent(rx(S.historyWithheldBodyPaused));
    expect(screen.queryByText(rx(S.historyWithheldBodyPending))).toBeNull();
    expect(screen.queryByText(rx(S.historyWithheldBody))).toBeNull();
    expect(screen.queryByText("Mia read aloud for ten minutes today.")).toBeNull();
    expect(screen.queryByTestId("messages-history-cutoff")).toBeNull();
    expect(input().props.editable).toBe(false);
    expect(input().props.value).toBe("Hi there");
    expect(input().props.accessibilityHint).toBe(`${S.pausedTitle}. ${S.pausedBodyWithheld}`);
    expect(mockSendMessage).toHaveBeenCalledTimes(1);
  });

  it("W-AB2. double replacement: pending → paused (list row alone, thread re-read failed) → the stale note's Refresh lands the read revoked → the revoked alert replaces the pause; the cutoff follows each statement", async () => {
    // The thread read FAILS for every re-read (the refusal's own and the one the disagreeing row triggers).
    render(
      <LocaleProvider>
        <Messages />
      </LocaleProvider>,
    );
    fireEvent.press(await screen.findByText("Ms. Rivera"));
    await screen.findByPlaceholderText(/.+/);
    await screen.findByText("Mia read aloud for ten minutes today.");
    fireEvent.changeText(input(), "Hi there");
    mockSendMessage.mockResolvedValueOnce(refusal403("access_pending", PENDING));
    mockListConversations.mockImplementationOnce(() => Promise.resolve({ status: "success", data: [convo(PAUSED_LATER)] }));
    mockListThread.mockImplementation(() => Promise.resolve(READ_FAILED));
    await act(async () => {
      fireEvent.press(screen.getByText(SEND_LABEL));
    });
    await tick();
    expect(mockSendMessage).toHaveBeenCalledTimes(1);
    expect(await screen.findByTestId("messages-banner-paused")).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId("messages-history-stale")).toBeTruthy());
    expect(screen.queryByTestId("messages-banner-pending")).toBeNull();
    expect(input().props.accessibilityHint).toBe(`${S.pausedTitle}. ${S.pausedBody}`);
    expect(screen.getByTestId("messages-history-cutoff")).toHaveTextContent(/11:30/);
    expect(screen.getByTestId("messages-history-cutoff")).not.toHaveTextContent(/10:00/);
    expect(input().props.editable).toBe(false);
    expect(input().props.value).toBe("Hi there");
    // The stale note's Refresh re-reads the THREAD: it lands ended / access_revoked — a recorded end supersedes.
    mockListThread.mockImplementation(() => Promise.resolve(thread(HISTORY, REVOKED)));
    await act(async () => {
      fireEvent.press(screen.getByText(S.refresh));
    });
    await tick();
    await waitFor(() => expect(screen.queryByTestId("messages-history-stale")).toBeNull());
    expect(screen.getByTestId("messages-banner-revoked")).toBeTruthy();
    expect(screen.queryByTestId("messages-banner-paused")).toBeNull();
    expect(screen.queryByTestId("messages-banner-pending")).toBeNull();
    expect(screen.getByTestId("messages-banner-revoked").props.accessibilityRole).toBe("alert");
    expect(screen.getByTestId("messages-banner-revoked").props.accessibilityLiveRegion).toBe("assertive");
    expect(input().props.editable).toBe(false);
    expect(input().props.value).toBe("Hi there");
    expect(input().props.accessibilityHint).toBe(`${S.revokedTitle}. ${S.revokedBody}`);
    expect(screen.getByTestId("messages-history-cutoff")).toHaveTextContent(/11:30/);
    expect(mockSendMessage).toHaveBeenCalledTimes(1);
  });
});
