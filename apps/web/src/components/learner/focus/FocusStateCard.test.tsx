// @vitest-environment jsdom
/**
 * FocusStateCard, FocusStatePanel and EmergencyAssist (design board 3g).
 *
 * The locks:
 *  1. EIGHT STATES, EIGHT CARDS. Each state renders its own words.
 *  2. HONEST, NOT ALARMING. Degraded and recovery say the work is safe and who
 *     did what. A null releasedBy or degradedReason renders NO line: never a
 *     guessed cause, never a placeholder.
 *  3. SCOPE TRUTH. The scope is described only while protection is actually
 *     running, and a tab-scope session never produces device-lock language.
 *  4. EMERGENCY HELP IS EVERYWHERE. It is present in all eight states AND when
 *     the focus read failed outright, it is never disabled, it never asks why,
 *     the event fires before any network work, and a queued message is never
 *     called a sent one.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { AdultNotifyOutcome } from "@/lib/api/learner-notify";

/** The D8 fragment (scratchpad/i18n-fragments/d8-focus.json) plus D1's one key. */
const MESSAGES: Record<string, string> = {
  "learner.focus.emergency": "Get help now",
  "learner.calm.tools.getMyAdult.label": "Get my adult",
  "learner.home.calmCorner": "Calm corner",
  "learner.focus.scope.tab": "Focus on, this tab only",
  "learner.focus.scope.appPinned": "Focus on, this app is pinned",
  "learner.focus.scope.managedDevice": "Focus on, this device is set up for focus",
  "learner.focus.scope.app": "Focus on, inside Aivo only",
  "learner.focus.scope.appsShielded": "Focus on, some apps are shielded",
  "learner.focus.scope.detail.tab": "Aivo keeps this tab on your activity. Nothing else is changed.",
  "learner.focus.scope.detail.app": "Aivo keeps your activity in front inside the app. Nothing else is changed.",
  "learner.focus.scope.detail.appsShielded":
    "Apps a grown-up chose are shielded while you focus. Aivo itself is not pinned.",
  "learner.focus.scope.detail.appPinned":
    "This app is pinned to the screen, so it stays in front. Nothing else is changed.",
  "learner.focus.scope.detail.managedDevice":
    "An adult set this device up for focus, so it stays on your activity.",
  "learner.focus.state.engaged": "Focus is on",
  "learner.focus.state.break": "On a break",
  "learner.focus.state.released": "Released",
  "learner.focus.state.degraded": "Focus paused",
  "learner.focus.state.recovery": "Adult needed",
  "learner.focus.state.quarantine": "Quarantined",
  "learner.focus.state.offlineExpiry": "Focus expiring",
  "learner.focus.state.releaseRequested": "A grown-up asked to end focus",
  "learner.focus.state.adultRelease": "Adult release",
  "learner.focus.state.completed": "Lesson finished",
  "learner.focus.state.reconnecting": "Checking Focus…",
  "learner.focus.degraded": "Focus is paused, this device turned protection off. Your work is safe.",
  "learner.focus.card.break.title": "You are on a break",
  "learner.focus.card.break.body": "Focus stays on while you take a break. Your spot in the lesson is saved.",
  "learner.focus.card.released.title": "Focus is off now",
  "learner.focus.card.released.body": "This focus session has ended. You can move around Aivo again.",
  "learner.focus.card.degraded.title": "Focus is paused",
  "learner.focus.card.degraded.keepGoing": "You can keep going. Your work is saved.",
  "learner.focus.card.recovery.title": "An adult needs to start focus again",
  "learner.focus.card.recovery.body":
    "Focus could not start again on this device. Your work is saved and nothing is lost.",
  "learner.focus.card.quarantine.title": "This device cannot run focus right now",
  "learner.focus.card.quarantine.body":
    "You can keep learning on another device, or ask an adult for help. Your work is saved.",
  "learner.focus.card.offlineExpiry.title": "Focus finished at its end time",
  "learner.focus.card.offlineExpiry.body":
    "This device could not check in, so focus ended when it was set to end. No extra time was added.",
  "learner.focus.card.releaseRequested.title": "A grown-up asked to end focus",
  "learner.focus.card.releaseRequested.body":
    "Focus is finishing up safely. Your work is being saved.",
  "learner.focus.card.adultRelease.title": "An adult ended this focus session",
  "learner.focus.card.adultRelease.body": "You can move around Aivo again.",
  "learner.focus.card.completed.title": "Lesson finished — Focus is off",
  "learner.focus.card.completed.body": "Nice work. Everything's saved.",
  "learner.focus.card.lessonUnavailable.body": "This lesson isn't available anymore. Your work is saved.",
  "learner.focus.card.reconnecting.title": "We lost touch for a moment",
  "learner.focus.card.reconnecting.body": "Your lesson keeps going and your work is saved. We're reconnecting.",
  "learner.focus.card.unknown.title": "We could not check focus",
  "learner.focus.card.unknown.body": "You can keep going, and help is always here.",
  "learner.focus.card.startedAt": "Started at {time}.",
  "learner.focus.card.endedAt": "Ended at {time}.",
  "learner.focus.card.endedBy": "Ended by {who}.",
  "learner.focus.card.endedByAt": "Ended by {who} at {time}.",
  "learner.focus.card.adultCanRestart": "An adult can start focus again from their Aivo app.",
  "learner.focus.card.backToLesson": "Back to my lesson",
  "learner.focus.card.goHome": "Go to home",
  "learner.focus.reason.capability_not_verified": "This device did not confirm it could hold focus.",
  "learner.focus.reason.capability_downgraded": "This device turned part of the protection off.",
  "learner.focus.reason.lesson_unavailable": "This lesson isn't available anymore.",
  "learner.focus.by.parent": "a grown-up at home",
  "learner.focus.by.caregiver": "a grown-up who helps you",
  "learner.focus.by.teacher": "your teacher",
  "learner.focus.by.district_admin": "someone at your school",
  "learner.focus.by.platform_support": "someone from Aivo support",
  "learner.focus.assist.hint": "You never have to say why.",
  "learner.focus.assist.sending": "Sending your message.",
  "learner.focus.assist.sent": "Your adult has the message.",
  "learner.focus.assist.queuedOffline": "You are offline. This will send when you are back online.",
  "learner.focus.assist.queuedNotSeen": "This has not sent yet. Nobody has seen it.",
  "learner.focus.assist.noAdult": "There is no adult set up on your account yet.",
  "learner.focus.assist.failed": "That did not send. You can try again.",
  "learner.focus.assist.tryAgain": "Try again",
  "learner.focus.assist.sentTo": "We told {recipients}.",
  "learner.calm.adult.roles.teacher": "your teacher",
  "learner.calm.adult.roles.parent": "your parent",
};

