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
    // fix-10 / verifier round-9 F1: the alert and the closed input's hint built
    // from it make no promise about reading a history the note says is not shown.
    expect(screen.getByTestId("messages-banner-revoked")).toHaveTextContent(rx(S.revokedBodyWithheld));
    expect(screen.queryByText(S.revokedBody)).toBeNull();
    expect(input().props.accessibilityHint).toBe(`${S.revokedTitle}. ${S.revokedBodyWithheld}`);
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
    // fix-10 / verifier round-9 F2: beside a CLOSED composer the stale note asks
    // for the refresh alone — never "before replying".
    expect(screen.getByTestId("messages-history-stale")).toHaveTextContent(rx(S.staleBodyClosed));
    expect(screen.queryByText(S.staleBody)).toBeNull();
    expect(input().props.accessibilityHint).toBe(`${S.expiredTitle}. ${S.expiredBodyWithheld}`);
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

/* ------------------------------------------------------------------------- */
/* Fix round 10 — verifier round-9 F1 / F2: the WORDS around a withheld       */
/* history make no promise the screen does not keep                          */
/* ------------------------------------------------------------------------- */

const PENDING_WITHHELD = access("pending", "access_pending", { historyWithheld: true });
const PROMISES_READABLE_HISTORY = /you can (still )?read/i;

async function openWithheldThread(a: Record<string, unknown>) {
  mockListConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [convo(a)] }));
  mockListThread.mockImplementation(() => Promise.resolve(thread([], a)));
  render(
    <LocaleProvider>
      <Messages />
    </LocaleProvider>,
  );
  fireEvent.press(await screen.findByText("Ms. Rivera"));
  await screen.findByTestId("messages-history-withheld");
}

