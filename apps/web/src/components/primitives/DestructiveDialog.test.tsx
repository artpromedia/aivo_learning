// @vitest-environment jsdom
/**
 * DestructiveDialog (design board 1b, AC-03/AC-05):
 *   • two-stage: first activation arms (armed label + data-armed), the 5s
 *     timeout disarms, any other pointer interaction disarms, and only the
 *     armed activation confirms;
 *   • type-to-confirm: match is trimmed + case-sensitive; Enter submits only
 *     once matched; confirm stays disabled otherwise;
 *   • pending locks the dialog: Esc and backdrop are inert, cancel disabled;
 *   • error renders in the assertive live region and the typed text survives;
 *   • blockedReason swaps confirm UI for the amber reason card (visible
 *     reason, never a silently disabled control).
 */
(
  globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }
).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

vi.mock("next-intl", async () => {
  const messages = (await import("../../../messages/en.json"))
    .default as Record<string, unknown>;
  const lookup = (path: string): unknown =>
    path
      .split(".")
      .reduce<unknown>(
        (acc, part) =>
          acc && typeof acc === "object"
            ? (acc as Record<string, unknown>)[part]
            : undefined,
        messages,
      );
  return {
    useTranslations:
      (ns: string) => (key: string, vals?: Record<string, unknown>) => {
        const raw = lookup(`${ns}.${key}`);
        if (typeof raw !== "string")
          throw new Error(`Missing i18n key: ${ns}.${key}`);
        return raw.replace(/\{(\w+)\}/g, (_, name: string) =>
          String(vals?.[name] ?? `{${name}}`),
        );
      },
  };
});

import { DestructiveDialog } from "./DestructiveDialog";

