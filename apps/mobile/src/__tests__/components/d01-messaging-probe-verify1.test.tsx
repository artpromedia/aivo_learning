/**
 * D01 §2 verification probe (round 1, verifier F1) — kept as a REGRESSION
 * after fix round 2: on the REAL native `Messages` screen, an access refusal
 * (`403 { error: access_revoked, access }`) must SURVIVE leaving the thread.
 *
 * Before fix-2 the 403 arm only set a local refusal: no list re-read, the
 * `access` object comms-svc puts on the 403 body was never read, and the row
 * captured at press time was what a re-opened thread rendered from — so the
 * cutoff was absent, the list showed no badge and the composer was live
 * again on re-open (0/3 on that tree). Now the screen re-reads the list after
 * the refusal (as the web inboxes do), renders the open thread from the
 * refreshed row, and decodes the 403 body's own `access` for the cutoff.
 *
 * Also asserted (verifier F4): the recipients are named on the thread, from
 * `Conversation.participants`, through the same line the web inboxes render.
 */
import * as React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import enMessages from "@messages/en.json";
import { formatDateTime } from "@/lib/time";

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
const P = enMessages.parent.messages.participants;
const SEND_LABEL = enMessages.mobile.pages.messages.send;
const BACK_LABEL = enMessages.mobile.pages.messages.title;
const CUTOFF = "2026-09-20T09:30:00.000Z";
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
const REVOKED = access("ended", "access_revoked", { endedAt: CUTOFF, visibleThrough: CUTOFF });

/** The members as the wire names them: the reader (`self`), a teacher, and one the service could not name. */
const PARTICIPANTS = [
  { id: "u-parent", displayName: "Pat Chen", role: "parent", self: true },
  { id: "u-rivera", displayName: "Ms. Rivera", role: "teacher", self: false },
  { id: "u-elsewhere", displayName: null, role: null, self: false },
];

const convo = (a: Record<string, unknown>, participants: unknown[] = []) => ({
  id: "t-mia",
  name: "Reading group",
  initials: "RG",
  avatarColor: "#6366f1",
  preview: "See you Thursday",
  lastAt: "2026-09-21T14:05:00.000Z",
  unread: 0,
  archived: false,
  learnerId: MIA,
  participants,
  access: a,
});

const HISTORY = [
  { id: "m-1", conversationId: "t-mia", authorId: "u-rivera", mine: false, body: "Mia read aloud for ten minutes today.", sentAt: "2026-09-21T13:00:00.000Z" },
];

/** `403 { error, access }` exactly as comms-svc answers a refused send (routes/messages.ts). */
const refusal403 = (error: string, accessWire: Record<string, unknown>) => ({
  status: "error",
  error: { code: "SVC_403", message: error, ref: "AIVO-SVC-403", details: { error, access: accessWire } },
});
const LIST_FAILED = { status: "error", error: { code: "SVC_503", message: "comms request failed", ref: "AIVO-SVC-503" } };

beforeEach(() => {
  jest.clearAllMocks();
  mockListThread.mockResolvedValue({ status: "success", data: { messages: HISTORY, access: null } });
  // The parent's own roster (`listLearnersForParent`), from which the thread's child is named.
  mockListLearnersForParent.mockResolvedValue({ status: "success", data: [{ id: MIA, firstName: "Mia", lastName: "Chen" }] });
  // First read: a current seat. Every later read: the seat as ENDED (what the
  // service answers once the end is recorded).
  let reads = 0;
  mockListConversations.mockImplementation(() => {
    reads += 1;
    return Promise.resolve({ status: "success", data: [convo(reads === 1 ? CURRENT : REVOKED)] });
  });
  mockSendMessage.mockResolvedValueOnce(refusal403("access_revoked", REVOKED));
});

const input = () => screen.getByPlaceholderText(/.+/);
/** RNTL text matchers are exact by default; the banner title carries a glyph, so match as a substring. */
const rx = (s: string) => new RegExp(s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));

async function openAndGetRefused() {
  render(<Messages />);
  fireEvent.press(await screen.findByText("Reading group"));
  await screen.findByText("Mia read aloud for ten minutes today.");
  fireEvent.changeText(input(), "Thank you!");
  await act(async () => {
    fireEvent.press(screen.getByText(SEND_LABEL));
  });
  await waitFor(() => expect(screen.getByTestId("messages-banner-revoked")).toBeTruthy());
  expect(screen.getByPlaceholderText(S.composerOff).props.editable).toBe(false);
}