describe("native Messages — withheld-aware copy: the access banner, the closed input's hint and the withheld note (fix-10 / verifier round-9 F1, F2)", () => {
  it("REGRESSION (verify-9 probe W-V1 twin): a PAUSE with no stamp — the paused banner and the hint drop the promise; the note says the access was paused, never that it ended", async () => {
    await openWithheldThread(SUSPENDED_WITHHELD);
    expect(await screen.findByTestId("messages-banner-paused")).toBeTruthy();
    expect(screen.getByTestId("messages-banner-paused")).toHaveTextContent(rx(S.pausedBodyWithheld));
    expect(screen.queryByText(S.pausedBody)).toBeNull();
    expect(input().props.editable).toBe(false);
    expect(input().props.placeholder).toBe(S.composerOff);
    const hint: string = input().props.accessibilityHint ?? "";
    expect(hint).toBe(`${S.pausedTitle}. ${S.pausedBodyWithheld}`);
    expect(hint).not.toMatch(PROMISES_READABLE_HISTORY);
    const note = screen.getByTestId("messages-history-withheld");
    expect(note).toHaveTextContent(rx(S.historyWithheldBodyPaused));
    expect(screen.queryByText(S.historyWithheldBody)).toBeNull();
    expect(note).not.toHaveTextContent(/\bended\b/i);
    expect(screen.queryByTestId("messages-history-cutoff")).toBeNull();
    expect(screen.getByTestId("messages-about")).toHaveTextContent(rx(enMessages.parent.messages.about.replace("{child}", "Mia")));
    expect(mockSendMessage).not.toHaveBeenCalled();
  });

  it("a waiting invitation with no stamp: pending banner and hint without the promise; the note names the invitation, never an end or a pause", async () => {
    await openWithheldThread(PENDING_WITHHELD);
    expect(await screen.findByTestId("messages-banner-pending")).toBeTruthy();
    expect(screen.getByTestId("messages-banner-pending")).toHaveTextContent(rx(S.pendingBodyWithheld));
    expect(screen.queryByText(S.pendingBody)).toBeNull();
    expect(input().props.editable).toBe(false);
    expect(input().props.accessibilityHint).toBe(`${S.pendingTitle}. ${S.pendingBodyWithheld}`);
    const note = screen.getByTestId("messages-history-withheld");
    expect(note).toHaveTextContent(rx(S.historyWithheldBodyPending));
    expect(screen.queryByText(S.historyWithheldBody)).toBeNull();
    expect(screen.queryByText(S.historyWithheldBodyPaused)).toBeNull();
    expect(note).not.toHaveTextContent(/\bended\b/i);
    expect(screen.queryByTestId("messages-history-cutoff")).toBeNull();
  });

  it("an untimed END (access_absent): expired alert and hint without the promise; the note says the access ended", async () => {
    await openWithheldThread(ABSENT_WITHHELD);
    expect(await screen.findByTestId("messages-banner-expired")).toBeTruthy();
    expect(screen.getByTestId("messages-banner-expired")).toHaveTextContent(rx(S.expiredBodyWithheld));
    expect(screen.queryByText(S.expiredBody)).toBeNull();
    expect(screen.queryByTestId("messages-banner-revoked")).toBeNull();
    expect(input().props.accessibilityHint).toBe(`${S.expiredTitle}. ${S.expiredBodyWithheld}`);
    expect(screen.getByTestId("messages-history-withheld")).toHaveTextContent(rx(S.historyWithheldBody));
    expect(screen.queryByText(S.historyWithheldBodyPaused)).toBeNull();
  });

  it("control — a BOUNDED end keeps the promise it can keep: the revoked body with 'you can still read', the cutoff line, the transcript, and the hint built from that body", async () => {
    const CUTOFF = "2026-09-20T09:30:00.000Z";
    const REVOKED = access("ended", "access_revoked", { endedAt: CUTOFF, visibleThrough: CUTOFF });
    mockListConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [convo(REVOKED)] }));
    mockListThread.mockImplementation(() => Promise.resolve(thread(HISTORY, REVOKED)));
    render(
      <LocaleProvider>
        <Messages />
      </LocaleProvider>,
    );
    fireEvent.press(await screen.findByText("Ms. Rivera"));
    expect(await screen.findByTestId("messages-banner-revoked")).toBeTruthy();
    expect(screen.getByText(S.revokedBody)).toBeTruthy();
    expect(screen.getByText(S.revokedBody)).toHaveTextContent(PROMISES_READABLE_HISTORY);
    expect(input().props.accessibilityHint).toBe(`${S.revokedTitle}. ${S.revokedBody}`);
    expect(screen.queryByTestId("messages-history-withheld")).toBeNull();
    expect(await screen.findByTestId("messages-history-cutoff")).toBeTruthy();
    expect(screen.getByText("Mia read aloud for ten minutes today.")).toBeTruthy();
  });

  it("control — the stale note over an EDITABLE composer keeps 'before replying' (a 409's list re-read returns a stamped pause that disagrees with the held current read → one thread re-read, which fails; the held read decides, the box stays live)", async () => {
    const CUTOFF = "2026-09-20T09:30:00.000Z";
    const SUSPENDED_STAMPED = access("suspended", "access_suspended", { visibleThrough: CUTOFF });
    let listReads = 0;
    mockListConversations.mockImplementation(() => {
      listReads += 1;
      return Promise.resolve({ status: "success", data: [convo(listReads === 1 ? CURRENT : SUSPENDED_STAMPED)] });
    });
    let threadReads = 0;
    mockListThread.mockImplementation(() => {
      threadReads += 1;
      return Promise.resolve(threadReads === 1 ? thread(HISTORY, CURRENT) : READ_FAILED);
    });
    mockSendMessage.mockResolvedValueOnce({
      status: "error",
      error: { code: "SVC_409", message: "learner_mismatch", ref: "AIVO-SVC-409", details: { error: "learner_mismatch", threadLearnerId: "learner-theo" } },
    });
    await openThread();
    fireEvent.changeText(input(), "Thank you!");
    await pressSend();
    await waitFor(() => expect(threadReads).toBeGreaterThan(1));
    expect(await screen.findByTestId("messages-history-stale")).toBeTruthy();
    expect(input().props.editable).toBe(true);
    expect(input().props.value).toBe("Thank you!");
    expect(screen.getByTestId("messages-banner-mismatch")).toBeTruthy();
    expect(screen.getByTestId("messages-history-stale")).toHaveTextContent(rx(S.staleBody));
    expect(screen.queryByText(S.staleBodyClosed)).toBeNull();
  });
});

/* ------------------------------------------------------------------------- */
/* Fix round 11 — verifier round-10 F1: the closed input's hint (built from   */
/* the access banner) and the withheld note are picked from the SAME reason  */
/* ------------------------------------------------------------------------- */

/** The race on the Expo screen: slow first read; type + Send; the read lands mid-flight withheld. */
async function raceIntoWithheldRead(readAccess: Record<string, unknown>) {
  const read = holdOnce<unknown>();
  mockListThread.mockImplementationOnce(() => read.promise);
  const sendD = holdOnce<unknown>();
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
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
  expect(mockSendMessage).toHaveBeenCalledTimes(1);
  await act(async () => {
    read.resolve(thread([], readAccess));
  });
  await act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });
  return sendD;
}