vi.mock("next-intl", () => ({
  useTranslations: (ns?: string) => (key: string, vals?: Record<string, unknown>) => {
    const full = ns ? `${ns}.${key}` : key;
    const raw = MESSAGES[full] ?? full;
    return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
  },
  useFormatter: () => ({ dateTime: () => "9:05 AM" }),
}));

const track = vi.fn();
vi.mock("@/lib/learner-analytics", () => ({ trackLearnerEvent: (...args: unknown[]) => track(...args) }));

const durableEvent = vi.fn(async () => ({ status: "success" as const, data: {} }));
vi.mock("@/lib/api/lesson-shell", () => ({
  sendLessonShellEventDurable: (...args: unknown[]) => durableEvent(...(args as [])),
}));

const notifyMyAdult = vi.fn<() => Promise<AdultNotifyOutcome>>();
const flushAdultNotifyQueue = vi.fn(async () => ({ sent: 0, kept: 0, dropped: 0 }));
vi.mock("@/lib/api/learner-notify", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/api/learner-notify")>();
  return {
    ...actual,
    notifyMyAdult: (...args: unknown[]) => notifyMyAdult(...(args as [])),
    flushAdultNotifyQueue: () => flushAdultNotifyQueue(),
    pendingAdultNotifies: () => [],
  };
});

import { FocusStateCard, FocusStatePanel } from "./FocusStateCard";
import { EmergencyAssist } from "./EmergencyAssist";
import { LEARNER_FOCUS_STATES, learnerFocusView, type LearnerFocusState } from "@/lib/focus/guard";
import type { LearnerFocusWire } from "@/lib/api/wire/focus";

let container: HTMLDivElement | null = null;
let root: Root | null = null;