describe("native Messages probe (verify-1 F1, now green) — an access refusal survives leaving the thread", () => {
  it("REGRESSION: after the 403 the frozen-history cutoff is stated (the 403 body carries access.visibleThrough)", async () => {
    await openAndGetRefused();
    expect(screen.queryByTestId("messages-history-cutoff")).toBeTruthy();
    expect(screen.getByTestId("messages-history-cutoff")).toHaveTextContent(
      rx(S.historyThrough.replace("{when}", formatDateTime(CUTOFF))),
    );
    // The draft is still in the box; nothing was rendered as sent.
    expect(screen.getByPlaceholderText(S.composerOff).props.value).toBe("Thank you!");
    expect(screen.queryAllByText("Thank you!")).toHaveLength(0);
  });

  it("REGRESSION: back to the list → the row says access ended (the list is re-read after a refusal, as on web)", async () => {
    await openAndGetRefused();
    fireEvent.press(screen.getByText(BACK_LABEL));
    await screen.findByText("Reading group");
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });
    expect(mockListConversations.mock.calls.length).toBeGreaterThan(1);
    expect(screen.queryByTestId("messages-row-access")).toBeTruthy();
    expect(screen.getByTestId("messages-row-access")).toHaveTextContent(rx(S.rowEnded));
  });

  it("REGRESSION: back → re-open: the ended state has not evaporated — banner present, composer still closed, cutoff stated", async () => {
    await openAndGetRefused();
    fireEvent.press(screen.getByText(BACK_LABEL));
    await screen.findByText("Reading group");
    fireEvent.press(screen.getByText("Reading group"));
    await screen.findByText("Mia read aloud for ten minutes today.");
    expect(screen.queryByTestId("messages-banner-revoked")).toBeTruthy();
    expect(input().props.editable).toBe(false);
    expect(screen.getByTestId("messages-history-cutoff")).toHaveTextContent(
      rx(S.historyThrough.replace("{when}", formatDateTime(CUTOFF))),
    );
    expect(screen.queryByText(rx(S.expiredTitle))).toBeNull();
  });

  it("the cutoff is stated from the 403 body even when the list re-read FAILS — and the draft, banner and closed composer stay", async () => {
    let reads = 0;
    mockListConversations.mockImplementation(() => {
      reads += 1;
      return Promise.resolve(reads === 1 ? { status: "success", data: [convo(CURRENT)] } : LIST_FAILED);
    });
    await openAndGetRefused();
    await act(async () => {
      await new Promise((r) => setTimeout(r, 50));
    });
    expect(reads).toBeGreaterThan(1);
    expect(screen.getByTestId("messages-banner-revoked")).toBeTruthy();
    expect(screen.getByPlaceholderText(S.composerOff).props.editable).toBe(false);
    expect(screen.getByPlaceholderText(S.composerOff).props.value).toBe("Thank you!");
    expect(screen.getByTestId("messages-history-cutoff")).toHaveTextContent(
      rx(S.historyThrough.replace("{when}", formatDateTime(CUTOFF))),
    );
    // Still readable: the history the reader had.
    expect(screen.getByText("Mia read aloud for ten minutes today.")).toBeTruthy();
  });
});

describe("native Messages — the recipient stays explicit (verifier F4)", () => {
  it("names the thread's OTHER members from `participants` — not the reader, not an unnamed member — in every state", async () => {
    mockListConversations.mockReset();
    mockListConversations.mockResolvedValue({ status: "success", data: [convo(REVOKED, PARTICIPANTS)] });
    render(<Messages />);
    fireEvent.press(await screen.findByText("Reading group"));
    await screen.findByText("Mia read aloud for ten minutes today.");
    const line = screen.getByTestId("messages-participants");
    const expected = P.list.replace(
      "{list}",
      P.entry.replace("{name}", "Ms. Rivera").replace("{role}", P.roles.teacher),
    );
    expect(line).toHaveTextContent(expected);
    expect(screen.queryByText(/Pat Chen/)).toBeNull();
    expect(screen.queryByText(/u-elsewhere/)).toBeNull();
    // Rendered beside the closed composer: the recipient is named while the access is ended, too.
    expect(screen.getByTestId("messages-banner-revoked")).toBeTruthy();
    expect(screen.getByPlaceholderText(S.composerOff).props.editable).toBe(false);
  });

  it("renders no recipients line when the wire names nobody (no 'With:' prefix over nothing)", async () => {
    mockListConversations.mockReset();
    mockListConversations.mockResolvedValue({ status: "success", data: [convo(CURRENT)] });
    render(<Messages />);
    fireEvent.press(await screen.findByText("Reading group"));
    await screen.findByText("Mia read aloud for ten minutes today.");
    expect(screen.queryByTestId("messages-participants")).toBeNull();
  });
});
