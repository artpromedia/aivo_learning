/**
 * D01 §2 verification probe — the REAL native `Messages` screen driven into
 * the C02 access states (contract C02), rendered with the RN testing library.
 *
 * `messages-access-states.test.ts` pins the decoder and greps the screen's
 * source; this suite renders the component itself, so the revoked / expired /
 * mismatch states are asserted on rendered props (editable, accessibility
 * role/state/hint, copy, cutoff) rather than on regexes over the file.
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
const CUTOFF = "2026-09-20T09:30:00.000Z";
const MIA = "learner-mia";

const access = (state: "current" | "suspended" | "pending" | "ended", reason: string | null, extra: Record<string, unknown> = {}) => ({
  state,
  reason,
  endedAt: null,
  visibleThrough: null,
  historyWithheld: false,
  ...extra,
});
const REVOKED = access("ended", "access_revoked", { endedAt: CUTOFF, visibleThrough: CUTOFF });
const EXPIRED = access("ended", "access_expired", { endedAt: CUTOFF, visibleThrough: CUTOFF });
const CURRENT = access("current", null);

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

const refusal403 = (error: string) => ({
  status: "error",
  error: { code: "SVC_403", message: error, ref: "AIVO-SVC-403", details: { error } },
});
const MISMATCH = {
  status: "error",
  error: { code: "SVC_409", message: "learner_mismatch", ref: "AIVO-SVC-409", details: { error: "learner_mismatch", threadLearnerId: "learner-theo" } },
};

beforeEach(() => {
  jest.clearAllMocks();
  mockListThread.mockResolvedValue({ status: "success", data: { messages: HISTORY, access: null } });
  // The parent's own roster (`listLearnersForParent`), from which the thread's child is named.
  mockListLearnersForParent.mockResolvedValue({ status: "success", data: [{ id: MIA, firstName: "Mia", lastName: "Chen" }] });
  mockSendMessage.mockResolvedValue({ status: "success", data: { id: "m-2", conversationId: "t-mia", authorId: "parent-1", mine: true, body: "Thank you!", sentAt: "2026-09-21T14:10:00.000Z" } });
});

async function openThread() {
  render(<Messages />);
  const row = await screen.findByText("Ms. Rivera");
  fireEvent.press(row);
  await screen.findByText("Mia read aloud for ten minutes today.");
}

const input = () => screen.getByPlaceholderText(/.+/);
/** RNTL text matchers are exact by default; the banner title carries a glyph, so match as a substring. */
const rx = (s: string) => new RegExp(s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));

describe("native Messages — access states rendered from `Conversation.access` (D01 §2 / C02)", () => {
  it("a revoked row: badge in the list, alert banner with the REVOKED copy, non-editable composer pointing at the reason, cutoff from visibleThrough", async () => {
    mockListConversations.mockResolvedValue({ status: "success", data: [convo(REVOKED)] });
    render(<Messages />);
    const badge = await screen.findByTestId("messages-row-access");
    expect(badge).toHaveTextContent(rx(S.rowEnded));

    fireEvent.press(screen.getByText("Ms. Rivera"));
    await screen.findByText("Mia read aloud for ten minutes today.");

    const banner = screen.getByTestId("messages-banner-revoked");
    expect(banner.props.accessibilityRole).toBe("alert");
    expect(banner).toHaveTextContent(rx(S.revokedTitle));
    expect(banner).toHaveTextContent(rx(S.revokedBody));
    expect(screen.queryByText(rx(S.expiredTitle))).toBeNull();
    expect(screen.queryByText(rx(S.expiredBody))).toBeNull();

    const field = screen.getByPlaceholderText(S.composerOff);
    expect(field.props.editable).toBe(false);
    expect(field.props.accessibilityState).toEqual({ disabled: true });
    expect(field.props.accessibilityHint).toContain(S.revokedTitle);

    expect(screen.getByTestId("messages-history-cutoff")).toHaveTextContent(
      rx(S.historyThrough.replace("{when}", formatDateTime(CUTOFF))),
    );
    expect(mockSendMessage).not.toHaveBeenCalled();
  });

  it("an expired row renders the EXPIRED copy and never the revoked one", async () => {
    mockListConversations.mockResolvedValue({ status: "success", data: [convo(EXPIRED)] });
    await openThread();
    const banner = screen.getByTestId("messages-banner-expired");
    expect(banner.props.accessibilityRole).toBe("alert");
    expect(banner).toHaveTextContent(rx(S.expiredTitle));
    expect(screen.queryByText(rx(S.revokedTitle))).toBeNull();
    expect(screen.getByPlaceholderText(S.composerOff).props.editable).toBe(false);
  });

  it("a current row: composer live, send carries the thread's learner as intent, and a 403 access_revoked closes it with the draft kept", async () => {
    mockListConversations.mockResolvedValue({ status: "success", data: [convo(CURRENT)] });
    mockSendMessage.mockResolvedValueOnce(refusal403("access_revoked"));
    await openThread();
    expect(screen.queryByTestId("messages-row-access")).toBeNull();
    const field = input();
    expect(field.props.editable).toBe(true);

    fireEvent.changeText(field, "Thank you!");
    await act(async () => {
      fireEvent.press(screen.getByText(enMessages.mobile.pages.messages.send));
    });
    await waitFor(() => expect(screen.getByTestId("messages-banner-revoked")).toBeTruthy());

    expect(mockSendMessage).toHaveBeenCalledWith("t-mia", "Thank you!", MIA);
    expect(screen.getByPlaceholderText(S.composerOff).props.editable).toBe(false);
    // The draft is still in the box; nothing was rendered as sent.
    expect(screen.getByPlaceholderText(S.composerOff).props.value).toBe("Thank you!");
    expect(screen.queryByText(rx(S.expiredTitle))).toBeNull();
  });

  it("a 409 learner_mismatch keeps the draft in a LIVE composer under an alert banner naming the child from the parent's own roster (fix-3)", async () => {
    mockListConversations.mockResolvedValue({ status: "success", data: [convo(CURRENT)] });
    mockSendMessage.mockResolvedValueOnce(MISMATCH);
    await openThread();
    const field = input();
    fireEvent.changeText(field, "Could we review the reading goal?");
    await act(async () => {
      fireEvent.press(screen.getByText(enMessages.mobile.pages.messages.send));
    });
    const banner = await screen.findByTestId("messages-banner-mismatch");
    expect(banner.props.accessibilityRole).toBe("alert");
    expect(banner).toHaveTextContent(rx(S.mismatchTitle));
    expect(banner).toHaveTextContent(rx(S.mismatchBody.replace("{child}", "Mia")));
    expect(banner).not.toHaveTextContent(rx(S.mismatchBodyUnnamed));
    const after = input();
    expect(after.props.editable).toBe(true);
    expect(after.props.value).toBe("Could we review the reading goal?");
    // Nothing appended: only the server's history row is a bubble.
    expect(screen.queryAllByText("Could we review the reading goal?")).toHaveLength(0);
  });
});