beforeEach(() => {
  track.mockClear();
  durableEvent.mockClear();
  notifyMyAdult.mockReset();
  notifyMyAdult.mockResolvedValue({ delivery: "sent", requestId: "req-1", deliveredTo: [], pending: 0, offline: false });
});

afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
  document.body.innerHTML = "";
});

function render(el: React.ReactElement) {
  if (root) {
    act(() => root!.unmount());
    container?.remove();
  }
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root!.render(el));
}

const ENDED: readonly LearnerFocusState[] = ["released", "offline_expiry", "adult_release"];

function view(state: LearnerFocusState, overrides: Partial<LearnerFocusWire> = {}) {
  return learnerFocusView({
    state,
    scope: "tab",
    engagedAt: "2026-08-01T09:05:00.000Z",
    expiresAt: "2026-08-01T10:05:00.000Z",
    releasedBy: null,
    degradedReason: null,
    settledAt: ENDED.includes(state) ? "2026-08-01T09:55:00.000Z" : null,
    ...overrides,
  })!;
}

const card = () => document.body.querySelector('[data-testid="focus-state-card"]');
const text = () => document.body.textContent ?? "";

describe("FocusStateCard: one card per state", () => {
  it("renders the state's own words for all eight", () => {
    const expected: Record<LearnerFocusState, string> = {
      engaged: "Aivo keeps this tab on your activity.",
      break: "Focus stays on while you take a break.",
      released: "This focus session has ended.",
      degraded: "Focus is paused, this device turned protection off.",
      recovery_required: "Focus could not start again on this device.",
      quarantine: "You can keep learning on another device",
      offline_expiry: "This device could not check in",
      release_requested: "Focus is finishing up safely.",
      adult_release: "You can move around Aivo again.",
      completed: "Nice work. Everything",
      reconnecting: "We're reconnecting.",
    };
    for (const state of LEARNER_FOCUS_STATES) {
      render(<FocusStateCard focus={view(state)} />);
      expect(card(), state).toBeTruthy();
      expect(card()!.getAttribute("data-state")).toBe(state);
      expect(text(), state).toContain(expected[state]);
    }
  });

  it("names the verified scope on an engaged card, and never more than it", () => {
    const scopes = [
      ["tab", "Focus on, this tab only", "Aivo keeps this tab on your activity. Nothing else is changed."],
      [
        "app_pinned",
        "Focus on, this app is pinned",
        "This app is pinned to the screen, so it stays in front. Nothing else is changed.",
      ],
      [
        "managed_device",
        "Focus on, this device is set up for focus",
        "An adult set this device up for focus, so it stays on your activity.",
      ],
    ] as const;
    for (const [scope, chipLabel, detail] of scopes) {
      render(<FocusStateCard focus={view("engaged", { scope })} />);
      // The headline says only that focus is on; the pill carries the scope.
      expect(card()!.querySelector("h2")!.textContent, scope).toBe("Focus is on");
      expect(card()!.querySelector("p")!.textContent, scope).toContain(chipLabel);
      expect(card()!.getAttribute("data-scope")).toBe(scope);
      expect(text(), scope).toContain(detail);
      // No card ever borrows another scope's words.
      for (const [, otherLabel] of scopes) {
        if (otherLabel !== chipLabel) expect(text(), scope).not.toContain(otherLabel);
      }
    }
  });

  it("renders the lesson-unavailable reason without claiming an adult release", () => {
    render(<FocusStateCard focus={view("released", { degradedReason: "lesson_unavailable" })} />);
    expect(text()).toContain("Your work is saved.");
    expect(document.querySelector('[data-testid="focus-degraded-reason"]')?.textContent).toContain("lesson isn't available");
  });

  it("describes the scope only while protection is running", () => {
    render(<FocusStateCard focus={view("break")} />);
    expect(document.body.querySelector('[data-testid="focus-scope-line"]')).toBeTruthy();
    for (const state of ["degraded", "recovery_required", "quarantine", "released"] as const) {
      render(<FocusStateCard focus={view(state)} />);
      expect(document.body.querySelector('[data-testid="focus-scope-line"]'), state).toBeNull();
      expect(text(), state).not.toContain("Focus on, this tab only");
    }
  });

  it("never produces device-lock language for a tab-scope session", () => {
    for (const state of LEARNER_FOCUS_STATES) {
      render(<FocusStateCard focus={view(state, { scope: "tab" })} />);
      expect(text(), state).not.toMatch(/lock|whole device|locked down/i);
    }
  });
});

