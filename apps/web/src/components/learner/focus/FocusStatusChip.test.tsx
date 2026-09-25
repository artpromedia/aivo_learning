// @vitest-environment jsdom
/**
 * FocusStatusChip: the header Focus pill, now carrying all eight learner
 * states (design board 3g).
 *
 * The locks:
 *  1. EIGHT STATES, EIGHT CHIPS. Each state renders its own pill with its own
 *     words, and a state word this build does not know renders nothing.
 *  2. SCOPE TRUTH. Engaged is labelled by the scope the platform VERIFIED, so
 *     a tab-scope session never produces device-lock language anywhere in the
 *     DOM, chip or details sheet.
 *  3. NO INVENTED COUNTDOWN. Minutes appear only while protection is running.
 *  4. POLITE ANNOUNCEMENTS. A live region is mounted in every rendered state
 *     so a change is announced rather than silently swapped in.
 *  5. The legacy capability chip still renders against a server that does not
 *     send the learner-facing view yet.
 *
 * Rewritten from the two-state version: the old suite asserted that no
 * [role=status] existed while no session was active, which the redesign
 * deliberately changes (the region has to stay mounted for announcements to
 * happen at all).
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import enMessages from "../../../../messages/en.json";

/**
 * The D8 fragment (scratchpad/i18n-fragments/d8-focus.json), plus the one key
 * D1 owns. Everything else resolves from the shipped catalog, so the legacy
 * chip is asserted against its real English.
 */
const D8: Record<string, string> = {
  "learner.focus.emergency": "Get help now",
  "learner.focus.chip.a11yState": "Focus, {state}",
  "learner.focus.chip.a11yStateTime": "Focus, {state}, {minutes} min left",
  "learner.focus.scope.tab": "Focus on, this tab only",
  "learner.focus.scope.app": "Focus on, inside AIVO only",
  "learner.focus.scope.appPinned": "Focus on, this app is pinned",
  "learner.focus.scope.appsShielded": "Focus on, some apps are shielded",
  "learner.focus.scope.managedDevice": "Focus on, this device is set up for focus",
  "learner.focus.scope.detail.tab": "AIVO keeps this tab on your activity. Nothing else is changed.",
  "learner.focus.scope.detail.app":
    "AIVO keeps your activity in front inside the app. Nothing else is changed.",
  "learner.focus.scope.detail.appsShielded":
    "Apps a grown-up chose are shielded while you focus. AIVO itself is not pinned.",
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
  "learner.focus.degraded": "Focus is paused, this device turned protection off. Your work is safe.",
  "learner.focus.card.break.title": "You are on a break",
  "learner.focus.card.break.body":
    "Focus stays on while you take a break. Your spot in the lesson is saved.",
  "learner.focus.card.releaseRequested.title": "A grown-up asked to end focus",
  "learner.focus.card.releaseRequested.body":
    "Focus is finishing up safely. Your work is being saved.",
  "learner.focus.card.released.title": "Focus is off now",
  "learner.focus.card.released.body": "This focus session has ended. You can move around AIVO again.",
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
  "learner.focus.card.adultRelease.title": "An adult ended this focus session",
  "learner.focus.card.adultRelease.body": "You can move around AIVO again.",
  "learner.focus.card.unknown.title": "We could not check focus",
  "learner.focus.card.unknown.body": "You can keep going, and help is always here.",
  "learner.focus.card.startedAt": "Started at {time}.",
  "learner.focus.card.endedAt": "Ended at {time}.",
  "learner.focus.card.endedBy": "Ended by {who}.",
  "learner.focus.card.endedByAt": "Ended by {who} at {time}.",
  "learner.focus.card.adultCanRestart": "An adult can start focus again from their AIVO app.",
  "learner.focus.card.close": "Close",
  "learner.focus.reason.capability_not_verified": "This device did not confirm it could hold focus.",
  "learner.focus.reason.capability_downgraded": "This device turned part of the protection off.",
  "learner.focus.by.parent": "a grown-up at home",
  "learner.focus.by.teacher": "your teacher",
  "learner.focus.assist.hint": "You never have to say why.",
  "learner.focus.assist.sending": "Sending your message.",
  "learner.focus.assist.sent": "Your adult has the message.",
  "learner.focus.assist.queuedOffline": "You are offline. This will send when you are back online.",
  "learner.focus.assist.queuedNotSeen": "This has not sent yet. Nobody has seen it.",
  "learner.focus.assist.noAdult": "There is no adult set up on your account yet.",
  "learner.focus.assist.failed": "That did not send. You can try again.",
  "learner.focus.assist.tryAgain": "Try again",
};

function catalog(path: string): string | undefined {
  const hit = path
    .split(".")
    .reduce<unknown>(
      (acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined),
      enMessages as Record<string, unknown>,
    );
  return typeof hit === "string" ? hit : undefined;
}

