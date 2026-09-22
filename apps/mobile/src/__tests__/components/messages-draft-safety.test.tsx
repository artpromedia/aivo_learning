/**
 * D01 §2 fix-1 — draft safety on the REAL native `Messages` screen (contract C02).
 *
 * Verifier findings F1 / F2 / F4 / F5 for the messaging domain, asserted on
 * rendered props rather than on regexes over the source:
 *   F1 — after a `409 learner_mismatch` the retained draft is PINNED to the
 *        learner it was composed for: a second Send carries the same intent,
 *        and only clearing the box releases it;
 *   F2 — a 403 naming none of comms-svc's access reasons is a plain "not
 *        sent" (neutral copy, composer live) — never an expired claim;
 *   F5 — the frozen-history cutoff is formatted in the ACTIVE locale.
 */
import * as React from "react";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react-native";
import enMessages from "@messages/en.json";
import deMessages from "@messages/de.json";
import { formatDateTime } from "@/lib/time";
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
const CUTOFF = "2026-09-20T09:30:00.000Z";
const MIA = "learner-mia";
const THEO = "learner-theo";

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

const MISMATCH = {
  status: "error",
  error: { code: "SVC_409", message: "learner_mismatch", ref: "AIVO-SVC-409", details: { error: "learner_mismatch", threadLearnerId: THEO } },
};
/** comms-svc's active-role refusal (`routes/messages.ts`): no access reason at all. */
const FORBIDDEN_ROLE = {
  status: "error",
  error: { code: "SVC_403", message: "Forbidden role", ref: "AIVO-SVC-403", details: { error: "Forbidden role", code: "FORBIDDEN_ROLE" } },
};
const persistedRow = (body: string, id = "m-2") => ({
  status: "success",
  data: { id, conversationId: "t-mia", authorId: "parent-1", mine: true, body, sentAt: "2026-09-21T14:10:00.000Z" },
});

beforeEach(() => {
  jest.clearAllMocks();
  mockListThread.mockResolvedValue({ status: "success", data: { messages: HISTORY, access: null } });
  // The parent's own roster (`listLearnersForParent`), from which the thread's child is named.
  mockListLearnersForParent.mockResolvedValue({ status: "success", data: [{ id: MIA, firstName: "Mia", lastName: "Chen" }] });
  mockSendMessage.mockResolvedValue(persistedRow("Thank you!"));
});