describe("FocusStateCard: honest, not alarming", () => {
  it("says the work is safe and that the learner can keep going when focus degrades", () => {
    render(<FocusStateCard focus={view("degraded", { degradedReason: "capability_downgraded" })} />);
    expect(text()).toContain("Your work is safe.");
    expect(text()).toContain("You can keep going. Your work is saved.");
    expect(text()).toContain("This device turned part of the protection off.");
    expect(text()).toContain("An adult can start focus again from their Aivo app.");
  });

  it("renders NO reason line when the server has no reason", () => {
    render(<FocusStateCard focus={view("degraded", { degradedReason: null })} />);
    expect(document.body.querySelector('[data-testid="focus-degraded-reason"]')).toBeNull();
    expect(text()).not.toMatch(/did not confirm|turned part of the protection off/);
  });

  it("names who ended a session only when a role was evidenced", () => {
    render(<FocusStateCard focus={view("adult_release", { releasedBy: "teacher" })} />);
    expect(document.body.querySelector('[data-testid="focus-ended-line"]')!.textContent).toBe(
      "Ended by your teacher at 9:05 AM.",
    );

    render(<FocusStateCard focus={view("released", { releasedBy: null })} />);
    // Dated, but never attributed to an adult who did not do it.
    expect(document.body.querySelector('[data-testid="focus-ended-line"]')!.textContent).toBe("Ended at 9:05 AM.");
    expect(text()).not.toMatch(/Ended by/);
  });

  it("renders no ended line at all when the server dated nothing and named nobody", () => {
    render(<FocusStateCard focus={view("released", { settledAt: null, releasedBy: null })} />);
    expect(document.body.querySelector('[data-testid="focus-ended-line"]')).toBeNull();
  });

  it("renders an action only where the caller has a real destination", () => {
    render(<FocusStateCard focus={view("break")} />);
    expect(document.body.querySelector("a")).toBeNull();
    render(<FocusStateCard focus={view("break")} lessonHref="/learner/stage/nova?resume=s1" />);
    const link = document.body.querySelector("a")!;
    expect(link.getAttribute("href")).toBe("/learner/stage/nova?resume=s1");
    expect(link.textContent).toBe("Back to my lesson");
  });
});