describe("native Messages — the hint and the withheld note name ONE fact (fix-11 / verifier round-10 F1)", () => {
  it("REGRESSION (verify-10 probe W-X1 twin): a PAUSED-withheld read mid-flight answered by a 403 END (access_absent, withheld), re-reads failing — the expired hint sits over the END note, never the paused one", async () => {
    const sendD = await raceIntoWithheldRead(SUSPENDED_WITHHELD);
    expect(await screen.findByTestId("messages-banner-paused")).toBeTruthy();
    expect(screen.getByTestId("messages-history-withheld")).toHaveTextContent(rx(S.historyWithheldBodyPaused));
    mockListConversations.mockImplementationOnce(() => Promise.resolve(READ_FAILED));
    mockListThread.mockImplementationOnce(() => Promise.resolve(READ_FAILED));
    await act(async () => {
      sendD.resolve(refusal403("access_absent", ABSENT_WITHHELD));
    });
    expect(await screen.findByTestId("messages-banner-expired")).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId("messages-history-stale")).toBeTruthy());
    expect(screen.queryByTestId("messages-banner-paused")).toBeNull();
    expect(input().props.editable).toBe(false);
    expect(input().props.value).toBe("Hi there");
    expect(input().props.accessibilityHint).toBe(`${S.expiredTitle}. ${S.expiredBodyWithheld}`);
    expect(screen.getByTestId("messages-history-stale")).toHaveTextContent(rx(S.staleBodyClosed));
    expect(screen.queryByTestId("messages-history-cutoff")).toBeNull();
    const note = screen.getByTestId("messages-history-withheld");
    expect(note).toHaveTextContent(rx(S.historyWithheldBody));
    expect(note).not.toHaveTextContent(rx(S.historyWithheldBodyPaused));
    expect(screen.queryByText(S.historyWithheldBodyPending)).toBeNull();
  });

  it("the reverse race: an END-withheld read mid-flight (access_absent) answered by a 403 PAUSE (withheld) — the paused hint sits over the PAUSED note, nothing says ended", async () => {
    const sendD = await raceIntoWithheldRead(ABSENT_WITHHELD);
    expect(await screen.findByTestId("messages-banner-expired")).toBeTruthy();
    expect(screen.getByTestId("messages-history-withheld")).toHaveTextContent(rx(S.historyWithheldBody));
    mockListConversations.mockImplementationOnce(() => Promise.resolve(READ_FAILED));
    mockListThread.mockImplementationOnce(() => Promise.resolve(READ_FAILED));
    await act(async () => {
      sendD.resolve(refusal403("access_suspended", SUSPENDED_WITHHELD));
    });
    expect(await screen.findByTestId("messages-banner-paused")).toBeTruthy();
    expect(screen.queryByTestId("messages-banner-expired")).toBeNull();
    expect(input().props.editable).toBe(false);
    expect(input().props.value).toBe("Hi there");
    expect(input().props.accessibilityHint).toBe(`${S.pausedTitle}. ${S.pausedBodyWithheld}`);
    const note = screen.getByTestId("messages-history-withheld");
    expect(note).toHaveTextContent(rx(S.historyWithheldBodyPaused));
    expect(note).not.toHaveTextContent(rx(S.historyWithheldBody));
    expect(note).not.toHaveTextContent(/\bended\b/i);
    expect(screen.queryByTestId("messages-history-cutoff")).toBeNull();
  });

  it("control (verify-10 probe W-X2 twin): the race answered by a PAUSE agrees with the paused read — hint and note both paused", async () => {
    const sendD = await raceIntoWithheldRead(SUSPENDED_WITHHELD);
    mockListConversations.mockImplementationOnce(() => Promise.resolve(READ_FAILED));
    mockListThread.mockImplementationOnce(() => Promise.resolve(READ_FAILED));
    await act(async () => {
      sendD.resolve(refusal403("access_suspended", SUSPENDED_WITHHELD));
    });
    expect(await screen.findByTestId("messages-banner-paused")).toBeTruthy();
    expect(input().props.accessibilityHint).toBe(`${S.pausedTitle}. ${S.pausedBodyWithheld}`);
    const note = screen.getByTestId("messages-history-withheld");
    expect(note).toHaveTextContent(rx(S.historyWithheldBodyPaused));
    expect(note).not.toHaveTextContent(/\bended\b/i);
    expect(mockSendMessage).toHaveBeenCalledTimes(1);
  });
});