/** RNTL text matchers are exact by default; banners carry a glyph, so match as a substring. */
const rx = (s: string) => new RegExp(s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
const input = () => screen.getByPlaceholderText(/.+/);
const intents = () => mockSendMessage.mock.calls.map((c) => c[2]);

async function openThread(ui: React.ReactElement = <Messages />) {
  render(ui);
  const row = await screen.findByText("Ms. Rivera");
  fireEvent.press(row);
  await screen.findByText("Mia read aloud for ten minutes today.");
}

async function pressSend() {
  await act(async () => {
    fireEvent.press(screen.getByText(SEND_LABEL));
  });
}

describe("native Messages — the retained draft is never re-bound to another learner (D01 fix-1 / F1)", () => {
  it("a second Send after the 409 carries the learner the words were COMPOSED FOR, and the banner says the way out", async () => {
    mockListConversations.mockResolvedValue({ status: "success", data: [convo(CURRENT)] });
    mockSendMessage.mockResolvedValueOnce(MISMATCH).mockResolvedValueOnce(MISMATCH);
    await openThread();

    fireEvent.changeText(input(), "Could we review the reading goal?");
    await pressSend();
    const banner = await screen.findByTestId("messages-banner-mismatch");
    expect(banner.props.accessibilityRole).toBe("alert");
    // Fix-3 (verifier F1): the learner is named from the parent's own roster
    // (`listLearnersForParent`), as captured at send time — the named copy.
    expect(banner).toHaveTextContent(rx(S.mismatchBody.replace("{child}", "Mia")));
    expect(banner).toHaveTextContent(rx(S.mismatchNext.replace("{child}", "Mia")));
    expect(banner).not.toHaveTextContent(rx(S.mismatchBodyUnnamed));
    expect(input().props.editable).toBe(true);
    expect(input().props.value).toBe("Could we review the reading goal?");

    // A natural retry, with an edit: still pinned to the composed-for learner.
    fireEvent.changeText(input(), "Could we review the reading goal? Thursday works.");
    await pressSend();
    await waitFor(() => expect(mockSendMessage).toHaveBeenCalledTimes(2));
    expect(intents()).toEqual([MIA, MIA]);
    for (const i of intents()) expect(i).not.toBe(THEO);
    // Refused again: draft kept, nothing rendered as sent.
    expect(screen.getByTestId("messages-banner-mismatch")).toBeTruthy();
    expect(input().props.value).toBe("Could we review the reading goal? Thursday works.");
    expect(screen.queryAllByText("Could we review the reading goal? Thursday works.")).toHaveLength(0);
  });

  it("clearing the box ends the hold; the next words are a new message, and a bubble appears only from the row the server returned", async () => {
    mockListConversations.mockResolvedValue({ status: "success", data: [convo(CURRENT)] });
    mockSendMessage.mockResolvedValueOnce(MISMATCH);
    await openThread();
    fireEvent.changeText(input(), "Could we review the reading goal?");
    await pressSend();
    await screen.findByTestId("messages-banner-mismatch");

    fireEvent.changeText(input(), "");
    await waitFor(() => expect(screen.queryByTestId("messages-banner-mismatch")).toBeNull());

    mockSendMessage.mockResolvedValueOnce(persistedRow("Hi Ms. Rivera — about Thursday.", "m-3"));
    fireEvent.changeText(input(), "Hi Ms. Rivera — about Thursday.");
    await pressSend();
    await screen.findByText("Hi Ms. Rivera — about Thursday.");
    expect(intents()).toEqual([MIA, MIA]);
    expect(input().props.value).toBe("");
  });
});

describe("native Messages — a 403 naming no access reason (D01 fix-1 / F2)", () => {
  it("renders neutral 'not sent' copy with the composer live — never the expired (or any access) banner", async () => {
    mockListConversations.mockResolvedValue({ status: "success", data: [convo(CURRENT)] });
    mockSendMessage.mockResolvedValueOnce(FORBIDDEN_ROLE);
    await openThread();
    fireEvent.changeText(input(), "Thank you!");
    await pressSend();

    await screen.findByText(S.rejectedBody);
    for (const k of ["expiredTitle", "expiredBody", "revokedTitle", "pausedTitle", "pendingTitle", "notPermittedTitle"] as const) {
      expect(screen.queryByText(rx(S[k]))).toBeNull();
    }
    expect(screen.queryByTestId(/messages-banner-/)).toBeNull();
    expect(input().props.editable).toBe(true);
    expect(input().props.accessibilityState).toEqual({ disabled: false });
    expect(input().props.value).toBe("Thank you!");
    expect(screen.queryAllByText("Thank you!")).toHaveLength(0);
  });
});

describe("native Messages — the cutoff instant follows the active locale (D01 fix-1 / F5)", () => {
  it("formats `visibleThrough` in the LocaleProvider's locale (de), not in English", async () => {
    mockListConversations.mockResolvedValue({ status: "success", data: [convo(REVOKED)] });
    await openThread(
      <LocaleProvider initialLocale="de">
        <Messages />
      </LocaleProvider>,
    );
    const de = formatDateTime(CUTOFF, "de");
    const en = formatDateTime(CUTOFF, "en");
    expect(de).not.toBe(en);
    const line = screen.getByTestId("messages-history-cutoff");
    expect(line).toHaveTextContent(rx(deMessages.parent.messages.states.historyThrough.replace("{when}", de)));
    expect(line).not.toHaveTextContent(rx(en));
    // ≥44 pt composer target (F6).
    const field = screen.getByPlaceholderText(deMessages.parent.messages.states.composerOff);
    const style = Array.isArray(field.props.style) ? Object.assign({}, ...field.props.style.flat().filter(Boolean)) : field.props.style;
    expect(style.minHeight).toBeGreaterThanOrEqual(44);
  });
});
