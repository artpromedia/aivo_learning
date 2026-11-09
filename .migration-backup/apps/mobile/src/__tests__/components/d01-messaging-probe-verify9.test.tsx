/**
 * D01 §2 verifier round-9 probe on the REAL native `Messages` screen (contract C02).
 *
 *  W-V1. Paused + withheld from the start (a pause with no stamp — C02 withholds
 *        the history entirely): the composer is closed and the withheld note is
 *        shown. The closed input's `accessibilityHint` is the paused banner's
 *        title + body, so a screen reader must not be told "you can read earlier
 *        messages" over a transcript that is withheld — and the note must not
 *        call a pause an end.
 *  W-V2. Revoked + withheld from the start: the revoked alert (and the hint
 *        built from it) must not say the reader can still read the history.
 */
import * as React from "react";
import { fireEvent, render, screen } from "@testing-library/react-native";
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
const REVOKED_WITHHELD = access("ended", "access_revoked", { historyWithheld: true });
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
const thread = (messages: unknown[], a: Record<string, unknown> | null) => ({ status: "success", data: { messages, access: a } });

beforeEach(() => {
  jest.clearAllMocks();
  mockListLearnersForParent.mockResolvedValue({ status: "success", data: [{ id: MIA, firstName: "Mia", lastName: "Chen" }] });
});

const input = () => screen.getByPlaceholderText(/.+/);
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

describe("native Messages — verifier round-9: the words around a withheld history", () => {
  it("W-V1. paused + withheld from the start: closed input whose hint is the paused explanation — it must not promise readable earlier messages, and the note must not call a pause an end", async () => {
    await openWithheldThread(PAUSED_WITHHELD);
    expect(await screen.findByTestId("messages-banner-paused")).toBeTruthy();
    expect(screen.getByText(rx(S.pausedTitle))).toBeTruthy();
    expect(screen.queryByTestId("messages-banner-revoked")).toBeNull();
    expect(screen.queryByTestId("messages-banner-expired")).toBeNull();
    expect(input().props.editable).toBe(false);
    expect(input().props.placeholder).toBe(S.composerOff);
    expect(screen.queryByTestId("messages-history-cutoff")).toBeNull();
    expect(screen.getByTestId("messages-about")).toHaveTextContent(rx(enMessages.parent.messages.about.replace("{child}", "Mia")));
    const hint: string = input().props.accessibilityHint ?? "";
    expect(hint).toContain(S.pausedTitle);
    expect(hint).not.toMatch(PROMISES_READABLE_HISTORY);
    expect(screen.getByTestId("messages-history-withheld")).not.toHaveTextContent(/\bended\b/i);
    expect(mockSendMessage).not.toHaveBeenCalled();
  });

  it("W-V2. revoked + withheld from the start: the revoked alert and the closed input's hint must not say the reader can still read the history", async () => {
    await openWithheldThread(REVOKED_WITHHELD);
    expect(await screen.findByTestId("messages-banner-revoked")).toBeTruthy();
    expect(screen.queryByTestId("messages-banner-expired")).toBeNull();
    expect(input().props.editable).toBe(false);
    expect(screen.queryByTestId("messages-history-cutoff")).toBeNull();
    const hint: string = input().props.accessibilityHint ?? "";
    expect(hint).toContain(S.revokedTitle);
    expect(hint).not.toMatch(PROMISES_READABLE_HISTORY);
    expect(screen.getByTestId("messages-banner-revoked")).not.toHaveTextContent(PROMISES_READABLE_HISTORY);
    expect(mockSendMessage).not.toHaveBeenCalled();
  });
});