describe("native Messages — the withheld note under a not-permitted hint claims no end (fix-12 / verifier round-11 F1)", () => {
  it("REGRESSION (verify-11 probe W-Y1 twin): a PAUSED-withheld read mid-flight answered by 403 messaging_not_permitted (a CURRENT seat on the body), re-reads failing — the not-permitted hint sits over the NEUTRAL note: no end, no pause, no invitation", async () => {
    const sendD = await raceIntoWithheldRead(SUSPENDED_WITHHELD);
    expect(await screen.findByTestId("messages-banner-paused")).toBeTruthy();
    expect(screen.getByTestId("messages-history-withheld")).toHaveTextContent(rx(S.historyWithheldBodyPaused));
    mockListConversations.mockImplementationOnce(() => Promise.resolve(READ_FAILED));
    mockListThread.mockImplementationOnce(() => Promise.resolve(READ_FAILED));
    await act(async () => {
      sendD.resolve(refusal403("messaging_not_permitted", CURRENT));
    });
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
    expect(note).toHaveTextContent(rx(S.historyWithheldBodyUnconfirmed));
    expect(note).not.toHaveTextContent(rx(S.historyWithheldBody));
    expect(note).not.toHaveTextContent(rx(S.historyWithheldBodyPaused));
    expect(note).not.toHaveTextContent(rx(S.historyWithheldBodyPending));
    expect(note).not.toHaveTextContent(/\bended\b|\bpaused\b|\binvitation\b/i);
    expect(mockSendMessage).toHaveBeenCalledTimes(1);
  });

  it("control (verify-11 probe W-Y2 twin): the re-reads land current with the transcript — note gone, transcript shown, input still closed with the bounded hint, draft kept", async () => {
    const sendD = await raceIntoWithheldRead(SUSPENDED_WITHHELD);
    const list = holdOnce<unknown>();
    const read = holdOnce<unknown>();
    mockListConversations.mockImplementationOnce(() => list.promise);
    mockListThread.mockImplementationOnce(() => read.promise);
    await act(async () => {
      sendD.resolve(refusal403("messaging_not_permitted", CURRENT));
    });
    expect(await screen.findByTestId("messages-banner-notPermitted")).toBeTruthy();
    expect(screen.getByTestId("messages-history-withheld")).toHaveTextContent(rx(S.historyWithheldBodyUnconfirmed));
    await act(async () => {
      list.resolve({ status: "success", data: [convo(CURRENT)] });
      read.resolve(thread(HISTORY, CURRENT));
    });
    expect(await screen.findByText("Mia read aloud for ten minutes today.")).toBeTruthy();
    expect(screen.queryByTestId("messages-history-withheld")).toBeNull();
    expect(screen.queryByTestId("messages-history-cutoff")).toBeNull();
    expect(input().props.editable).toBe(false);
    expect(input().props.value).toBe("Hi there");
    expect(input().props.accessibilityHint).toBe(`${S.notPermittedTitle}. ${S.notPermittedBody}`);
    expect(mockSendMessage).toHaveBeenCalledTimes(1);
  });
});

/* ------------------------------------------------------------------------- */
/* Fix round 13 — verifier round-12 F1: a transient / not-permitted refusal  */
/* is SUPERSEDED by a later server statement that the seat ENDED             */
/* ------------------------------------------------------------------------- */

const PAUSED_SINCE = "2026-09-21T10:00:00.000Z";
const END_AT = "2026-09-21T11:30:00.000Z";
const PAUSED_STAMPED = access("suspended", "access_suspended", { visibleThrough: PAUSED_SINCE });
const PENDING_STAMPED = access("pending", "access_pending", { visibleThrough: PAUSED_SINCE });
const REVOKED_LATER = access("ended", "access_revoked", { endedAt: END_AT, visibleThrough: END_AT });

async function openAndRefuse(code: string, body: Record<string, unknown>, reReads: { list: unknown; read: unknown }) {
  await openThread();
  fireEvent.changeText(input(), "Hi there");
  mockSendMessage.mockResolvedValueOnce(refusal403(code, body));
  mockListConversations.mockImplementationOnce(() => Promise.resolve(reReads.list));
  mockListThread.mockImplementationOnce(() => Promise.resolve(reReads.read));
  await pressSend();
  expect(mockSendMessage).toHaveBeenCalledTimes(1);
}

function expectRevokedEndStands() {
  expect(screen.getByTestId("messages-banner-revoked")).toBeTruthy();
  expect(screen.queryByTestId("messages-banner-paused")).toBeNull();
  expect(screen.queryByTestId("messages-banner-pending")).toBeNull();
  expect(screen.getByTestId("messages-banner-revoked").props.accessibilityRole).toBe("alert");
  expect(screen.getByTestId("messages-banner-revoked").props.accessibilityLiveRegion).toBe("assertive");
  expect(input().props.editable).toBe(false);
  expect(input().props.value).toBe("Hi there");
  expect(input().props.accessibilityHint).toBe(`${S.revokedTitle}. ${S.revokedBody}`);
  expect(screen.queryByText(/until it.s restored/i)).toBeNull();
  expect(screen.getByTestId("messages-history-cutoff")).toBeTruthy();
  expect(screen.queryByTestId("messages-history-withheld")).toBeNull();
  expect(mockSendMessage).toHaveBeenCalledTimes(1);
}