vi.mock("next-intl", () => ({
  useTranslations: (ns?: string) => (key: string, vals?: Record<string, unknown>) => {
    const full = ns ? `${ns}.${key}` : key;
    const raw = D8[full] ?? catalog(full) ?? full;
    return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
  },
  useFormatter: () => ({ dateTime: () => "9:05 AM" }),
}));

vi.mock("@/lib/api", () => ({ getLearnerActiveFocusSession: vi.fn(async () => ({ status: "error" })) }));
vi.mock("@/lib/learner-analytics", () => ({ trackLearnerEvent: vi.fn() }));
vi.mock("@/lib/api/lesson-shell", () => ({ sendLessonShellEventDurable: vi.fn(async () => ({ status: "success" })) }));
vi.mock("@/lib/api/learner-notify", () => ({
  notifyMyAdult: vi.fn(async () => ({ delivery: "queued", requestId: null, pending: 1, offline: true })),
  flushAdultNotifyQueue: vi.fn(async () => ({ sent: 0, kept: 0, dropped: 0 })),
  pendingAdultNotifies: () => [],
}));

import { FocusStatusChip } from "./FocusStatusChip";
import {
  LEARNER_FOCUS_STATES,
  learnerFocusView,
  type LearnerFocusState,
  type WebFocusSessionSnapshot,
} from "@/lib/focus/guard";
import type { LearnerFocusWire } from "@/lib/api/wire/focus";

let container: HTMLDivElement | null = null;
let root: Root | null = null;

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

function session(overrides: Partial<WebFocusSessionSnapshot> = {}): WebFocusSessionSnapshot {
  return {
    state: "active",
    sessionType: "tutor_lesson",
    verifiedCapability: "ios_family_controls",
    requestedCapability: "ios_family_controls",
    localDeadline: new Date(Date.now() + 12 * 60_000).toISOString(),
    deviceId: "dev-1",
    ...overrides,
  };
}

const ENDED: readonly LearnerFocusState[] = ["released", "offline_expiry", "adult_release"];

function view(state: LearnerFocusState, overrides: Partial<LearnerFocusWire> = {}) {
  return learnerFocusView({
    state,
    scope: "tab",
    engagedAt: new Date(Date.now() - 10 * 60_000).toISOString(),
    expiresAt: new Date(Date.now() + 12 * 60_000).toISOString(),
    releasedBy: null,
    degradedReason: null,
    settledAt: ENDED.includes(state) ? new Date(Date.now() - 60_000).toISOString() : null,
    ...overrides,
  });
}

const chipOf = () => document.body.querySelector('[data-testid="focus-status-chip"]');
const messages = enMessages as {
  focus: { capability: Record<string, string> };
  learner: { focus: { chip: Record<string, string> } };
};

describe("FocusStatusChip: the eight states", () => {
  it("renders its own chip for every state, with that state's words", () => {
    const expected: Record<LearnerFocusState, string> = {
      engaged: "Focus on, this tab only",
      break: "On a break",
      released: "Released",
      degraded: "Focus paused",
      recovery_required: "Adult needed",
      quarantine: "Quarantined",
      offline_expiry: "Focus expiring",
      release_requested: "A grown-up asked to end focus",
      adult_release: "Adult release",
      completed: "Lesson finished",
      reconnecting: "Checking Focus",
    };
    for (const state of LEARNER_FOCUS_STATES) {
      render(<FocusStatusChip session={null} focus={view(state)} />);
      const chip = chipOf();
      expect(chip, state).toBeTruthy();
      expect(chip!.getAttribute("data-state")).toBe(state);
      expect(chip!.textContent).toContain(expected[state]);
    }
  });

  it("renders NOTHING for a state word this build does not know", () => {
    render(
      <FocusStatusChip
        session={null}
        focus={learnerFocusView({
          state: "hyper_focus",
          scope: "tab",
          engagedAt: new Date().toISOString(),
          expiresAt: new Date(Date.now() + 60_000).toISOString(),
          releasedBy: null,
          degradedReason: null,
          settledAt: null,
        })}
      />,
    );
    expect(chipOf()).toBeNull();
  });

  it("counts minutes only while protection is running", () => {
    render(<FocusStatusChip session={null} focus={view("engaged")} />);
    expect(chipOf()!.textContent).toContain("12 min left");
    render(<FocusStatusChip session={null} focus={view("degraded")} />);
    expect(chipOf()!.textContent).not.toMatch(/min left/);
    render(<FocusStatusChip session={null} focus={view("released")} />);
    expect(chipOf()!.textContent).not.toMatch(/min left/);
  });

  it("keeps a polite live region mounted and updates it on a state change", () => {
    render(<FocusStatusChip session={null} focus={view("engaged")} />);
    const live = document.body.querySelector('[data-testid="focus-chip-live"]')!;
    expect(live.getAttribute("role")).toBe("status");
    expect(live.getAttribute("aria-live")).toBe("polite");
    expect(live.textContent).toBe("Focus, Focus on, this tab only, 12 min left");
    act(() => root!.render(<FocusStatusChip session={null} focus={view("degraded")} />));
    expect(document.body.querySelector('[data-testid="focus-chip-live"]')!.textContent).toBe(
      "Focus, Focus paused",
    );
  });
});

