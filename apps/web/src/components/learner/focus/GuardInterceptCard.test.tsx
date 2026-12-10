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

import { GuardInterceptCard } from "./GuardInterceptCard";

const guardCopy = (enMessages as { learner: { focus: { guard: Record<string, string> } } }).learner.focus.guard;

let container: HTMLDivElement | null = null;
let root: Root | null = null;
afterEach(() => {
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
    expect(document.body.textContent).toContain("We let your grown-up know");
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
    expect(text).toContain("can't stop the tab from closing");
    expect(text).toContain("grown-up");
    expect(text).toContain("told");

    const policyStrict = (
      enMessages as { parent: { focus: { policy: { browserLock: { strict: string } } } } }
    ).parent.focus.policy.browserLock.strict.toLowerCase();
    expect(policyStrict).not.toContain("stays open");
    expect(policyStrict).toContain("can't stop the tab from closing");
    expect(policyStrict).toContain("grown-up");
  });
});
