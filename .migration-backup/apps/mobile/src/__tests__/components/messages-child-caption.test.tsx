/**
 * D01 §2 fix-3 — on the REAL native `Messages` screen (contract C02):
 *
 *   F1 — the CURRENT CHILD stays explicit in every state: the thread's child
 *        is named from the reader's own roster (`useThreadLearners`: the
 *        parent's learners here; the class / caseload / granted learners for
 *        the other roles) under the subject and on every list row, with the
 *        truthful "not in your list" / "not about one child" captions when the
 *        roster cannot name the learner; the mismatch banner then names the
 *        child too;
 *   F2 — the thread READ's own `access` (kept by `listThread`) closes the
 *        composer when the seat ended between the list read and the open;
 *   F3 — a paused / pending block set by a 403 ends when a LATER list read
 *        returns the thread current (draft intact); an END never reopens;
 *   F4 — a held 409 draft over a row that has since ended renders BOTH
 *        banners, and the closed composer's hint is the access explanation.
 */
import * as React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import enMessages from "@messages/en.json";
import { formatDateTime } from "@/lib/time";

const mockRole = { value: "parent" };
jest.mock("@mobile/AppContext", () => ({
  useApp: () => ({ role: mockRole.value, scenario: "populated", setScreen: jest.fn() }),
  useSessionUserId: () => "user-1",
  useSessionTenantId: () => "tenant-1",
}));

const mockListConversations = jest.fn();
const mockListThread = jest.fn();
const mockSendMessage = jest.fn();
const mockListLearnersForParent = jest.fn();
const mockListStudentsForTeacher = jest.fn();
const mockListCaseload = jest.fn();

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
      listStudentsForTeacher: (...a: unknown[]) => mockListStudentsForTeacher(...a),
      listCaseload: (...a: unknown[]) => mockListCaseload(...a),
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
const about = (child: string) => M.about.replace("{child}", child);

const access = (state: "current" | "suspended" | "pending" | "ended", reason: string | null, extra: Record<string, unknown> = {}) => ({
  state,
  reason,
  endedAt: null,
  visibleThrough: null,
  historyWithheld: false,
  ...extra,
});
const CURRENT = access("current", null);
const REVOKED = access("ended", "access_revoked", { endedAt: CUTOFF, visibleThrough: CUTOFF });
const SUSPENDED = access("suspended", "access_suspended", { visibleThrough: CUTOFF });

const convo = (a: Record<string, unknown>, learnerId: string | null = MIA, id = "t-mia", name = "Ms. Rivera") => ({
  id,
  name,
  initials: "MR",
  avatarColor: "#6366f1",
  preview: "See you Thursday",
  lastAt: "2026-09-21T14:05:00.000Z",
  unread: 0,
  archived: false,
  learnerId,
  participants: [{ id: "u-rivera", displayName: "Ms. Rivera", role: "teacher", self: false }],
  access: a,
});

const HISTORY = [
  { id: "m-1", conversationId: "t-mia", authorId: "u-rivera", mine: false, body: "Mia read aloud for ten minutes today.", sentAt: "2026-09-21T13:00:00.000Z" },
];
const thread = (messages: unknown[], a: Record<string, unknown> | null = null) => ({ status: "success", data: { messages, access: a } });
const refusal403 = (error: string, a: Record<string, unknown> | null = null) => ({
  status: "error",
  error: { code: "SVC_403", message: error, ref: "AIVO-SVC-403", details: a ? { error, access: a } : { error } },
});
const MISMATCH = {
  status: "error",
  error: { code: "SVC_409", message: "learner_mismatch", ref: "AIVO-SVC-409", details: { error: "learner_mismatch", threadLearnerId: THEO } },
};