describe("native Messages — a later END supersedes a transient / not-permitted refusal (fix-13 / verifier round-12 F1)", () => {
  it("REGRESSION (verify-12 probe W-Z1 twin): 403 access_suspended, re-reads FAIL (stale note), Refresh lands the read ended/access_revoked — the revoked alert and hint replace the paused banner promising restoration", async () => {
    await openAndRefuse("access_suspended", PAUSED_STAMPED, { list: READ_FAILED, read: READ_FAILED });
    expect(await screen.findByTestId("messages-banner-paused")).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId("messages-history-stale")).toBeTruthy());
    expect(input().props.accessibilityHint).toBe(`${S.pausedTitle}. ${S.pausedBody}`);
    mockListThread.mockImplementation(() => Promise.resolve(thread(HISTORY, REVOKED_LATER)));
    mockListConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [convo(REVOKED_LATER)] }));
    await act(async () => {
      fireEvent.press(screen.getByText(S.refresh));
    });
    await waitFor(() => expect(screen.queryByTestId("messages-history-stale")).toBeNull());
    expectRevokedEndStands();
    // The cutoff line prints the END's own instant, never the pause's stamp (en-US, UTC).
    expect(screen.getByTestId("messages-history-cutoff")).toHaveTextContent(/11:30/);
    expect(screen.getByTestId("messages-history-cutoff")).not.toHaveTextContent(/10:00/);
  });

  it("REGRESSION (verify-12 probe W-Z2 twin): the refusal's own re-reads (row and read) land ended/access_revoked — the END decides; and a PENDING refusal whose re-reads land an ABSENCE (Z3 twin) renders the expired hint over the END note, never the invitation copy", async () => {
    await openAndRefuse("access_suspended", PAUSED_STAMPED, {
      list: { status: "success", data: [convo(REVOKED_LATER)] },
      read: thread(HISTORY, REVOKED_LATER),
    });
    await waitFor(() => expect(screen.getByTestId("messages-history-cutoff")).toBeTruthy());
    expectRevokedEndStands();
    screen.unmount();
    jest.clearAllMocks();
    mockListConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [convo(CURRENT)] }));
    mockListThread.mockImplementation(() => Promise.resolve(thread(HISTORY, CURRENT)));
    mockListLearnersForParent.mockResolvedValue({ status: "success", data: [{ id: MIA, firstName: "Mia", lastName: "Chen" }] });
    await openAndRefuse("access_pending", PENDING_STAMPED, {
      list: { status: "success", data: [convo(ABSENT_WITHHELD)] },
      read: thread([], ABSENT_WITHHELD),
    });
    expect(await screen.findByTestId("messages-banner-expired")).toBeTruthy();
    expect(screen.queryByTestId("messages-banner-pending")).toBeNull();
    expect(input().props.editable).toBe(false);
    expect(input().props.value).toBe("Hi there");
    expect(input().props.accessibilityHint).toBe(`${S.expiredTitle}. ${S.expiredBodyWithheld}`);
    expect(screen.queryByText(/until it is\b/i)).toBeNull();
    const note = screen.getByTestId("messages-history-withheld");
    expect(note).toHaveTextContent(rx(S.historyWithheldBody));
    expect(note).not.toHaveTextContent(rx(S.historyWithheldBodyPending));
    expect(note).not.toHaveTextContent(/invitation/i);
    expect(screen.queryByTestId("messages-history-cutoff")).toBeNull();
    expect(screen.queryByText("Mia read aloud for ten minutes today.")).toBeNull();
    expect(mockSendMessage).toHaveBeenCalledTimes(1);
  });
});

// ── fix-14 (verifier round-13 F2) ────────────────────────────────────────────
const PAUSED_LATER = access("suspended", "access_suspended", { visibleThrough: END_AT });
const PENDING_LATER = access("pending", "access_pending", { visibleThrough: END_AT });

