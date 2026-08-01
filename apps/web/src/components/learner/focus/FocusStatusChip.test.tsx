// @vitest-environment jsdom
/**
 * FocusStatusChip — the lesson-header Focus pill.
 *   • renders ONLY while a session is genuinely active (null/settled/past
 *     deadline render nothing — the header is unchanged when Focus is absent);
 *   • the tier label comes from the contract label key (focus.capability.*)
 *     resolved through the message catalog — never hardcoded English;
 *   • an unverified capability shows the honest Guard-Only label;
 *   • time left renders and the whole chip is a status region.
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

import { FocusStatusChip } from "./FocusStatusChip";
import type { WebFocusSessionSnapshot } from "@/lib/focus/guard";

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

const messages = enMessages as { focus: { capability: Record<string, string> }; learner: { focus: { chip: Record<string, string> } } };

describe("FocusStatusChip", () => {
  it("renders nothing without an active session", () => {
    render(<FocusStatusChip session={null} />);
    expect(document.body.querySelector('[role="status"]')).toBeNull();
    render(<FocusStatusChip session={session({ state: "settled" })} />);
    expect(document.body.querySelector('[role="status"]')).toBeNull();
    render(<FocusStatusChip session={session({ localDeadline: new Date(Date.now() - 1000).toISOString() })} />);
    expect(document.body.querySelector('[role="status"]')).toBeNull();
  });

  it("renders the catalog tier label for the VERIFIED capability", () => {
    render(<FocusStatusChip session={session()} />);
    const chip = document.body.querySelector('[role="status"]')!;
    expect(chip).toBeTruthy();
    expect(chip.textContent).toContain(messages.focus.capability.ios_family_controls);
    expect(chip.textContent).toContain(messages.learner.focus.chip.on);
  });

  it("shows the honest Guard-Only label when nothing was platform-verified", () => {
    render(<FocusStatusChip session={session({ verifiedCapability: null })} />);
    const chip = document.body.querySelector('[role="status"]')!;
    expect(chip.textContent).toContain(messages.focus.capability.in_app_focus_only);
  });

  it("announces tier + minutes to screen readers", () => {
    render(<FocusStatusChip session={session()} />);
    const chip = document.body.querySelector('[role="status"]')!;
    const label = chip.getAttribute("aria-label") ?? "";
    expect(label).toContain(messages.focus.capability.ios_family_controls);
    expect(label).toMatch(/12 minutes left/);
  });

  it("renders nothing for an unknown capability value (no guessed claims)", () => {
    render(<FocusStatusChip session={session({ verifiedCapability: "quantum_lock" })} />);
    expect(document.body.querySelector('[role="status"]')).toBeNull();
  });
});