beforeEach(() => {
  jest.clearAllMocks();
  mockRole.value = "parent";
  mockListThread.mockResolvedValue(thread(HISTORY));
  mockListLearnersForParent.mockResolvedValue({ status: "success", data: [{ id: MIA, firstName: "Mia", lastName: "Chen" }] });
  mockListStudentsForTeacher.mockResolvedValue({ status: "success", data: [{ id: MIA, name: "Mia Chen" }] });
  mockListCaseload.mockResolvedValue({ status: "success", data: [] });
  mockSendMessage.mockResolvedValue({ status: "success", data: { id: "m-2", conversationId: "t-mia", authorId: "user-1", mine: true, body: "Thank you!", sentAt: "2026-09-21T14:10:00.000Z" } });
});

const rx = (s: string) => new RegExp(s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
const input = () => screen.getByPlaceholderText(/.+/);
const intents = () => mockSendMessage.mock.calls.map((c) => c[2]);

async function openThread(name = "Ms. Rivera") {
  render(<Messages />);
  fireEvent.press(await screen.findByText(name));
  await screen.findByText("Mia read aloud for ten minutes today.");
}
async function pressSend() {
  await act(async () => {
    fireEvent.press(screen.getByText(SEND_LABEL));
  });
}

describe("native Messages — the current child stays explicit (fix-3 / verifier F1)", () => {
  it("REGRESSION: a REVOKED thread names its child from the parent's own roster — on the list row and under the subject — while the composer is closed", async () => {
    mockListConversations.mockResolvedValue({ status: "success", data: [convo(REVOKED)] });
    render(<Messages />);
    const rowAbout = await screen.findByTestId("messages-row-about");
    expect(rowAbout).toHaveTextContent(about("Mia"));
    expect(mockListLearnersForParent).toHaveBeenCalledWith("user-1");
    expect(mockListStudentsForTeacher).not.toHaveBeenCalled();

    fireEvent.press(screen.getByText("Ms. Rivera"));
    await screen.findByText("Mia read aloud for ten minutes today.");
    expect(screen.getByTestId("messages-about")).toHaveTextContent(about("Mia"));
    expect(screen.getByTestId("messages-participants")).toBeTruthy();
    expect(screen.getByTestId("messages-banner-revoked")).toBeTruthy();
    expect(screen.getByPlaceholderText(S.composerOff).props.editable).toBe(false);
    // The caption is the roster's word, never the id.
    expect(screen.queryByText(rx(MIA))).toBeNull();
  });

  it("a learner the roster does not list is said to be exactly that; a thread about no one child says so — never a guessed name", async () => {
    mockListLearnersForParent.mockResolvedValue({ status: "success", data: [{ id: THEO, firstName: "Theo", lastName: "Chen" }] });
    mockListConversations.mockResolvedValue({
      status: "success",
      data: [convo(CURRENT), convo(CURRENT, null, "t-office", "Front office")],
    });
    render(<Messages />);
    const rows = await screen.findAllByTestId("messages-row-about");
    expect(rows[0]).toHaveTextContent(M.scope.unresolvedChild);
    expect(rows[1]).toHaveTextContent(M.scope.generalThread);
    fireEvent.press(screen.getByText("Ms. Rivera"));
    await screen.findByText("Mia read aloud for ten minutes today.");
    expect(screen.getByTestId("messages-about")).toHaveTextContent(M.scope.unresolvedChild);
    expect(screen.queryByText(rx("Theo"))).toBeNull();
  });

  it("a TEACHER names the child from the class roster (listStudentsForTeacher), and never reads the parent roster", async () => {
    mockRole.value = "teacher";
    mockListConversations.mockResolvedValue({ status: "success", data: [convo(CURRENT)] });
    await openThread();
    await waitFor(() => expect(screen.getByTestId("messages-about")).toHaveTextContent(about("Mia Chen")));
    expect(mockListStudentsForTeacher).toHaveBeenCalled();
    expect(mockListLearnersForParent).not.toHaveBeenCalled();
    expect(mockListCaseload).not.toHaveBeenCalled();
  });

  it("the 409 banner names the child the words were composed FOR, as the roster named them at send time; the unnamed copy only when it could not", async () => {
    mockListConversations.mockResolvedValue({ status: "success", data: [convo(CURRENT)] });
    mockSendMessage.mockResolvedValueOnce(MISMATCH);
    await openThread();
    fireEvent.changeText(input(), "Could we review the reading goal?");
    await pressSend();
    const banner = await screen.findByTestId("messages-banner-mismatch");
    expect(banner).toHaveTextContent(rx(S.mismatchBody.replace("{child}", "Mia")));
    expect(banner).toHaveTextContent(rx(S.mismatchNext.replace("{child}", "Mia")));
    expect(banner).not.toHaveTextContent(rx(S.mismatchBodyUnnamed));
    expect(input().props.editable).toBe(true);
    expect(intents()).toEqual([MIA]);
  });

  it("a 409 whose learner the roster cannot name falls back to the UNNAMED copy rather than an invented name", async () => {
    mockListLearnersForParent.mockResolvedValue({ status: "success", data: [] });
    mockListConversations.mockResolvedValue({ status: "success", data: [convo(CURRENT)] });
    mockSendMessage.mockResolvedValueOnce(MISMATCH);
    await openThread();
    fireEvent.changeText(input(), "Could we review the reading goal?");
    await pressSend();
    const banner = await screen.findByTestId("messages-banner-mismatch");
    expect(banner).toHaveTextContent(rx(S.mismatchBodyUnnamed));
    expect(banner).toHaveTextContent(rx(S.mismatchNextUnnamed));
    expect(banner).not.toHaveTextContent("{child}");
  });
});

describe("native Messages — the thread read's own `access` closes the composer (fix-3 / verifier F2)", () => {
  it("REGRESSION: list row CURRENT, thread read access REVOKED → alert banner, non-editable composer with the access hint, cutoff from the read, nothing sent", async () => {
    mockListConversations.mockResolvedValue({ status: "success", data: [convo(CURRENT)] });
    mockListThread.mockResolvedValue(thread(HISTORY, REVOKED));
    render(<Messages />);
    await screen.findByText("Ms. Rivera");
    // The row said current: no badge is invented for it.
    expect(screen.queryByTestId("messages-row-access")).toBeNull();
    fireEvent.press(screen.getByText("Ms. Rivera"));
    await screen.findByText("Mia read aloud for ten minutes today.");
    const banner = screen.getByTestId("messages-banner-revoked");
    expect(banner.props.accessibilityRole).toBe("alert");
    const field = screen.getByPlaceholderText(S.composerOff);
    expect(field.props.editable).toBe(false);
    expect(field.props.accessibilityHint).toContain(S.revokedTitle);
    expect(screen.getByTestId("messages-history-cutoff")).toHaveTextContent(rx(S.historyThrough.replace("{when}", formatDateTime(CUTOFF))));
    expect(screen.getByTestId("messages-about")).toHaveTextContent(about("Mia"));
    expect(mockSendMessage).not.toHaveBeenCalled();
  });

  it("control: a thread read with no `access` (older service) and a current row claims nothing", async () => {
    mockListConversations.mockResolvedValue({ status: "success", data: [convo(CURRENT)] });
    await openThread();
    expect(screen.queryByTestId(/messages-banner-/)).toBeNull();
    expect(input().props.editable).toBe(true);
    expect(screen.queryByTestId("messages-history-cutoff")).toBeNull();
  });
});

describe("native Messages — a lifted pause reopens the composer when a LATER list read says current (fix-3 / verifier F3)", () => {
  it("REGRESSION: 403 access_suspended, then the re-read returns the row CURRENT → paused banner and cutoff gone, composer editable with the draft, transcript re-read", async () => {
    // Every read yields fresh rows, as the transport's JSON parse does.
    mockListConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [convo(CURRENT)] }));
    mockSendMessage.mockResolvedValueOnce(refusal403("access_suspended", SUSPENDED));
    await openThread();
    const threadReads = mockListThread.mock.calls.length;
    fireEvent.changeText(input(), "Thank you!");
    await pressSend();
    await waitFor(() => expect(mockListConversations.mock.calls.length).toBeGreaterThan(1));
    await waitFor(() => expect(screen.queryByTestId("messages-banner-paused")).toBeNull());
    expect(screen.queryByTestId("messages-history-cutoff")).toBeNull();
    expect(screen.queryByTestId("messages-row-access")).toBeNull();
    const field = input();
    expect(field.props.editable).toBe(true);
    expect(field.props.accessibilityHint).toBeUndefined();
    expect(field.props.value).toBe("Thank you!");
    expect(mockListThread.mock.calls.length).toBeGreaterThan(threadReads);
    expect(screen.queryAllByText("Thank you!")).toHaveLength(0);
  });

  it("control: the re-read still says SUSPENDED → the pause stays", async () => {
    let reads = 0;
    mockListConversations.mockImplementation(() => {
      reads += 1;
      return Promise.resolve({ status: "success", data: [convo(reads === 1 ? CURRENT : SUSPENDED)] });
    });
    mockSendMessage.mockResolvedValueOnce(refusal403("access_suspended", SUSPENDED));
    await openThread();
    fireEvent.changeText(input(), "Thank you!");
    await pressSend();
    await waitFor(() => expect(reads).toBeGreaterThan(1));
    expect(screen.getByTestId("messages-banner-paused")).toBeTruthy();
    expect(screen.getByPlaceholderText(S.composerOff).props.editable).toBe(false);
    expect(screen.getByPlaceholderText(S.composerOff).props.value).toBe("Thank you!");
  });

  it("an END is immutable: 403 access_revoked stays closed although the re-read says current", async () => {
    mockListConversations.mockImplementation(() => Promise.resolve({ status: "success", data: [convo(CURRENT)] }));
    mockSendMessage.mockResolvedValueOnce(refusal403("access_revoked", REVOKED));
    await openThread();
    fireEvent.changeText(input(), "Thank you!");
    await pressSend();
    await waitFor(() => expect(mockListConversations.mock.calls.length).toBeGreaterThan(1));
    expect(screen.getByTestId("messages-banner-revoked")).toBeTruthy();
    expect(screen.getByPlaceholderText(S.composerOff).props.editable).toBe(false);
    expect(screen.getByTestId("messages-history-cutoff")).toBeTruthy();
  });
});