describe("native Messages — the newest TRANSIENT statement replaces a held transient refusal (fix-14 / verifier round-13 F2)", () => {
  it("REGRESSION (verify-13 probe W-AA1 twin): 403 access_pending, re-reads FAIL (stale note), Refresh lands row + read suspended — the paused banner and hint replace the pending ones, the cutoff is the pause's own", async () => {
    await openAndRefuse("access_pending", PENDING_STAMPED, { list: READ_FAILED, read: READ_FAILED });
    expect(await screen.findByTestId("messages-banner-pending")).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId("messages-history-stale")).toBeTruthy());
    expect(input().props.accessibilityHint).toBe(`${S.pendingTitle}. ${S.pendingBody}`);
    expect(screen.getByTestId("messages-history-cutoff")).toHaveTextContent(/10:00/);
    mockListThread.mockImplementation(() => Promise.resolve(thread(HISTORY, PAUSED_LATER)));
    mockListConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [convo(PAUSED_LATER)] }));
    await act(async () => {
      fireEvent.press(screen.getByText(S.refresh));
    });
    await waitFor(() => expect(screen.queryByTestId("messages-history-stale")).toBeNull());
    expect(screen.getByTestId("messages-banner-paused")).toBeTruthy();
    expect(screen.queryByTestId("messages-banner-pending")).toBeNull();
    expect(screen.queryByTestId("messages-banner-revoked")).toBeNull();
    expect(screen.getByTestId("messages-banner-paused").props.accessibilityLiveRegion).toBe("polite");
    expect(input().props.editable).toBe(false);
    expect(input().props.value).toBe("Hi there");
    expect(input().props.accessibilityHint).toBe(`${S.pausedTitle}. ${S.pausedBody}`);
    expect(screen.queryByText(rx(S.pendingBody))).toBeNull();
    expect(screen.getByTestId("messages-history-cutoff")).toHaveTextContent(/11:30/);
    expect(screen.getByTestId("messages-history-cutoff")).not.toHaveTextContent(/10:00/);
    expect(screen.queryByTestId("messages-history-withheld")).toBeNull();
    expect(mockSendMessage).toHaveBeenCalledTimes(1);
  });

  it("the other direction: a PAUSED refusal whose own re-reads (row and read) land pending renders the pending banner and hint with the pending statement's stamp; an END beside a pending row still wins", async () => {
    await openAndRefuse("access_suspended", PAUSED_STAMPED, {
      list: { status: "success", data: [convo(PENDING_LATER)] },
      read: thread(HISTORY, PENDING_LATER),
    });
    expect(await screen.findByTestId("messages-banner-pending")).toBeTruthy();
    expect(screen.queryByTestId("messages-banner-paused")).toBeNull();
    expect(input().props.editable).toBe(false);
    expect(input().props.value).toBe("Hi there");
    expect(input().props.accessibilityHint).toBe(`${S.pendingTitle}. ${S.pendingBody}`);
    expect(screen.queryByText(rx(S.pausedBody))).toBeNull();
    expect(screen.getByTestId("messages-history-cutoff")).toHaveTextContent(/11:30/);
    expect(screen.getByTestId("messages-history-cutoff")).not.toHaveTextContent(/10:00/);
    expect(mockSendMessage).toHaveBeenCalledTimes(1);
    screen.unmount();
    jest.clearAllMocks();
    mockListConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [convo(CURRENT)] }));
    mockListThread.mockImplementation(() => Promise.resolve(thread(HISTORY, CURRENT)));
    mockListLearnersForParent.mockResolvedValue({ status: "success", data: [{ id: MIA, firstName: "Mia", lastName: "Chen" }] });
    await openAndRefuse("access_suspended", PAUSED_STAMPED, {
      list: { status: "success", data: [convo(PENDING_LATER)] },
      read: thread(HISTORY, REVOKED_LATER),
    });
    expect(await screen.findByTestId("messages-banner-revoked")).toBeTruthy();
    expect(screen.queryByTestId("messages-banner-pending")).toBeNull();
    expect(input().props.accessibilityHint).toBe(`${S.revokedTitle}. ${S.revokedBody}`);
  });

  it("control: the SAME pause again replaces nothing (the refusal keeps its own stamp), and a held messaging_not_permitted is NOT replaced by a later paused row (declared) — closed, draft kept", async () => {
    await openAndRefuse("access_suspended", PAUSED_STAMPED, {
      list: { status: "success", data: [convo(PAUSED_STAMPED)] },
      read: thread(HISTORY, PAUSED_STAMPED),
    });
    expect(await screen.findByTestId("messages-banner-paused")).toBeTruthy();
    expect(screen.getByTestId("messages-history-cutoff")).toHaveTextContent(/10:00/);
    expect(input().props.accessibilityHint).toBe(`${S.pausedTitle}. ${S.pausedBody}`);
    screen.unmount();
    jest.clearAllMocks();
    mockListConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [convo(CURRENT)] }));
    mockListThread.mockImplementation(() => Promise.resolve(thread(HISTORY, CURRENT)));
    mockListLearnersForParent.mockResolvedValue({ status: "success", data: [{ id: MIA, firstName: "Mia", lastName: "Chen" }] });
    await openAndRefuse("messaging_not_permitted", CURRENT, { list: READ_FAILED, read: READ_FAILED });
    expect(await screen.findByTestId("messages-banner-notPermitted")).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId("messages-history-stale")).toBeTruthy());
    mockListThread.mockImplementation(() => Promise.resolve(thread(HISTORY, PAUSED_LATER)));
    mockListConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [convo(PAUSED_LATER)] }));
    await act(async () => {
      fireEvent.press(screen.getByText(S.refresh));
    });
    await waitFor(() => expect(screen.queryByTestId("messages-history-stale")).toBeNull());
    expect(screen.getByTestId("messages-banner-notPermitted")).toBeTruthy();
    expect(screen.queryByTestId("messages-banner-paused")).toBeNull();
    expect(input().props.editable).toBe(false);
    expect(input().props.value).toBe("Hi there");
    expect(mockSendMessage).toHaveBeenCalledTimes(1);
  });
});

