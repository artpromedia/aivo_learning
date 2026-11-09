// @vitest-environment jsdom
/**
 * FocusReleaseRail — truthful remote-release rendering (board 1j).
 *   • "Released ✓" renders ONLY at platform_release_verified/completed;
 *   • requested/delivered/device_acknowledged stay pending wording;
 *   • timed_out/failed show retry + manual recovery + the lazy-expiry
 *     promise (no stranded child);
 *   • the status line is a polite live region.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { FOCUS_RELEASE_COMMAND_STATES } from "@aivo/focus-contract";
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

import { FocusReleaseRail } from "./FocusReleaseRail";

const releaseCopy = (enMessages as { parent: { focus: { release: { step: Record<string, string>; status: Record<string, string> } } } }).parent.focus.release;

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
const text = () => container!.textContent ?? "";

const RELEASED = "Released ✓";

describe("FocusReleaseRail", () => {
  it('says "Released ✓" ONLY at platform_release_verified / completed', () => {
    for (const state of FOCUS_RELEASE_COMMAND_STATES) {
      render(<FocusReleaseRail state={state} />);
      const claims = text().includes(RELEASED);
      const allowed = state === "platform_release_verified" || state === "completed";
      expect(claims, `state ${state} ${allowed ? "must" : "must NOT"} claim released`).toBe(allowed);
    }
  });

  it("pending states carry their honest status line", () => {
    for (const state of ["requested", "delivered", "device_acknowledged"] as const) {
      render(<FocusReleaseRail state={state} />);
      expect(text()).toContain(releaseCopy.status[state]);
    }
  });

  it("failures show retry + manual recovery + the lazy-expiry guarantee", () => {
    const onRetry = vi.fn();
    for (const state of ["timed_out", "failed"] as const) {
      render(<FocusReleaseRail state={state} onRetry={onRetry} />);
      expect(text()).toContain(releaseCopy.status[state]);
      const retry = [...container!.querySelectorAll("button")].find((b) => (b.textContent ?? "").includes("Try the release again"));
      expect(retry, state).toBeTruthy();
      expect(text()).toContain("Focus always releases itself");
    }
  });

  it("announces the status via a polite live region", () => {
    render(<FocusReleaseRail state="delivered" />);
    const live = container!.querySelector('[aria-live="polite"]');
    expect(live?.textContent).toContain(releaseCopy.status.delivered);
  });

  it("renders nothing for an unknown state (no invented rail position)", () => {
    render(<FocusReleaseRail state="warp_drive" />);
    expect(text()).toBe("");
  });
});