describe("native Messages — a held 409 draft over a row that has since ENDED shows both explanations (fix-3 / verifier F4)", () => {
  it("REGRESSION: 409 learner_mismatch, then the list re-read says the seat ended → the mismatch banner AND the revoked banner render; the closed composer's hint is the ACCESS copy, never 'clear the box'", async () => {
    let reads = 0;
    mockListConversations.mockImplementation(() => {
      reads += 1;
      return Promise.resolve({ status: "success", data: [convo(reads === 1 ? CURRENT : REVOKED)] });
    });
    mockSendMessage.mockResolvedValueOnce(MISMATCH);
    await openThread();
    fireEvent.changeText(input(), "Could we review the reading goal?");
    await pressSend();
    await screen.findByTestId("messages-banner-mismatch");
    await waitFor(() => expect(screen.getByTestId("messages-banner-revoked")).toBeTruthy());
    // Both facts, each with its own banner and role.
    expect(screen.getByTestId("messages-banner-mismatch").props.accessibilityRole).toBe("alert");
    expect(screen.getByTestId("messages-banner-revoked").props.accessibilityRole).toBe("alert");
    expect(screen.getByTestId("messages-banner-revoked")).toHaveTextContent(rx(S.revokedBody));
    const field = screen.getByPlaceholderText(S.composerOff);
    expect(field.props.editable).toBe(false);
    expect(field.props.accessibilityState).toEqual({ disabled: true });
    expect(field.props.accessibilityHint).toBe(`${S.revokedTitle}. ${S.revokedBody}`);
    expect(field.props.accessibilityHint).not.toContain(S.mismatchTitle);
    // The draft is still held; nothing was rendered as sent; the cutoff is stated from the row.
    expect(field.props.value).toBe("Could we review the reading goal?");
    expect(screen.queryAllByText("Could we review the reading goal?")).toHaveLength(0);
    expect(screen.getByTestId("messages-history-cutoff")).toBeTruthy();
    // The list was re-read after the 409 (as on web), which is how the ended row arrived.
    expect(reads).toBeGreaterThan(1);
  });
});
