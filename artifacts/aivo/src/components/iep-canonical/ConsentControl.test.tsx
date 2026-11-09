// @vitest-environment jsdom
/**
 * ConsentControl — 04-components.md rule: "grant and decline are visually
 * equal; no default selection; no dark patterns; revocation always
 * available afterwards; decline records without friction."
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import type { ConsentWire } from "@/lib/api/iepCanonical";

// The control's labels come from the catalog (D01: no hard-coded copy in the
// named components) — the REAL translator over messages/en.json, throwing on
// a missing key, so the assertions below read production `en` copy.
vi.mock("next-intl", async () => {
  const actual = await vi.importActual<typeof import("next-intl")>("next-intl");
  const messages = (await import("../../../messages/en.json")).default;
  return {
    useTranslations: (ns?: string) =>
      actual.createTranslator({
        locale: "en",
        messages: messages as never,
        namespace: ns as never,
        onError: (error) => {
          throw error;
        },
        getMessageFallback: ({ namespace, key }) => {
          throw new Error(`Missing i18n key: ${namespace}.${key}`);
        },
      }),
  };
});

import { ConsentControl } from "./ConsentControl";

let container: HTMLDivElement | null = null;
let root: Root | null = null;
afterEach(() => {
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
});
function render(el: React.ReactElement) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root!.render(el));
}
function click(el: Element) {
  act(() => el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true })));
}

const pendingConsent: ConsentWire = {
  id: "c1",
  learnerId: "l1",
  planId: "p1",
  kind: "initial_services",
  state: "pending",
  consentText: "Consent to begin initial special-education services.",
  requestedAt: "2026-08-01T00:00:00Z",
  decidedAt: null,
  decidedByPersonId: null,
  decisionMethod: null,
  revokedAt: null,
  revocationReason: null,
  language: "en",
};

describe("ConsentControl — grant/decline equal weight, no default", () => {
  it("renders both a grant and a decline button for a pending consent", () => {
    render(<ConsentControl consent={pendingConsent} onGrant={() => {}} onDecline={() => {}} />);
    const buttons = Array.from(container!.querySelectorAll("button")).filter((b) => /grant consent|decline/i.test(b.textContent ?? ""));
    expect(buttons).toHaveLength(2);
  });

  it("grant and decline share the identical size/weight class contract — neither reads as the recommended choice", () => {
    render(<ConsentControl consent={pendingConsent} onGrant={() => {}} onDecline={() => {}} />);
    const grant = Array.from(container!.querySelectorAll("button")).find((b) => /grant consent/i.test(b.textContent ?? ""))!;
    const decline = Array.from(container!.querySelectorAll("button")).find((b) => /decline/i.test(b.textContent ?? ""))!;
    // Same structural class list (border-2, same padding/sizing/font-weight utility set) —
    // only the color-naming utility differs, and even that is overridden by an explicit
    // per-action inline style so no Tailwind class ordering advantages either button.
    const normalize = (cls: string) => cls.split(/\s+/).filter((c) => !/emerald|slate/.test(c)).sort().join(" ");
    expect(normalize(grant.className)).toBe(normalize(decline.className));
  });

  it("no default: neither button is autofocused or pre-selected", () => {
    render(<ConsentControl consent={pendingConsent} onGrant={() => {}} onDecline={() => {}} />);
    expect(document.activeElement === container || document.activeElement === document.body).toBe(true);
    const buttons = container!.querySelectorAll("button");
    buttons.forEach((b) => expect(b.hasAttribute("autofocus")).toBe(false));
  });

  it("grant and decline each fire their own handler and nothing else", () => {
    const onGrant = vi.fn();
    const onDecline = vi.fn();
    render(<ConsentControl consent={pendingConsent} onGrant={onGrant} onDecline={onDecline} />);
    const grant = Array.from(container!.querySelectorAll("button")).find((b) => /grant consent/i.test(b.textContent ?? ""))!;
    click(grant);
    expect(onGrant).toHaveBeenCalledTimes(1);
    expect(onDecline).not.toHaveBeenCalled();
  });

  it("decline records with the SAME code path — no extra confirmation step before firing", () => {
    const onDecline = vi.fn();
    render(<ConsentControl consent={pendingConsent} onGrant={() => {}} onDecline={onDecline} />);
    const decline = Array.from(container!.querySelectorAll("button")).find((b) => /decline/i.test(b.textContent ?? ""))!;
    click(decline);
    expect(onDecline).toHaveBeenCalledTimes(1);
  });
});

describe("ConsentControl — granted state offers revocation", () => {
  it("shows a revoke link once granted, and requires a reason before confirming", () => {
    const granted: ConsentWire = { ...pendingConsent, state: "granted", decidedAt: "2026-08-02T00:00:00Z", decidedByPersonId: "u1" };
    const onRevoke = vi.fn();
    render(<ConsentControl consent={granted} onGrant={() => {}} onDecline={() => {}} onRevoke={onRevoke} />);
    const revokeLink = Array.from(container!.querySelectorAll("button")).find((b) => /revoke this consent/i.test(b.textContent ?? ""))!;
    click(revokeLink);
    const confirm = Array.from(container!.querySelectorAll("button")).find((b) => /confirm revoke/i.test(b.textContent ?? "")) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true); // no reason typed yet
    expect(onRevoke).not.toHaveBeenCalled();
  });
});
