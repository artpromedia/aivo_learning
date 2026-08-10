// @vitest-environment jsdom
/**
 * UnsavedGuardDialog (AC-11) — default focus is DETERMINISTIC:
 *   • when the guard opens, focus lands on "Keep editing" in the Modal's
 *     single on-open focus pass (no timer racing the modal's rAF — the race
 *     that used to leave the dialog panel focused on a slow frame);
 *   • a parent re-render with fresh callback identities (the normal case:
 *     inline closures) must NOT re-run the modal's open effect and steal
 *     focus back.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { UnsavedGuardDialog } from "./UnsavedGuardDialog";
import type { UnsavedGuard } from "./useUnsavedGuard";

vi.mock("next-intl", async () => {
  const messages = (await import("../../../messages/en.json")).default as Record<string, unknown>;
  const lookup = (path: string): unknown =>
    path.split(".").reduce<unknown>((acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined), messages);
  return {
    useTranslations: (ns: string) => (key: string) => {
      const raw = lookup(`${ns}.${key}`);
      if (typeof raw !== "string") throw new Error(`Missing i18n key: ${ns}.${key}`);
      return raw;
    },
  };
});

function makeGuard(overrides: Partial<UnsavedGuard> = {}): UnsavedGuard {
  return {
    confirming: true,
    request: vi.fn(),
    keepEditing: vi.fn(),
    discard: vi.fn(),
    ...overrides,
  };
}

let container: HTMLDivElement | null = null;
let root: Root | null = null;
afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
});

function mount(el: React.ReactElement) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root!.render(el));
}

/** The Modal focuses in a requestAnimationFrame; run it (plus stray timers). */
async function settleFocus() {
  await act(async () => {
    await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
    await new Promise((resolve) => setTimeout(resolve, 40));
    await new Promise((resolve) => requestAnimationFrame(() => resolve(null)));
  });
}

const keepButton = () =>
  Array.from(document.querySelectorAll("button")).find((b) => b.textContent === "Keep editing");

describe("UnsavedGuardDialog default focus", () => {
  it("focuses Keep editing on open — not the dialog panel", async () => {
    mount(<UnsavedGuardDialog guard={makeGuard()} />);
    await settleFocus();
    const keep = keepButton();
    expect(keep).toBeTruthy();
    expect(document.activeElement).toBe(keep);
    // The regression mode: the role=dialog panel (tabIndex -1) holding focus.
    expect(document.activeElement?.getAttribute("role")).not.toBe("dialog");
  });

  it("keeps that focus across a parent re-render with fresh callbacks", async () => {
    mount(<UnsavedGuardDialog guard={makeGuard()} />);
    await settleFocus();
    // New guard object, new closure identities, still confirming — the
    // modal's open effect must not re-run and pull focus off the button.
    act(() => root!.render(<UnsavedGuardDialog guard={makeGuard()} />));
    await settleFocus();
    expect(document.activeElement).toBe(keepButton());
  });
});
