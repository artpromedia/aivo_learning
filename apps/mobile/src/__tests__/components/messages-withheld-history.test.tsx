/**
 * D01 §2 fix-9 — a WITHHELD history renders no bubble on the REAL native
 * `Messages` screen (contract C02; verifier round-8 F1).
 *
 * C02 withholds the history entirely (`messages: []`, `historyWithheld: true`)
 * when no trustworthy cutoff exists — for an end and for a pause alike. The
 * withheld note says "its history isn't shown", so while the deciding
 * statement withholds, nothing this session holds may still render as a
 * message: not a row comms-svc returned on an earlier 201, not a transcript
 * held through a failed re-read. Nothing is thrown away, only not shown — a
 * withheld PAUSE that lifts brings the server's bounded transcript back.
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
const REVOKED_WITHHELD = access("ended", "access_revoked", { historyWithheld: true });
const SUSPENDED_WITHHELD = access("suspended", "access_suspended", { historyWithheld: true });
const ABSENT_WITHHELD = access("ended", "access_absent", { historyWithheld: true });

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
  participants: [{ id: "u-rivera", displayName: "Ms. Rivera", role: "teacher", self: false }],
  access: a,
});
const HISTORY = [
  { id: "m-1", conversationId: "t-mia", authorId: "u-rivera", mine: false, body: "Mia read aloud for ten minutes today.", sentAt: "2026-09-21T13:00:00.000Z" },
];
const PERSISTED = { id: "m-2", conversationId: "t-mia", authorId: "parent-1", mine: true, body: "Thank you!", sentAt: "2026-09-21T14:10:00.000Z" };
const thread = (messages: unknown[], a: Record<string, unknown> | null) => ({ status: "success", data: { messages, access: a } });
const READ_FAILED = { status: "error", error: { code: "SVC_503", message: "comms request failed", ref: "AIVO-SVC-503" } };
const refusal403 = (error: string, a: Record<string, unknown>) => ({
  status: "error",
  error: { code: "SVC_403", message: error, ref: "AIVO-SVC-403", details: { error, access: a } },
});
function holdOnce<T>() {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

beforeEach(() => {
  jest.clearAllMocks();
  mockListConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [convo(CURRENT)] }));
  mockListThread.mockImplementation(() => Promise.resolve(thread(HISTORY, CURRENT)));
  mockListLearnersForParent.mockResolvedValue({ status: "success", data: [{ id: MIA, firstName: "Mia", lastName: "Chen" }] });
});

const input = () => screen.getByPlaceholderText(/.+/);

async function openThread() {
  render(
    <LocaleProvider>
      <Messages />
    </LocaleProvider>,
  );
  fireEvent.press(await screen.findByText("Ms. Rivera"));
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

describe("native Messages — a withheld history renders NO bubble beneath the note (fix-9 / verifier round-8 F1)", () => {
  it("REGRESSION (verify-8 probe W1 twin): the row comms-svc returned on a 201 this session is not rendered once the deciding statement withholds — note present, composer closed with the revoked explanation, draft kept", async () => {
    mockSendMessage
      .mockResolvedValueOnce({ status: "success", data: PERSISTED })
      .mockResolvedValueOnce(refusal403("access_revoked", REVOKED_WITHHELD));
    await openThread();
    fireEvent.changeText(input(), "Thank you!");
    await pressSend();
    expect(await screen.findByText("Thank you!")).toBeTruthy();

    mockListConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [convo(REVOKED_WITHHELD)] }));
    mockListThread.mockImplementation(() => Promise.resolve(thread([], REVOKED_WITHHELD)));
    fireEvent.changeText(input(), "One more thing.");
    await pressSend();

    expect(await screen.findByTestId("messages-banner-revoked")).toBeTruthy();
    expect(screen.getByText(rx(S.revokedTitle))).toBeTruthy();
    expect(input().props.editable).toBe(false);
    expect(input().props.value).toBe("One more thing.");
    expect(await screen.findByTestId("messages-history-withheld")).toBeTruthy();
    expect(screen.getByText(S.historyWithheldBody)).toBeTruthy();
    expect(screen.queryByTestId("messages-history-cutoff")).toBeNull();
    expect(screen.queryByText("Thank you!")).toBeNull();
    expect(screen.queryByText("Mia read aloud for ten minutes today.")).toBeNull();
    expect(mockSendMessage).toHaveBeenCalledTimes(2);
    // The child stays explicit while nothing is shown.
    expect(screen.getByTestId("messages-about")).toHaveTextContent(rx(enMessages.parent.messages.about.replace("{child}", "Mia")));
  });

  it("a 403 whose body WITHHOLDS while the re-reads FAIL: the transcript held through the failure is not rendered under the note either (stale note still offered)", async () => {
    let listReads = 0;
    mockListConversations.mockImplementation(() => {
      listReads += 1;
      return Promise.resolve(listReads === 1 ? { status: "success", data: [convo(CURRENT)] } : READ_FAILED);
    });
    let threadReads = 0;
    mockListThread.mockImplementation(() => {
      threadReads += 1;
      return Promise.resolve(threadReads === 1 ? thread(HISTORY, CURRENT) : READ_FAILED);
    });
    mockSendMessage.mockResolvedValueOnce(refusal403("access_absent", ABSENT_WITHHELD));
    await openThread();
    fireEvent.changeText(input(), "Thank you!");
    await pressSend();
    await waitFor(() => expect(threadReads).toBeGreaterThan(1));

    expect(await screen.findByTestId("messages-banner-expired")).toBeTruthy();
    expect(input().props.editable).toBe(false);
    expect(input().props.value).toBe("Thank you!");
    expect(await screen.findByTestId("messages-history-withheld")).toBeTruthy();
    expect(screen.queryByTestId("messages-history-cutoff")).toBeNull();
    expect(await screen.findByTestId("messages-history-stale")).toBeTruthy();
    expect(screen.queryByText("Mia read aloud for ten minutes today.")).toBeNull();
    expect(screen.queryAllByText("Thank you!")).toHaveLength(0);
  });

  it("a withheld PAUSE that lifts: nothing was thrown away, only not shown — the later current read brings the transcript (incl. this session's 201 row, deduped) back with an editable composer", async () => {
    mockSendMessage
      .mockResolvedValueOnce({ status: "success", data: PERSISTED })
      .mockResolvedValueOnce(refusal403("access_suspended", SUSPENDED_WITHHELD));
    await openThread();
    fireEvent.changeText(input(), "Thank you!");
    await pressSend();
    expect(await screen.findByText("Thank you!")).toBeTruthy();

    // The refusal's own re-reads are held in flight: the 403 body decides meanwhile.
    const list = holdOnce<unknown>();
    const read = holdOnce<unknown>();
    mockListConversations.mockImplementationOnce(() => list.promise);
    mockListThread.mockImplementationOnce(() => read.promise);
    fireEvent.changeText(input(), "One more thing.");
    await pressSend();
    expect(await screen.findByTestId("messages-banner-paused")).toBeTruthy();
    expect(input().props.editable).toBe(false);
    expect(await screen.findByTestId("messages-history-withheld")).toBeTruthy();
    expect(screen.queryByTestId("messages-history-cutoff")).toBeNull();
    expect(screen.queryByText("Thank you!")).toBeNull();
    expect(screen.queryByText("Mia read aloud for ten minutes today.")).toBeNull();

    // The pause lifts: the list says current and the thread read returns the bounded history.
    await act(async () => {
      list.resolve({ status: "success", data: [convo(CURRENT)] });
      read.resolve(thread([...HISTORY, PERSISTED], CURRENT));
    });
    await waitFor(() => expect(input().props.editable).toBe(true));
    expect(input().props.value).toBe("One more thing.");
    expect(screen.queryByTestId("messages-banner-paused")).toBeNull();
    expect(screen.queryByTestId("messages-history-withheld")).toBeNull();
    expect(screen.getAllByText("Thank you!")).toHaveLength(1);
    expect(screen.getByText("Mia read aloud for ten minutes today.")).toBeTruthy();
    expect(mockSendMessage).toHaveBeenCalledTimes(2);
  });
});
