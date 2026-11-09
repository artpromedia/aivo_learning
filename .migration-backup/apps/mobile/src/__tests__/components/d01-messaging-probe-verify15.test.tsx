/**
 * D01 §2 verifier round-15 probe on the REAL native `Messages` screen (contract C02).
 *
 *  W-AC1. A held PAUSE whose own re-reads land, in ONE render, the row
 *         CURRENT (a new list payload) beside a read that says PENDING; the
 *         disagreeing row's thread re-read lands CURRENT — both newest
 *         statements say current, so the screen must not keep the pending
 *         banner and a closed input.
 *  W-AC2. Control (non-coeval): the read lands PENDING first, then the list
 *         lands CURRENT — the lift fires.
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
const PENDING_LATER = access("pending", "access_pending", { visibleThrough: CUTOFF });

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
type Deferred = { resolve: (v: unknown) => void };
function deferred(): { promise: Promise<unknown>; d: Deferred } {
  const d: Deferred = { resolve: () => undefined };
  const promise = new Promise<unknown>((res) => { d.resolve = res; });
  return { promise, d };
}

async function openAndRefuseDeferred(code: string, body: Record<string, unknown>) {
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
  const list = deferred();
  const read = deferred();
  mockListConversations.mockImplementationOnce(() => list.promise);
  mockListThread.mockImplementationOnce(() => read.promise);
  await act(async () => {
    fireEvent.press(screen.getByText(SEND_LABEL));
  });
  await tick();
  expect(mockSendMessage).toHaveBeenCalledTimes(1);
  expect(await screen.findByTestId(`messages-banner-${body.state === "suspended" ? "paused" : "pending"}`)).toBeTruthy();
  expect(input().props.editable).toBe(false);
  return { list: list.d, read: read.d };
}

describe("native Messages — verifier round-15: the transient replacement beside a CURRENT row", () => {
  it("W-AC1. a held PAUSE whose re-reads land, in one render, the row CURRENT beside a read that says PENDING; the disagreeing row's thread re-read lands CURRENT — both newest statements say current, so the input must reopen with the draft", async () => {
    const reReads = await openAndRefuseDeferred("access_suspended", PAUSED);
    const threadReadsBefore = mockListThread.mock.calls.length;
    await act(async () => {
      reReads.list.resolve({ status: "success", data: [convo(CURRENT)] });
      reReads.read.resolve(thread(HISTORY, PENDING_LATER));
    });
    await tick();
    await tick();
    await tick();
    expect(mockListThread.mock.calls.length).toBe(threadReadsBefore + 1);
    const pending = screen.queryByTestId("messages-banner-pending");
    const paused = screen.queryByTestId("messages-banner-paused");
    // eslint-disable-next-line no-console
    console.info(`[W-AC1] row=current, newest read=current, held=paused→replaced by the pending read → banner: ${pending ? "pending" : paused ? "paused" : "none"}; editable=${input().props.editable}`);
    await tick();
    expect(screen.queryByTestId("messages-banner-pending")).toBeNull();
    expect(screen.queryByTestId("messages-banner-paused")).toBeNull();
    expect(input().props.editable).toBe(true);
    expect(input().props.value).toBe("Hi there");
    expect(mockSendMessage).toHaveBeenCalledTimes(1);
  });

  it("W-AC2. control (non-coeval): the read lands PENDING first (replacement), then the list lands CURRENT — the lift fires", async () => {
    const reReads = await openAndRefuseDeferred("access_suspended", PAUSED);
    await act(async () => {
      reReads.read.resolve(thread(HISTORY, PENDING_LATER));
    });
    await tick();
    expect(await screen.findByTestId("messages-banner-pending")).toBeTruthy();
    expect(input().props.editable).toBe(false);
    await act(async () => {
      reReads.list.resolve({ status: "success", data: [convo(CURRENT)] });
    });
    await tick();
    await tick();
    await tick();
    expect(screen.queryByTestId("messages-banner-pending")).toBeNull();
    expect(screen.queryByTestId("messages-banner-paused")).toBeNull();
    expect(input().props.editable).toBe(true);
    expect(input().props.value).toBe("Hi there");
    expect(mockSendMessage).toHaveBeenCalledTimes(1);
  });
});
