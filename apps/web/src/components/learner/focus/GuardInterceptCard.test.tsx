// @vitest-environment jsdom
/**
 * GuardInterceptCard: the supportive blocked-navigation card (board 1i).
 *   • carries the verbatim supportive copy ("Let's finish or ask an adult
 *     before leaving this activity."), never punitive wording;
 *   • Keep going dismisses; ESC also keeps the session (never exits);
 *   • Ask an adult reveals the supportive hint in the live region and
 *     calls the optional handler;
 *   • dialog semantics with the heading focused first.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import enMessages from "../../../../messages/en.json";

vi.mock("next-intl", () => {
  const lookup = (path: string): unknown =>
    path.split(".").reduce<unknown>((acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined), enMessages as Record<string, unknown>);
  return {
    useTranslations: (ns?: string) => (key: string, vals?: Record<string, unknown>) => {
      const full = ns ? `${ns}.${key}` : key;
      const raw = lookup(full);
      if (typeof raw !== "string") throw new Error(`Missing i18n key: ${full}`);
      return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
    },
  };
});

const mockNotifyMyAdult = vi.fn(async () => ({
  delivery: "sent" as const,
  requestId: "req-switch-1",
  deliveredTo: [],
  pending: 0,
  offline: false,
}));

vi.mock("@/lib/api/learner-notify", async () => {
  const actual = await vi.importActual<typeof import("@/lib/api/learner-notify")>("@/lib/api/learner-notify");
  return {
    ...actual,
    notifyMyAdult: (...args: unknown[]) => mockNotifyMyAdult(...(args as [])),
  };
});

import { GuardInterceptCard } from "./GuardInterceptCard";
import { EmergencyAssist } from "./EmergencyAssist";
import { LearnerAccessInputProvider } from "@/components/learner/access/LearnerAccessInputProvider";
import { browserGuardSnapshot } from "@/lib/focus/useBrowserFocusSession";
import { guardDecision } from "@/lib/focus/guard";
import type { BrowserFocusSessionViewWire } from "@/lib/api/wire/focus";

const guardCopy = (enMessages as { learner: { focus: { guard: Record<string, string> } } }).learner.focus.guard;

let container: HTMLDivElement | null = null;
let root: Root | null = null;
afterEach(() => {
  mockNotifyMyAdult.mockClear();
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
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
const click = (el: Element) => act(() => el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })));
const buttonByText = (text: string) =>
  [...document.body.querySelectorAll("button")].find((b) => (b.textContent ?? "").trim() === text) as HTMLButtonElement;

describe("GuardInterceptCard", () => {
  it("renders nothing when closed", () => {
    render(<GuardInterceptCard open={false} onKeepGoing={() => {}} />);
    expect(document.body.querySelector('[role="dialog"]')).toBeNull();
  });

  it("shows the verbatim supportive copy and both actions", () => {
    render(<GuardInterceptCard open onKeepGoing={() => {}} />);
    const dialog = document.body.querySelector('[role="dialog"]')!;
    expect(dialog.textContent).toContain(guardCopy.body);
    expect(guardCopy.body).toBe("Let's finish or ask an adult before leaving this activity.");
    expect(buttonByText(guardCopy.keepGoing)).toBeTruthy();
    expect(buttonByText(guardCopy.askAdult)).toBeTruthy();
  });

  it("Keep going dismisses via the handler, and ESC keeps the session too", () => {
    const onKeepGoing = vi.fn();
    render(<GuardInterceptCard open onKeepGoing={onKeepGoing} />);
    click(buttonByText(guardCopy.keepGoing));
    expect(onKeepGoing).toHaveBeenCalledTimes(1);
    act(() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })));
    expect(onKeepGoing).toHaveBeenCalledTimes(2);
  });

  it("Ask an adult reveals the supportive hint and calls the handler", () => {
    const onAskAdult = vi.fn();
    render(<GuardInterceptCard open onKeepGoing={() => {}} onAskAdult={onAskAdult} />);
    click(buttonByText(guardCopy.askAdult));
    expect(onAskAdult).toHaveBeenCalledTimes(1);
    const live = document.body.querySelector('[role="status"]')!;
    expect(live.textContent).toContain(guardCopy.askAdultHint);
  });

  it("strict mode offers unlock but no save-and-exit control", async () => {
    render(
      <GuardInterceptCard
        open
        mode="strict"
        onKeepGoing={() => {}}
        onAskUnlock={async () => ({ notified: true, throttled: false })}
      />,
    );
    expect(document.querySelector('[data-testid="focus-guard-save-exit"]')).toBeNull();
    click(document.querySelector('[data-testid="focus-guard-ask-unlock"]')!);
    await act(async () => {});
    expect(document.body.textContent).toContain("Your grown-up can see your request in Aivo.");
    expect(document.body.textContent).not.toContain("We let your grown-up know");
  });

  it("ordinary mode saves and exits through the callback", async () => {
    const onSaveExit = vi.fn();
    render(<GuardInterceptCard open onKeepGoing={() => {}} onSaveExit={onSaveExit} />);
    click(document.querySelector('[data-testid="focus-guard-save-exit"]')!);
    await act(async () => {});
    expect(onSaveExit).toHaveBeenCalledOnce();
  });

  it("moves focus to the heading on open (focus order: heading → Keep going)", () => {
    render(<GuardInterceptCard open onKeepGoing={() => {}} />);
    act(() => {
      /* flush the rAF focus */
    });
    const heading = document.body.querySelector("h2")!;
    expect(heading.textContent).toBe(guardCopy.title);
    expect(heading.getAttribute("tabindex")).toBe("-1");
  });

  it("strict mode copy matches tab-level enforcement and never claims the lesson stays open (A-5)", () => {
    render(
      <GuardInterceptCard
        open
        mode="strict"
        onKeepGoing={() => {}}
        onAskUnlock={async () => ({ notified: true, throttled: false })}
      />,
    );
    const dialog = document.body.querySelector('[role="dialog"]')!;
    const text = (dialog.textContent ?? "").toLowerCase();
    expect(text).not.toContain("stays open");
    expect(text).toContain("finish the lesson");
    expect(text).not.toContain("tab");
    expect(text).toContain("grown-up");
    expect(text).toContain("ask your grown-up to help you leave");
    expect(text).not.toContain("told");

    const policyStrict = (
      enMessages as { parent: { focus: { policy: { browserLock: { strict: string } } } } }
    ).parent.focus.policy.browserLock.strict.toLowerCase();
    expect(policyStrict).not.toContain("stays open");
    expect(policyStrict).toContain("the tab can still close");
    expect(policyStrict).toContain("requires a parent");
    expect(policyStrict).toContain("check focus center");
    expect(policyStrict).not.toContain("alerts you");
  });

  it("tears down the dialog and backdrop with no reload when an adult release settles the session on reconcile (A-6)", async () => {
    const baseSession: BrowserFocusSessionViewWire = {
      id: "bfs-a6-1",
      learnerId: "liam",
      operationId: "op-a6-1",
      browserContextId: "ctx-a6-1",
      sessionType: "tutor_lesson",
      sessionRef: "lesson-a6-1",
      scope: "tab",
      state: "active",
      outcome: null,
      releaseReason: null,
      lockMode: "strict",
      releaseRequestedAt: null,
      releasedBy: null,
      startedAt: new Date(Date.now() - 30_000).toISOString(),
      localDeadline: new Date(Date.now() + 30 * 60_000).toISOString(),
      lastSeenAt: new Date().toISOString(),
      settledAt: null,
    };

    const renderForSession = (session: BrowserFocusSessionViewWire) => {
      const open = guardDecision(browserGuardSnapshot(session)).block;
      act(() =>
        root!.render(
          <GuardInterceptCard
            open={open}
            mode={session.lockMode}
            onKeepGoing={() => {}}
            onAskUnlock={async () => ({ notified: true, throttled: false })}
          />,
        ),
      );
    };

    container = document.createElement("div");
    document.body.appendChild(container);
    root = createRoot(container);

    // Active strict session with card open and learner having asked a grown-up to unlock.
    renderForSession(baseSession);
    expect(document.body.querySelector('[data-testid="focus-guard-card"]')).toBeTruthy();
    click(document.body.querySelector('[data-testid="focus-guard-ask-unlock"]')!);
    await act(async () => {});
    expect(document.body.querySelector('[role="status"]')?.textContent).toContain("Your grown-up can see your request in Aivo.");
    expect(document.body.textContent).not.toContain("We let your grown-up know");

    // Reconcile adopts the adult-released session: dialog and backdrop disappear immediately, no reload.
    renderForSession({
      ...baseSession,
      state: "settled",
      outcome: "released",
      releaseReason: "adult_release",
      releasedBy: { actorId: "ppl-sarah", role: "parent" },
      settledAt: new Date().toISOString(),
    });
    expect(document.body.querySelector('[data-testid="focus-guard-card"]')).toBeNull();
    expect(document.body.querySelector('[role="dialog"]')).toBeNull();
    expect(document.body.querySelector('button[aria-hidden="true"]')).toBeNull();

    // If opened again later for a fresh active session, the previous unlock-requested status is cleared.
    renderForSession({ ...baseSession, id: "bfs-a6-2" });
    expect(document.body.querySelector('[data-testid="focus-guard-card"]')).toBeTruthy();
    expect(document.body.querySelector('[role="status"]')?.textContent).toBe("");
  });

  it("portals inside the learner access root so low stimulation, reduced motion, and reading font apply (F12 / FD-13)", () => {
    render(
      <div
        data-testid="learner-access-root"
        data-learner-lesson-shell=""
        data-low-stimulation="true"
        data-learner-reading-surface="dyslexia"
        className="shell-reduced-motion"
        style={{ ["--learner-font-family" as string]: "OpenDyslexic, sans-serif" }}
      >
        <GuardInterceptCard open mode="strict" onKeepGoing={() => {}} />
      </div>,
    );
    const accessRoot = document.querySelector('[data-testid="learner-access-root"]')!;
    const card = document.querySelector('[data-testid="focus-guard-card"]')!;
    expect(card).toBeTruthy();
    expect(accessRoot.contains(card)).toBe(true);
    expect(card.closest('[data-low-stimulation="true"]')).toBe(accessRoot);
    expect(card.closest(".shell-reduced-motion")).toBe(accessRoot);
    expect(card.closest('[data-learner-reading-surface="dyslexia"]')).toBe(accessRoot);
  });

  it("registers every guard action and emergency assist action for switch scanning (F12 / FD-03)", async () => {
    const pressSwitch = (key: "ArrowRight" | " ") =>
      act(() => {
        window.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
      });
    const scanToAndActivate = async (testId: string) => {
      for (let i = 0; i < 12; i += 1) {
        const el = document.querySelector(`[data-testid="${testId}"]`);
        if (el?.getAttribute("data-aac-highlighted") === "true") {
          pressSwitch(" ");
          await act(async () => {});
          return;
        }
        pressSwitch("ArrowRight");
      }
      throw new Error(`switch scanner never reached target ${testId}`);
    };

    const onKeepGoing = vi.fn();
    const onAskUnlock = vi.fn(async () => ({
      notified: true,
      throttled: false,
      releaseRequestedAt: "2026-12-14T12:00:00.000Z",
    }));
    const onEmergencyAssist = vi.fn();

    render(
      <LearnerAccessInputProvider inputMethodOverride="switch_2" enabledOverride>
        <GuardInterceptCard
          open
          mode="strict"
          learnerId="liam"
          onKeepGoing={onKeepGoing}
          onAskUnlock={onAskUnlock}
          onEmergencyAssist={onEmergencyAssist}
        />
      </LearnerAccessInputProvider>,
    );

    await scanToAndActivate("focus-guard-keep-going");
    expect(onKeepGoing).toHaveBeenCalledTimes(1);
    await scanToAndActivate("focus-guard-ask-unlock");
    expect(onAskUnlock).toHaveBeenCalledTimes(1);
    await scanToAndActivate("focus-calm-corner");
    expect(onEmergencyAssist).toHaveBeenCalledTimes(1);
    await scanToAndActivate("emergency-assist-button");
    expect(mockNotifyMyAdult).toHaveBeenCalledWith({ learnerId: "liam", reason: "get_my_adult" });

    const onAskAdult = vi.fn();
    const onSaveExit = vi.fn();
    render(
      <LearnerAccessInputProvider inputMethodOverride="switch_2" enabledOverride>
        <GuardInterceptCard
          open
          mode="save_and_exit"
          learnerId="liam"
          onKeepGoing={onKeepGoing}
          onAskAdult={onAskAdult}
          onSaveExit={onSaveExit}
          onEmergencyAssist={onEmergencyAssist}
        />
      </LearnerAccessInputProvider>,
    );

    await scanToAndActivate("focus-guard-ask-adult");
    expect(onAskAdult).toHaveBeenCalledTimes(1);
    await scanToAndActivate("focus-guard-save-exit");
    expect(onSaveExit).toHaveBeenCalledTimes(1);
  });

  it("keeps EmergencyAssist switch targets registered when a second instance mounts and unmounts (Finding 56(c))", async () => {
    const pressSwitch = (key: "ArrowRight" | " ") =>
      act(() => {
        window.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
      });
    const scanFirstInstanceAndActivate = async (testId: string) => {
      for (let i = 0; i < 12; i += 1) {
        const el = document.querySelector(`[data-testid="first-instance"] [data-testid="${testId}"]`);
        if (el?.getAttribute("data-aac-highlighted") === "true") {
          pressSwitch(" ");
          await act(async () => {});
          return;
        }
        pressSwitch("ArrowRight");
      }
      throw new Error(`first EmergencyAssist instance lost switch target ${testId}`);
    };

    const onCalmFirst = vi.fn();
    const renderPair = (showSecond: boolean) =>
      render(
        <LearnerAccessInputProvider inputMethodOverride="switch_2" enabledOverride>
          <div data-testid="first-instance">
            <EmergencyAssist
              learnerId="liam"
              placement="inline"
              showCalmCorner
              onEmergencyAssist={onCalmFirst}
            />
          </div>
          {showSecond ? (
            <div data-testid="second-instance">
              <EmergencyAssist learnerId="liam" placement="inline" showCalmCorner onEmergencyAssist={vi.fn()} />
            </div>
          ) : null}
        </LearnerAccessInputProvider>,
      );

    // Mount two instances together, then unmount the second (e.g. closing GuardInterceptCard
    // while a pinned EmergencyAssist remains mounted).
    renderPair(true);
    act(() =>
      root!.render(
        <LearnerAccessInputProvider inputMethodOverride="switch_2" enabledOverride>
          <div data-testid="first-instance">
            <EmergencyAssist
              learnerId="liam"
              placement="inline"
              showCalmCorner
              onEmergencyAssist={onCalmFirst}
            />
          </div>
        </LearnerAccessInputProvider>,
      ),
    );

    await scanFirstInstanceAndActivate("focus-calm-corner");
    expect(onCalmFirst).toHaveBeenCalledTimes(1);
    await scanFirstInstanceAndActivate("emergency-assist-button");
    expect(mockNotifyMyAdult).toHaveBeenCalledWith({ learnerId: "liam", reason: "get_my_adult" });
  });

  it("shows recorded unlock success whenever releaseRequestedAt is returned even when notified and throttled are false (Finding 38)", async () => {
    render(
      <GuardInterceptCard
        open
        mode="strict"
        onKeepGoing={() => {}}
        onAskUnlock={async () => ({
          notified: false,
          throttled: false,
          releaseRequestedAt: "2026-12-14T12:00:00.000Z",
        })}
      />,
    );
    click(document.querySelector('[data-testid="focus-guard-ask-unlock"]')!);
    await act(async () => {});
    const status = document.querySelector('[role="status"]')?.textContent ?? "";
    expect(status).toContain(guardCopy.unlockRequested);
    expect(status).not.toContain(guardCopy.unlockFailed);
  });
});