// ── fix-15 (verifier round-14 F1) ────────────────────────────────────────────
describe("native Messages — a later ROW of the other transient kind beside a later read that says current follows the row (fix-15 / verifier round-14 F1)", () => {
  it("REGRESSION (verify-14 AB4 twin on the Expo screen): 403 access_suspended, the re-reads land the row PENDING beside a CURRENT read — the pending banner (polite) and hint replace the paused ones, the cutoff is the pending statement's own; one thread re-read; closed, draft kept", async () => {
    await openAndRefuse("access_suspended", PAUSED_STAMPED, {
      list: { status: "success", data: [convo(PENDING_LATER)] },
      read: thread(HISTORY, CURRENT),
    });
    expect(await screen.findByTestId("messages-banner-pending")).toBeTruthy();
    expect(screen.queryByTestId("messages-banner-paused")).toBeNull();
    expect(screen.queryByTestId("messages-banner-revoked")).toBeNull();
    expect(screen.getByTestId("messages-banner-pending").props.accessibilityLiveRegion).toBe("polite");
    expect(input().props.editable).toBe(false);
    expect(input().props.value).toBe("Hi there");
    expect(input().props.accessibilityHint).toBe(`${S.pendingTitle}. ${S.pendingBody}`);
    expect(screen.queryByText(rx(S.pausedBody))).toBeNull();
    expect(screen.getByTestId("messages-history-cutoff")).toHaveTextContent(/11:30/);
    expect(screen.getByTestId("messages-history-cutoff")).not.toHaveTextContent(/10:00/);
    expect(screen.queryByTestId("messages-history-withheld")).toBeNull();
    // The row disagreed with the read, so the thread was re-read once (it lands current again) and nothing loops.
    const threadReads = mockListThread.mock.calls.length;
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(mockListThread.mock.calls.length).toBe(threadReads);
    expect(screen.getByTestId("messages-banner-pending")).toBeTruthy();
    expect(mockSendMessage).toHaveBeenCalledTimes(1);
  });

  it("the mirror (pending refusal, row PAUSED beside a CURRENT read) follows the row; the SAME kind beside a current read replaces nothing (own stamp kept); an END on the row beside a current read still wins", async () => {
    await openAndRefuse("access_pending", PENDING_STAMPED, {
      list: { status: "success", data: [convo(PAUSED_LATER)] },
      read: thread(HISTORY, CURRENT),
    });
    expect(await screen.findByTestId("messages-banner-paused")).toBeTruthy();
    expect(screen.queryByTestId("messages-banner-pending")).toBeNull();
    expect(input().props.accessibilityHint).toBe(`${S.pausedTitle}. ${S.pausedBody}`);
    expect(screen.getByTestId("messages-history-cutoff")).toHaveTextContent(/11:30/);
    expect(input().props.editable).toBe(false);
    expect(input().props.value).toBe("Hi there");
    screen.unmount();
    jest.clearAllMocks();
    mockListConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [convo(CURRENT)] }));
    mockListThread.mockImplementation(() => Promise.resolve(thread(HISTORY, CURRENT)));
    mockListLearnersForParent.mockResolvedValue({ status: "success", data: [{ id: MIA, firstName: "Mia", lastName: "Chen" }] });
    await openAndRefuse("access_suspended", PAUSED_STAMPED, {
      list: { status: "success", data: [convo(PAUSED_LATER)] },
      read: thread(HISTORY, CURRENT),
    });
    expect(await screen.findByTestId("messages-banner-paused")).toBeTruthy();
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(screen.getByTestId("messages-banner-paused")).toBeTruthy();
    expect(screen.getByTestId("messages-history-cutoff")).toHaveTextContent(/10:00/);
    expect(screen.getByTestId("messages-history-cutoff")).not.toHaveTextContent(/11:30/);
    expect(input().props.editable).toBe(false);
    expect(input().props.value).toBe("Hi there");
    screen.unmount();
    jest.clearAllMocks();
    mockListConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [convo(CURRENT)] }));
    mockListThread.mockImplementation(() => Promise.resolve(thread(HISTORY, CURRENT)));
    mockListLearnersForParent.mockResolvedValue({ status: "success", data: [{ id: MIA, firstName: "Mia", lastName: "Chen" }] });
    await openAndRefuse("access_suspended", PAUSED_STAMPED, {
      list: { status: "success", data: [convo(REVOKED_LATER)] },
      read: thread(HISTORY, CURRENT),
    });
    expect(await screen.findByTestId("messages-banner-revoked")).toBeTruthy();
    expect(screen.queryByTestId("messages-banner-paused")).toBeNull();
    expect(input().props.accessibilityHint).toBe(`${S.revokedTitle}. ${S.revokedBody}`);
    expect(input().props.editable).toBe(false);
    expect(input().props.value).toBe("Hi there");
    expect(mockSendMessage).toHaveBeenCalledTimes(1);
  });
});

