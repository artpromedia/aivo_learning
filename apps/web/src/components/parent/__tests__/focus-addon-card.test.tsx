// @vitest-environment jsdom
/**
 * FocusAddonCard on the billing surfaces follows the tenant's Focus rollout:
 * Focus on keeps today's price + purchase; Focus off shows no price and no
 * purchase action — a learner who holds Focus gets only the paused note and
 * the Focus Center link, everyone else no card.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { afterEach, describe, expect, it, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import enMessages from "../../../../messages/en.json";
import type { FocusEntitlementWire } from "@/lib/api/wire/billing";

vi.mock("next-intl", () => {
  const lookup = (path: string): unknown =>
    path
      .split(".")
      .reduce<unknown>(
        (acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined),
        enMessages as Record<string, unknown>,
      );
  return {
    useTranslations: (ns?: string) => (key: string, vals?: Record<string, unknown>) => {
      const full = ns ? `${ns}.${key}` : key;
      const raw = lookup(full);
      if (typeof raw !== "string") throw new Error(`Missing i18n key: ${full}`);
      return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
    },
  };
});
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}));
vi.mock("@/lib/errors/useErrorText", () => ({ useErrorText: () => (_: unknown, fallback: string) => fallback }));

const state = vi.hoisted(() => ({ wire: null as FocusEntitlementWire | null }));
vi.mock("@/lib/api", () => ({ getFocusEntitlement: vi.fn(), startFocusAddonCheckout: vi.fn() }));
vi.mock("@/lib/api/useResult", () => ({
  useResult: () => ({ status: "success" as const, data: state.wire, error: null, reload: vi.fn() }),
}));

import { FocusRolloutProvider, type FocusRolloutUiState } from "../focus/FocusRolloutContext";
import { FocusAddonCard } from "../FocusAddonCard";

const PRICE = "$9.99/month";
const msgs = enMessages as unknown as {
  parent: { focus: { entitlement: { purchase: { cta: string } }; paused: { addonNote: string } } };
};

function wire(granted: boolean): FocusEntitlementWire {
  return {
    displayPrice: PRICE,
    cancelAtPeriodEnd: false,
    resolution: {
      granted,
      decision: granted ? "granted" : "denied",
      source: granted ? "stripe" : "none",
      status: granted ? "active" : null,
      validUntil: null,
      reconciliationDelayed: false,
    },
    manage: { origin: granted ? "web" : null, managedOn: null, manageUrl: null },
  };
}

function rollout(focusSessions: boolean, over: Partial<FocusRolloutUiState> = {}): FocusRolloutUiState {
  return {
    focusSessions,
    focusSessionV2Protocol: focusSessions,
    focusIosShields: focusSessions,
    focusAndroidPinning: focusSessions,
    focusManagedAndroid: focusSessions,
    checkoutConfigured: true,
    ...over,
  };
}

let root: Root | null = null;
let host: HTMLDivElement | null = null;
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null;
  host = null;
});

function render(value: FocusRolloutUiState, ent: FocusEntitlementWire): HTMLDivElement {
  state.wire = ent;
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() =>
    root!.render(
      <FocusRolloutProvider value={value}>
        <FocusAddonCard learnerId="liam" tenantId="family" />
      </FocusRolloutProvider>,
    ),
  );
  return host;
}

describe("FocusAddonCard × Focus rollout", () => {
  it("Focus on: an unpurchased learner sees the price and the purchase action", () => {
    const el = render(rollout(true), wire(false));
    expect(el.textContent).toContain(PRICE);
    expect(el.textContent).toContain(msgs.parent.focus.entitlement.purchase.cta);
  });

  it("Focus off: an unpurchased learner sees no card — no price, no purchase action", () => {
    const el = render(rollout(false), wire(false));
    expect(el.textContent).not.toContain(PRICE);
    expect(el.textContent).not.toContain(msgs.parent.focus.entitlement.purchase.cta);
    expect(el.querySelector("button")).toBeNull();
    expect(el.innerHTML).toBe("");
  });

  it("Focus off: a learner who holds Focus gets the paused note and the Focus Center link, never a price", () => {
    const el = render(rollout(false), wire(true));
    expect(el.textContent).toContain(msgs.parent.focus.paused.addonNote);
    expect(el.textContent).not.toContain(PRICE);
    expect(el.querySelector("button")).toBeNull();
    expect(el.querySelector('a[href="/parent/focus?learner=liam"]')).not.toBeNull();
  });

  it("Focus on without a configured Focus price: no purchase action (same rule as the Focus Center)", () => {
    const el = render(rollout(true, { checkoutConfigured: false }), wire(false));
    expect(el.textContent).not.toContain(msgs.parent.focus.entitlement.purchase.cta);
  });
});
