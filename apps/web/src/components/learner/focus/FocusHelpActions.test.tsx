// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import en from "../../../../messages/en.json";
import ar from "../../../../messages/ar.json";
import { learnerFocusView } from "@/lib/focus/guard";
import { FocusStatePanel } from "./FocusStateCard";
import { FocusStatusChip } from "./FocusStatusChip";
import { GuardInterceptCard } from "./GuardInterceptCard";

const boundary = vi.hoisted(() => ({
  notify: vi.fn(),
  event: vi.fn(async () => ({ status: "success" })),
  track: vi.fn(),
}));
vi.mock("@/lib/api/learner-notify", () => ({
  notifyMyAdult: boundary.notify,
  pendingAdultNotifies: () => [],
  flushAdultNotifyQueue: async () => ({}),
}));
vi.mock("@/lib/api/lesson-shell", () => ({ sendLessonShellEventDurable: boundary.event }));
vi.mock("@/lib/learner-analytics", () => ({ trackLearnerEvent: boundary.track }));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const lesson = { learnerId: "sample", sessionId: "lesson-1" };
const focus = learnerFocusView({
  state: "engaged", scope: "tab", engagedAt: new Date().toISOString(), expiresAt: new Date(Date.now() + 900_000).toISOString(),
  releasedBy: null, degradedReason: null, settledAt: null,
})!;

function mount(node: ReactNode, locale: "en" | "ar" = "en") {
  const { learner } = locale === "ar" ? ar : en;
  render(
    <NextIntlClientProvider messages={{ learner }} locale={locale} timeZone="UTC">
      {node}
    </NextIntlClientProvider>,
  );
  return learner;
}

describe("one-tap Focus supports", () => {
  it.each(["strict", "save_and_exit"] as const)("reaches Calm and a real adult request directly in %s", async (mode) => {
    const keep = vi.fn();
    const unlock = vi.fn();
    const exit = vi.fn();
    const calm = vi.fn();
    const hint = vi.fn();
    const copy = mount(
      <GuardInterceptCard
        {...lesson}
        open
        mode={mode}
        onKeepGoing={keep}
        onSaveExit={exit}
        onAskAdult={hint}
        onAskUnlock={unlock}
        onEmergencyAssist={calm}
      />,
    );
    const card = within(screen.getByRole("dialog"));
    fireEvent.click(card.getByRole("button", { name: copy.focus.emergency }));
    expect(calm).toHaveBeenCalledTimes(1);
    expect(boundary.notify).not.toHaveBeenCalled();
    boundary.notify.mockResolvedValueOnce({ delivery: "queued", offline: true, pending: 1 });
    fireEvent.click(card.getByRole("button", { name: copy.calm.tools.getMyAdult.label }));
    await card.findByText(copy.focus.assist.queuedOffline);
    expect(card.queryByText(copy.focus.assist.sent)).toBeNull();
    expect(boundary.notify).toHaveBeenCalledTimes(1);
    expect(boundary.notify).toHaveBeenCalledWith({ learnerId: lesson.learnerId, reason: "get_my_adult" });
    expect(boundary.event).toHaveBeenCalledWith(lesson.sessionId, expect.objectContaining({ eventType: "emergency_assist_used" }));
    expect(card.queryByRole("textbox")).toBeNull();
    for (const unrelated of [keep, exit, hint, unlock]) expect(unrelated).not.toHaveBeenCalled();
  });

  it.each([null, { notified: false, throttled: false }])("points a failed unlock at the visible Calm button (%j)", async (result) => {
    const calm = vi.fn();
    const copy = mount(
      <GuardInterceptCard {...lesson} open mode="strict" onKeepGoing={vi.fn()}
        onAskUnlock={async () => result} onEmergencyAssist={calm} />,
    );
    fireEvent.click(screen.getByTestId("focus-guard-ask-unlock"));
    const failure = await screen.findByText(copy.focus.guard.unlockFailed);
    expect(failure.textContent).toContain(copy.focus.emergency);
    expect(screen.queryByText(copy.focus.guard.unlockRequested)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: copy.focus.emergency }));
    expect(calm).toHaveBeenCalledTimes(1);
    expect(screen.queryByTestId("focus-guard-save-exit")).toBeNull();
  });

  it("keeps both supports available when a request for release is in flight", async () => {
    mount(<GuardInterceptCard {...lesson} open mode="strict" onKeepGoing={vi.fn()}
      onAskUnlock={() => new Promise(() => {})} onEmergencyAssist={vi.fn()} />);
    fireEvent.click(screen.getByTestId("focus-guard-ask-unlock"));
    expect(screen.getByTestId("focus-guard-ask-unlock").hasAttribute("disabled")).toBe(true);
    for (const id of ["focus-calm-corner", "emergency-assist-button"]) {
      expect(screen.getByTestId(id).hasAttribute("disabled")).toBe(false);
    }
  });

  it.each(["en", "ar"] as const)("keeps help inside the details dialog and sends without asking why (%s)", async (locale) => {
    const copy = mount(<FocusStatusChip {...lesson} session={null} focus={focus} />, locale);
    fireEvent.click(screen.getByTestId("focus-status-chip"));
    const sheet = within(screen.getByRole("dialog"));
    const card = within(sheet.getByTestId("focus-state-card"));
    expect(card.getByRole("link", { name: copy.focus.emergency }).getAttribute("href")).toBe("/learner/calm");
    expect(card.getByText(copy.home.calmCorner)).toBeTruthy();
    boundary.notify.mockResolvedValueOnce({ delivery: "sent", requestId: "example", pending: 0, offline: false });
    fireEvent.click(card.getByRole("button", { name: copy.calm.tools.getMyAdult.label }));
    await card.findByText(copy.focus.assist.sent);
    expect(boundary.notify).toHaveBeenCalledWith({ learnerId: lesson.learnerId, reason: "get_my_adult" });
    expect(boundary.event).toHaveBeenCalledTimes(1);
    expect(card.queryByRole("textbox")).toBeNull();
  });

  it("keeps the Calm route available after an unsuccessful adult request and a failed read", async () => {
    const copy = mount(<FocusStatePanel {...lesson} focus={null} readFailed assistPlacement="inline" />);
    const card = within(screen.getByTestId("focus-state-unknown"));
    boundary.notify.mockResolvedValueOnce({ delivery: "no_adult", pending: 0, offline: false });
    fireEvent.click(card.getByRole("button", { name: copy.calm.tools.getMyAdult.label }));
    await waitFor(() => expect(card.getByTestId("emergency-assist-status").textContent).toContain(copy.focus.assist.noAdult));
    expect(card.queryByText(copy.focus.assist.sent)).toBeNull();
    expect(card.getByRole("link", { name: copy.focus.emergency }).getAttribute("href")).toBe("/learner/calm");
  });
});
