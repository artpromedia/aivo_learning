/**
 * D01 §2 verifier round-11 probe on the REAL native `Messages` screen (contract C02).
 *
 *  W-Y1. A thread read that turns PAUSED-withheld while a send is in flight,
 *        answered by `403 messaging_not_permitted` — whose body carries the
 *        CURRENT seat comms-svc proved at send time — with the refusal's
 *        re-reads FAILING (stale): the closed input's `accessibilityHint` says
 *        messaging isn't included in the reader's access (a current seat), so
 *        the withheld note beneath it must not say that access ENDED — a
 *        screen reader would be told a current seat and an ended one in one
 *        screen.
 *  W-Y2. Control (expected green): the re-reads land current with the
 *        transcript — note gone, history shown, input still not editable.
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
const rx = (s: string) => new RegExp(s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));

const access = (state: string, reason: string | null, extra: Record<string, unknown> = {}) => ({
  state,
  reason,
  endedAt: null,
  visibleThrough: null,
  historyWithheld: false,
  ...extra,
});
const CURRENT = access("current", null);
const PAUSED_WITHHELD = access("suspended", "access_suspended", { historyWithheld: true });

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
function deferred<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockListConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [convo(CURRENT)] }));
  mockListThread.mockImplementation(() => Promise.resolve(thread([], CURRENT)));
  mockListLearnersForParent.mockResolvedValue({ status: "success", data: [{ id: MIA, firstName: "Mia", lastName: "Chen" }] });
});

const input = () => screen.getByPlaceholderText(/.+/);

async function tick() {
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
}

async function raceIntoPausedWithheld() {
  const read = deferred<unknown>();
  mockListThread.mockImplementationOnce(() => read.promise);
  const sendD = deferred<unknown>();
  mockSendMessage.mockImplementationOnce(() => sendD.promise);
  render(
    <LocaleProvider>
      <Messages />
    </LocaleProvider>,
  );
  fireEvent.press(await screen.findByText("Ms. Rivera"));
  await screen.findByPlaceholderText(/.+/);
  fireEvent.changeText(input(), "Hi there");
  await act(async () => {
    fireEvent.press(screen.getByText(SEND_LABEL));
  });
  await tick();
  expect(mockSendMessage).toHaveBeenCalledTimes(1);
  await act(async () => {
    read.resolve(thread([], PAUSED_WITHHELD));
  });
  await tick();
  expect(await screen.findByTestId("messages-banner-paused")).toBeTruthy();
  expect(screen.getByTestId("messages-history-withheld")).toHaveTextContent(rx(S.historyWithheldBodyPaused));
  return sendD;
}

describe("native Messages — verifier round-11: the `notPermitted` arm of the withheld note must not claim an end", () => {
  it("W-Y1. paused-withheld read mid-flight + 403 messaging_not_permitted (CURRENT seat), re-reads failing: the hint names a current seat without the action — the note must not say the access ENDED", async () => {
    const sendD = await raceIntoPausedWithheld();
    mockListConversations.mockImplementationOnce(() => Promise.resolve(READ_FAILED));
    mockListThread.mockImplementationOnce(() => Promise.resolve(READ_FAILED));
    await act(async () => {
      sendD.resolve(refusal403("messaging_not_permitted", CURRENT));
    });
    await tick();
    expect(await screen.findByTestId("messages-banner-notPermitted")).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId("messages-history-stale")).toBeTruthy());
    expect(screen.queryByTestId("messages-banner-paused")).toBeNull();
    expect(input().props.editable).toBe(false);
    expect(input().props.value).toBe("Hi there");
    expect(input().props.accessibilityHint).toBe(`${S.notPermittedTitle}. ${S.notPermittedBodyWithheld}`);
    expect(screen.getByTestId("messages-history-stale")).toHaveTextContent(rx(S.staleBodyClosed));
    expect(screen.queryByTestId("messages-history-cutoff")).toBeNull();
    expect(screen.queryByText("Hi there")).toBeNull();
    const note = screen.getByTestId("messages-history-withheld");
    // Honesty: the hint says the seat is current (messaging not included); the note may not say the access ENDED.
    expect(note).not.toHaveTextContent(/\bended\b/i);
    expect(note).not.toHaveTextContent(rx(S.historyWithheldBody));
  });

  it("W-Y2. control — the re-reads land current with the transcript: note gone, history shown, input still closed with the bounded copy, draft kept", async () => {
    const sendD = await raceIntoPausedWithheld();
    const list = deferred<unknown>();
    const read = deferred<unknown>();
    mockListConversations.mockImplementationOnce(() => list.promise);
    mockListThread.mockImplementationOnce(() => read.promise);
    await act(async () => {
      sendD.resolve(refusal403("messaging_not_permitted", CURRENT));
    });
    await tick();
    expect(await screen.findByTestId("messages-banner-notPermitted")).toBeTruthy();
    await act(async () => {
      list.resolve({ status: "success", data: [convo(CURRENT)] });
      read.resolve(thread(HISTORY, CURRENT));
    });
    await tick();
    expect(await screen.findByText("Mia read aloud for ten minutes today.")).toBeTruthy();
    expect(screen.queryByTestId("messages-history-withheld")).toBeNull();
    expect(input().props.editable).toBe(false);
    expect(input().props.value).toBe("Hi there");
    expect(input().props.accessibilityHint).toBe(`${S.notPermittedTitle}. ${S.notPermittedBody}`);
    expect(mockSendMessage).toHaveBeenCalledTimes(1);
  });
});