// ── fix-16 (verifier round-15 F1) ────────────────────────────────────────────
describe("native Messages — a coeval CURRENT row beside a read of the other transient kind is the lift's, and the read path then decides (fix-16 / verifier round-15 F1)", () => {
  it("REGRESSION (verify-15 W-AC1 twin on the Expo screen): 403 access_suspended, the re-reads land in ONE render the row CURRENT beside a PENDING read — lifted; the input closes from the newer read (pending banner + hint, the read's stamp) with exactly ONE thread re-read; that re-read landing current reopens the input with the draft", async () => {
    await openThread();
    fireEvent.changeText(input(), "Hi there");
    mockSendMessage.mockResolvedValueOnce(refusal403("access_suspended", PAUSED_STAMPED));
    const list = holdOnce<unknown>();
    const read = holdOnce<unknown>();
    mockListConversations.mockImplementationOnce(() => list.promise);
    mockListThread.mockImplementationOnce(() => read.promise);
    await pressSend();
    expect(mockSendMessage).toHaveBeenCalledTimes(1);
    expect(await screen.findByTestId("messages-banner-paused")).toBeTruthy();
    expect(input().props.editable).toBe(false);
    const threadReadsBefore = mockListThread.mock.calls.length;
    const reconcile = holdOnce<unknown>();
    mockListThread.mockImplementationOnce(() => reconcile.promise);
    await act(async () => {
      list.resolve({ status: "success", data: [convo(CURRENT)] });
      read.resolve(thread(HISTORY, PENDING_LATER));
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(mockListThread.mock.calls.length).toBe(threadReadsBefore + 1);
    expect(screen.getByTestId("messages-banner-pending")).toBeTruthy();
    expect(screen.queryByTestId("messages-banner-paused")).toBeNull();
    expect(screen.getByTestId("messages-banner-pending").props.accessibilityLiveRegion).toBe("polite");
    expect(input().props.editable).toBe(false);
    expect(input().props.value).toBe("Hi there");
    expect(input().props.accessibilityHint).toBe(`${S.pendingTitle}. ${S.pendingBody}`);
    expect(screen.queryByText(rx(S.pausedBody))).toBeNull();
    expect(screen.getByTestId("messages-history-cutoff")).toHaveTextContent(/11:30/);
    expect(screen.getByTestId("messages-history-cutoff")).not.toHaveTextContent(/10:00/);
    expect(screen.queryByTestId("messages-history-withheld")).toBeNull();
    await act(async () => {
      reconcile.resolve(thread(HISTORY, CURRENT));
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(screen.queryByTestId("messages-banner-pending")).toBeNull();
    expect(screen.queryByTestId("messages-banner-paused")).toBeNull();
    expect(screen.queryByTestId("messages-history-cutoff")).toBeNull();
    expect(input().props.editable).toBe(true);
    expect(input().props.value).toBe("Hi there");
    expect(mockListThread.mock.calls.length).toBe(threadReadsBefore + 1);
    expect(mockSendMessage).toHaveBeenCalledTimes(1);
  });

  it("the mirror (pending refusal, row CURRENT beside a PAUSED read in one render): lifted, closed from the read (paused banner + hint) until its one re-read lands current; and the read ALONE landing pending over an unchanged row (list re-read FAILS) still replaces the pause, nothing lifts", async () => {
    await openThread();
    fireEvent.changeText(input(), "Hi there");
    mockSendMessage.mockResolvedValueOnce(refusal403("access_pending", PENDING_STAMPED));
    const list = holdOnce<unknown>();
    const read = holdOnce<unknown>();
    mockListConversations.mockImplementationOnce(() => list.promise);
    mockListThread.mockImplementationOnce(() => read.promise);
    await pressSend();
    expect(await screen.findByTestId("messages-banner-pending")).toBeTruthy();
    const threadReadsBefore = mockListThread.mock.calls.length;
    const reconcile = holdOnce<unknown>();
    mockListThread.mockImplementationOnce(() => reconcile.promise);
    await act(async () => {
      list.resolve({ status: "success", data: [convo(CURRENT)] });
      read.resolve(thread(HISTORY, PAUSED_LATER));
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(mockListThread.mock.calls.length).toBe(threadReadsBefore + 1);
    expect(screen.getByTestId("messages-banner-paused")).toBeTruthy();
    expect(screen.queryByTestId("messages-banner-pending")).toBeNull();
    expect(input().props.accessibilityHint).toBe(`${S.pausedTitle}. ${S.pausedBody}`);
    expect(screen.getByTestId("messages-history-cutoff")).toHaveTextContent(/11:30/);
    expect(input().props.editable).toBe(false);
    await act(async () => {
      reconcile.resolve(thread(HISTORY, CURRENT));
    });
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(screen.queryByTestId("messages-banner-paused")).toBeNull();
    expect(input().props.editable).toBe(true);
    expect(input().props.value).toBe("Hi there");
    expect(mockListThread.mock.calls.length).toBe(threadReadsBefore + 1);
    screen.unmount();
    jest.clearAllMocks();
    mockListConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [convo(CURRENT)] }));
    mockListThread.mockImplementation(() => Promise.resolve(thread(HISTORY, CURRENT)));
    mockListLearnersForParent.mockResolvedValue({ status: "success", data: [{ id: MIA, firstName: "Mia", lastName: "Chen" }] });
    await openAndRefuse("access_suspended", PAUSED_STAMPED, { list: READ_FAILED, read: thread(HISTORY, PENDING_LATER) });
    expect(await screen.findByTestId("messages-banner-pending")).toBeTruthy();
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
    expect(screen.getByTestId("messages-banner-pending")).toBeTruthy();
    expect(screen.queryByTestId("messages-banner-paused")).toBeNull();
    expect(input().props.editable).toBe(false);
    expect(input().props.value).toBe("Hi there");
    expect(mockSendMessage).toHaveBeenCalledTimes(1);
  });
});