describe("FocusStatusChip: scope truthfulness", () => {
  const DEVICE_LOCK_LANGUAGE = /lock|locked down|whole device|your device is|device is locked/i;

  it("names the verified scope, and only that", () => {
    render(<FocusStatusChip session={null} focus={view("engaged", { scope: "tab" })} />);
    expect(chipOf()!.textContent).toContain("Focus on, this tab only");
    render(<FocusStatusChip session={null} focus={view("engaged", { scope: "app_pinned" })} />);
    expect(chipOf()!.textContent).toContain("Focus on, this app is pinned");
    render(<FocusStatusChip session={null} focus={view("engaged", { scope: "managed_device" })} />);
    expect(chipOf()!.textContent).toContain("Focus on, this device is set up for focus");
  });

  it("a tab-scope session produces no device-lock language in ANY state, chip or sheet", () => {
    for (const state of LEARNER_FOCUS_STATES) {
      render(<FocusStatusChip session={null} focus={view(state, { scope: "tab" })} learnerId="learner-1" />);
      act(() => {
        (chipOf() as HTMLButtonElement).click();
      });
      const sheet = document.body.querySelector('[data-testid="focus-details-sheet"]');
      expect(sheet, state).toBeTruthy();
      const text = `${document.body.textContent ?? ""} ${[...document.body.querySelectorAll("[aria-label]")]
        .map((n) => n.getAttribute("aria-label"))
        .join(" ")}`;
      expect(text, state).not.toMatch(DEVICE_LOCK_LANGUAGE);
      // And no clinical or punitive vocabulary reaches the learner either.
      expect(text, state).not.toMatch(/functioning|deficit|disorder|falling behind|last chance/i);
    }
  });

  it("an app-pinned session is named for what it is, never as a device claim", () => {
    render(<FocusStatusChip session={null} focus={view("engaged", { scope: "app_pinned" })} learnerId="l1" />);
    act(() => {
      (chipOf() as HTMLButtonElement).click();
    });
    const text = document.body.textContent ?? "";
    expect(text).toContain("This app is pinned to the screen");
    expect(text).not.toMatch(/lock/i);
  });
});

describe("FocusStatusChip: the details sheet", () => {
  it("opens a named dialog carrying the state card and emergency help", () => {
    render(<FocusStatusChip session={null} focus={view("degraded")} learnerId="learner-1" />);
    const chip = chipOf() as HTMLButtonElement;
    expect(chip.getAttribute("aria-haspopup")).toBe("dialog");
    expect(chip.getAttribute("aria-expanded")).toBe("false");
    act(() => chip.click());
    const sheet = document.body.querySelector('[data-testid="focus-details-sheet"]')!;
    expect(sheet.getAttribute("role")).toBe("dialog");
    expect(sheet.getAttribute("aria-modal")).toBe("true");
    const titleId = sheet.getAttribute("aria-labelledby")!;
    expect(document.getElementById(titleId)!.textContent).toBe("Focus is paused");
    expect(sheet.querySelector('[data-testid="focus-state-card"]')).toBeTruthy();
    expect(sheet.querySelector('[data-testid="emergency-assist-button"]')).toBeTruthy();
  });
});

describe("FocusStatusChip: the legacy capability chip", () => {
  it("renders nothing at all when there is neither a session nor a state", () => {
    render(<FocusStatusChip session={null} focus={null} />);
    expect(document.body.querySelector('[role="status"]')).toBeNull();
    render(<FocusStatusChip session={session({ state: "settled" })} focus={null} />);
    expect(document.body.querySelector('[role="status"]')).toBeNull();
  });

  it("still shows the verified capability against a server with no learnerFocus", () => {
    render(<FocusStatusChip session={session()} focus={null} />);
    const chip = document.body.querySelector('[role="status"]')!;
    expect(chip.textContent).toContain(messages.focus.capability.ios_family_controls);
    expect(chip.textContent).toContain(messages.learner.focus.chip.on);
    expect(chip.getAttribute("aria-label")).toMatch(/12 minutes left/);
  });

  it("prefers the learner-facing state when the server sends one", () => {
    render(<FocusStatusChip session={session()} focus={view("engaged")} />);
    expect(chipOf()!.textContent).toContain("Focus on, this tab only");
    expect(document.body.textContent).not.toContain(messages.focus.capability.ios_family_controls);
  });
});
