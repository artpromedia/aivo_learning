/**
 * D01 §2 verifier round-10 probe on the REAL native `Messages` screen (contract C02).
 *
 *  W-X1. A thread read that turns PAUSED-withheld while a send is in flight,
 *        answered by a 403 END (`access_absent`, always withheld), the refusal's
 *        re-reads FAILING (stale): the closed input's `accessibilityHint` is the
 *        expired explanation, so the withheld note beneath it must not say the
 *        access was PAUSED — a screen reader would be told both in one screen.
 *  W-X2. Control (expected green): the same race answered by a PAUSE — hint and
 *        note agree on "paused".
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
const ABSENT_WITHHELD = access("ended", "access_absent", { historyWithheld: true });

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

/** The race on the Expo screen: slow first read; type + Send; the read lands mid-flight paused-withheld. */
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

describe("native Messages — verifier round-10: the hint and the withheld note must be picked from the same server statement", () => {
  it("W-X1. paused-withheld read mid-flight + 403 END (access_absent, withheld), re-reads failing: the expired hint must not sit over a note saying the access was PAUSED", async () => {
    const sendD = await raceIntoPausedWithheld();
    mockListConversations.mockImplementationOnce(() => Promise.resolve(READ_FAILED));
    mockListThread.mockImplementationOnce(() => Promise.resolve(READ_FAILED));
    await act(async () => {
      sendD.resolve(refusal403("access_absent", ABSENT_WITHHELD));
    });
    await tick();
    expect(await screen.findByTestId("messages-banner-expired")).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId("messages-history-stale")).toBeTruthy());
    expect(screen.queryByTestId("messages-banner-paused")).toBeNull();
    expect(input().props.editable).toBe(false);
    expect(input().props.value).toBe("Hi there");
    expect(input().props.accessibilityHint).toBe(`${S.expiredTitle}. ${S.expiredBodyWithheld}`);
    expect(screen.getByTestId("messages-history-stale")).toHaveTextContent(rx(S.staleBodyClosed));
    expect(screen.queryByTestId("messages-history-cutoff")).toBeNull();
    const note = screen.getByTestId("messages-history-withheld");
    // Honesty: the hint says the access ENDED; the note may not say it was PAUSED in the same screen.
    expect(note).not.toHaveTextContent(rx(S.historyWithheldBodyPaused));
    expect(note).toHaveTextContent(rx(S.historyWithheldBody));
  });

  it("W-X2. control — the same race answered by a PAUSE (access_suspended, withheld): hint and note agree on 'paused'", async () => {
    const sendD = await raceIntoPausedWithheld();
    mockListConversations.mockImplementationOnce(() => Promise.resolve(READ_FAILED));
    mockListThread.mockImplementationOnce(() => Promise.resolve(READ_FAILED));
    await act(async () => {
      sendD.resolve(refusal403("access_suspended", PAUSED_WITHHELD));
    });
    await tick();
    expect(await screen.findByTestId("messages-banner-paused")).toBeTruthy();
    expect(screen.queryByTestId("messages-banner-expired")).toBeNull();
    expect(input().props.editable).toBe(false);
    expect(input().props.value).toBe("Hi there");
    expect(input().props.accessibilityHint).toBe(`${S.pausedTitle}. ${S.pausedBodyWithheld}`);
    const note = screen.getByTestId("messages-history-withheld");
    expect(note).toHaveTextContent(rx(S.historyWithheldBodyPaused));
    expect(note).not.toHaveTextContent(/\bended\b/i);
  });
});