let container: HTMLDivElement | null = null;
let root: Root | null = null;
afterEach(() => {
  vi.useRealTimers();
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
function rerender(el: React.ReactElement) {
  act(() => root!.render(el));
}
const click = (el: Element) =>
  act(() =>
    el.dispatchEvent(
      new MouseEvent("click", { bubbles: true, cancelable: true }),
    ),
  );
// The dialog portals to document.body — query there.
const buttonByText = (text: string) =>
  [...document.body.querySelectorAll("button")].find(
    (b) => (b.textContent ?? "").trim() === text,
  ) as HTMLButtonElement;
// The destructive confirm is an alertdialog (interrupting, response-required) —
// role="dialog" matches nothing here.
const dialogInput = () =>
  document.body.querySelector(
    'div[role="alertdialog"] input',
  ) as HTMLInputElement;
const typeInto = (input: HTMLInputElement, value: string) =>
  act(() => {
    const setter = Object.getOwnPropertyDescriptor(
      HTMLInputElement.prototype,
      "value",
    )!.set!;
    setter.call(input, value);
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
const pressEscape = () =>
  act(() =>
    document.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    ),
  );

const baseProps = {
  open: true,
  title: "Delete “My Quiz”?",
  confirmLabel: "Delete quiz",
  armedLabel: "Yes, delete draft",
  pendingLabel: "Deleting…",
};

describe("two-stage mode", () => {
  it("arms on first activation, confirms on the second, disarms after 5s", () => {
    vi.useFakeTimers();
    const onConfirm = vi.fn();
    render(
      <DestructiveDialog
        {...baseProps}
        confirmMode="two-stage"
        onClose={() => {}}
        onConfirm={onConfirm}
      />,
    );
    const confirm = buttonByText("Delete quiz");
    click(confirm);
    expect(onConfirm).not.toHaveBeenCalled(); // first activation only arms
    const armed = buttonByText("Yes, delete draft");
    expect(armed).toBeTruthy();
    expect(armed.getAttribute("data-armed")).toBe("true");

    act(() => {
      vi.advanceTimersByTime(5001);
    }); // 5s timeout disarms
    expect(buttonByText("Delete quiz")).toBeTruthy();
    expect(onConfirm).not.toHaveBeenCalled();

    click(buttonByText("Delete quiz"));
    click(buttonByText("Yes, delete draft"));
    expect(onConfirm).toHaveBeenCalledTimes(1); // armed activation confirms
  });

  it("any other pointer interaction disarms", () => {
    const onConfirm = vi.fn();
    render(
      <DestructiveDialog
        {...baseProps}
        confirmMode="two-stage"
        onClose={() => {}}
        onConfirm={onConfirm}
        impact={[{ lead: "3 questions", consequence: "will be deleted" }]}
      />,
    );
    click(buttonByText("Delete quiz"));
    expect(buttonByText("Yes, delete draft")).toBeTruthy();
    const row = document.body.querySelector('div[role="alertdialog"] li')!;
    // MouseEvent with the pointerdown type — jsdom lacks a PointerEvent ctor.
    act(() =>
      row.dispatchEvent(new MouseEvent("pointerdown", { bubbles: true })),
    );
    expect(buttonByText("Delete quiz")).toBeTruthy(); // back to the unarmed label
    expect(onConfirm).not.toHaveBeenCalled();
  });
});

describe("type-to-confirm mode", () => {
  const props = {
    ...baseProps,
    confirmMode: "type-to-confirm" as const,
    confirmText: "My Quiz",
    typeLabel: "Type the quiz title to confirm",
  };

  it("matches trimmed + case-sensitive; Enter submits only once matched", () => {
    const onConfirm = vi.fn();
    render(
      <DestructiveDialog {...props} onClose={() => {}} onConfirm={onConfirm} />,
    );
    const confirm = buttonByText("Delete quiz");
    expect(confirm.disabled).toBe(true);

    typeInto(dialogInput(), "my quiz"); // wrong case
    expect(buttonByText("Delete quiz").disabled).toBe(true);
    act(() =>
      dialogInput().dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
      ),
    );
    expect(onConfirm).not.toHaveBeenCalled();

    typeInto(dialogInput(), "  My Quiz  "); // trimmed exact
    expect(buttonByText("Delete quiz").disabled).toBe(false);
    act(() =>
      dialogInput().dispatchEvent(
        new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
      ),
    );
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });

  it("error goes to the assertive live region and typed text survives", () => {
    const onConfirm = vi.fn();
    render(
      <DestructiveDialog {...props} onClose={() => {}} onConfirm={onConfirm} />,
    );
    typeInto(dialogInput(), "My Quiz");
    rerender(
      <DestructiveDialog
        {...props}
        onClose={() => {}}
        onConfirm={onConfirm}
        error="Couldn’t delete the quiz"
      />,
    );
    const live = document.body.querySelector(
      '[role="alert"][aria-live="assertive"]',
    )!;
    expect(live.textContent).toContain("Couldn’t delete the quiz");
    expect(dialogInput().value).toBe("My Quiz"); // draft byte-identical
    expect(buttonByText("Delete quiz").disabled).toBe(false); // confirm doubles as Retry
  });
});

describe("pending lock + blocked card", () => {
  it("pending: Esc and backdrop are inert, cancel disabled, spinner label shows", () => {
    const onClose = vi.fn();
    render(
      <DestructiveDialog
        {...baseProps}
        confirmMode="two-stage"
        pending
        onClose={onClose}
        onConfirm={() => {}}
      />,
    );
    expect(buttonByText("Deleting…")).toBeTruthy();
    pressEscape();
    expect(onClose).not.toHaveBeenCalled();
    const backdrop = document.body.querySelector(
      ".fixed.inset-0",
    ) as HTMLElement;
    act(() =>
      backdrop.dispatchEvent(new MouseEvent("mousedown", { bubbles: true })),
    );
    expect(onClose).not.toHaveBeenCalled();
    expect(buttonByText("Cancel").disabled).toBe(true);
  });

  it("Esc closes normally when NOT pending", () => {
    const onClose = vi.fn();
    render(
      <DestructiveDialog
        {...baseProps}
        confirmMode="two-stage"
        onClose={onClose}
        onConfirm={() => {}}
      />,
    );
    pressEscape();
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("blockedReason renders the amber card and no confirm button", () => {
    render(
      <DestructiveDialog
        {...baseProps}
        confirmMode="two-stage"
        onClose={() => {}}
        onConfirm={() => {}}
        blockedReason="This quiz is live for students. Unpublish or archive it first — a published quiz can’t be deleted."
      />,
    );
    expect(document.body.textContent).toContain(
      "Unpublish or archive it first",
    );
    expect(buttonByText("Delete quiz")).toBeUndefined();
    expect(buttonByText("Close")).toBeTruthy(); // the only way out is explained, not hidden
  });

  it("a re-gate to blocked drops a live arm — data-state says blocked, never armed (AC-05)", () => {
    render(
      <DestructiveDialog
        {...baseProps}
        confirmMode="two-stage"
        dataState="confirmable"
        onClose={() => {}}
        onConfirm={() => {}}
      />,
    );
    click(buttonByText("Delete quiz")); // arm
    const root = () => document.body.querySelector('div[role="alertdialog"]')!;
    expect(root().getAttribute("data-state")).toBe("armed");

    // The 409 path: the refreshed impact reports published → blocked.
    rerender(
      <DestructiveDialog
        {...baseProps}
        confirmMode="two-stage"
        dataState="blocked"
        onClose={() => {}}
        onConfirm={() => {}}
        blockedReason="Published now — cannot delete."
      />,
    );
    expect(root().getAttribute("data-state")).toBe("blocked");
    expect(buttonByText("Delete quiz")).toBeUndefined();
    expect(buttonByText("Yes, delete draft")).toBeUndefined();
  });
});