describe("EmergencyAssist: always there, never asks why", () => {
  it("is present in all eight states and when the focus read failed", () => {
    for (const state of LEARNER_FOCUS_STATES) {
      render(<FocusStatePanel learnerId="learner-1" focus={view(state)} />);
      const button = document.body.querySelector('[data-testid="emergency-assist-button"]');
      expect(button, state).toBeTruthy();
      expect(button!.hasAttribute("disabled"), state).toBe(false);
      expect(button!.textContent).toContain("Get my adult");
      expect(card()!.contains(button), state).toBe(true);
      const calm = card()!.querySelector('[data-testid="focus-calm-corner"]');
      expect(calm!.textContent).toContain("Get help now");
      expect(calm!.getAttribute("href")).toBe("/learner/calm");
    }

    render(<FocusStatePanel learnerId="learner-1" focus={null} readFailed />);
    expect(document.body.querySelector('[data-testid="emergency-assist-button"]')).toBeTruthy();
    expect(text()).toContain("We could not check focus");
    // A failed read is never reported as "focus is off".
    expect(text()).not.toContain("Focus is off now");
  });

  it("asks for no reason: one control, no picker, no text box", () => {
    render(<EmergencyAssist learnerId="learner-1" placement="inline" />);
    const scope = document.body.querySelector('[data-testid="emergency-assist"]')!;
    expect(scope.querySelectorAll("button")).toHaveLength(1);
    expect(scope.querySelectorAll("input, textarea, select")).toHaveLength(0);
    expect(scope.textContent).toContain("You never have to say why.");
  });

  it("records the ask before any network work, and reaches an adult", async () => {
    let resolveNotify: (o: AdultNotifyOutcome) => void = () => {};
    notifyMyAdult.mockImplementation(
      () => new Promise<AdultNotifyOutcome>((resolve) => (resolveNotify = resolve)),
    );
    render(<EmergencyAssist learnerId="learner-1" sessionId="sess-9" placement="inline" />);
    act(() => {
      (document.body.querySelector('[data-testid="emergency-assist-button"]') as HTMLButtonElement).click();
    });

    // Fired synchronously, before the notify resolved: an offline tap is still
    // a recorded request.
    expect(track).toHaveBeenCalledWith("emergency_assist_used", expect.objectContaining({ state: "online" }));
    expect(durableEvent).toHaveBeenCalledWith("sess-9", expect.objectContaining({ eventType: "emergency_assist_used" }));
    expect(notifyMyAdult).toHaveBeenCalledWith({ learnerId: "learner-1", reason: "get_my_adult" });
    expect(document.body.querySelector('[data-testid="emergency-assist-status"]')!.textContent).toContain(
      "Sending your message.",
    );

    await act(async () => {
      resolveNotify({
        delivery: "sent",
        requestId: "req-1",
        deliveredTo: [{ role: "teacher", name: "Ms. Alvarez" }],
        pending: 0,
        offline: false,
      });
      await Promise.resolve();
    });
    expect(document.body.querySelector('[data-testid="emergency-assist-status"]')!.textContent).toContain(
      "Your adult has the message.",
    );
    expect(document.body.querySelector('[data-testid="emergency-assist-delivered-to"]')!.textContent).toContain(
      "We told Ms. Alvarez (your teacher).",
    );
  });

  it("never calls a queued message a sent one", async () => {
    notifyMyAdult.mockResolvedValue({ delivery: "queued", requestId: null, deliveredTo: [], pending: 1, offline: true });
    render(<EmergencyAssist learnerId="learner-1" placement="inline" />);
    await act(async () => {
      (document.body.querySelector('[data-testid="emergency-assist-button"]') as HTMLButtonElement).click();
      await Promise.resolve();
    });
    const status = document.body.querySelector('[data-testid="emergency-assist-status"]')!;
    expect(status.getAttribute("role")).toBe("status");
    expect(status.getAttribute("aria-live")).toBe("polite");
    expect(status.textContent).toContain("You are offline. This will send when you are back online.");
    expect(status.textContent).not.toContain("Your adult has the message.");
    // The control stays operable so a learner can try again.
    expect(
      (document.body.querySelector('[data-testid="emergency-assist-button"]') as HTMLButtonElement).disabled,
    ).toBe(false);
  });

  it("says so plainly when there is no adult on the account, and does not pretend to queue", async () => {
    notifyMyAdult.mockResolvedValue({ delivery: "no_adult", requestId: null, deliveredTo: [], pending: 0, offline: false });
    render(<EmergencyAssist learnerId="learner-1" placement="inline" />);
    await act(async () => {
      (document.body.querySelector('[data-testid="emergency-assist-button"]') as HTMLButtonElement).click();
      await Promise.resolve();
    });
    expect(document.body.querySelector('[data-testid="emergency-assist-status"]')!.textContent).toContain(
      "There is no adult set up on your account yet.",
    );
  });

  it("sends nothing, and claims nothing, when it has no learner to attribute it to", async () => {
    render(<EmergencyAssist learnerId="" placement="inline" />);
    await act(async () => {
      (document.body.querySelector('[data-testid="emergency-assist-button"]') as HTMLButtonElement).click();
      await Promise.resolve();
    });
    expect(notifyMyAdult).not.toHaveBeenCalled();
    // The ask is still recorded, and the learner is not told it was sent.
    expect(track).toHaveBeenCalledWith("emergency_assist_used", expect.anything());
    const status = document.body.querySelector('[data-testid="emergency-assist-status"]')!;
    expect(status.textContent).toContain("That did not send. You can try again.");
    expect(status.textContent).not.toContain("Your adult has the message.");
  });

  it("works with no lesson session at all", async () => {
    render(<EmergencyAssist learnerId="learner-1" placement="inline" />);
    await act(async () => {
      (document.body.querySelector('[data-testid="emergency-assist-button"]') as HTMLButtonElement).click();
      await Promise.resolve();
    });
    expect(durableEvent).not.toHaveBeenCalled();
    expect(track).toHaveBeenCalledWith("emergency_assist_used", expect.anything());
    expect(notifyMyAdult).toHaveBeenCalled();
  });
});
