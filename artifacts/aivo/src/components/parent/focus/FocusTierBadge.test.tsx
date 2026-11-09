// @vitest-environment jsdom
/**
 * FocusTierBadge — the 9 exhaustive status labels (board 1a).
 *   • a VERIFIED device renders its capability label from the catalog via
 *     capabilityLabelKey (never hardcoded English in the component);
 *   • non-verified statuses render the honest status label;
 *   • the dot scale renders only for verified tiers, per the board counts;
 *   • unknown enum values degrade to "Needs Attention" — never an invented
 *     protection claim.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { FOCUS_CAPABILITIES, FOCUS_CAPABILITY_STATUSES } from "@aivo/focus-contract";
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

import { FocusTierBadge } from "./FocusTierBadge";

const catalog = enMessages as { focus: { capability: Record<string, string>; capabilityStatus: Record<string, string> } };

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

describe("FocusTierBadge", () => {
  it("verified devices show the catalog capability label — for every capability", () => {
    for (const capability of FOCUS_CAPABILITIES) {
      render(<FocusTierBadge capability={capability} status="verified" />);
      expect(text(), capability).toContain(catalog.focus.capability[capability]);
    }
  });

  it("non-verified statuses show the honest status label — for every status", () => {
    for (const status of FOCUS_CAPABILITY_STATUSES.filter((s) => s !== "verified")) {
      render(<FocusTierBadge capability="android_screen_pinning" status={status} />);
      expect(text(), status).toContain(catalog.focus.capabilityStatus[status]);
      // A non-verified device must NOT carry a tier claim label.
      expect(text()).not.toContain(catalog.focus.capability.android_screen_pinning);
    }
  });

  it("renders the board dot scale for verified tiers", () => {
    render(<FocusTierBadge capability="aivoos_verified" status="verified" />);
    expect(text()).toContain("●●●●●");
    render(<FocusTierBadge capability="managed_android_lock_task" status="verified" />);
    expect(text()).toContain("●●●●○");
    render(<FocusTierBadge capability="android_screen_pinning" status="verified" />);
    expect(text()).toContain("●●●○○");
    render(<FocusTierBadge capability="ios_family_controls" status="verified" />);
    expect(text()).toContain("●●●○○");
    render(<FocusTierBadge capability="in_app_focus_only" status="verified" />);
    expect(text()).toContain("●●○○○");
  });

  it("no dots without verification", () => {
    render(<FocusTierBadge capability="aivoos_verified" status="testing" />);
    expect(text()).not.toContain("●");
  });

  it("unknown values degrade to Needs Attention — never an invented claim", () => {
    render(<FocusTierBadge capability="quantum_lock" status="mystery" />);
    expect(text()).toContain(catalog.focus.capabilityStatus.needs_attention);
  });
});
