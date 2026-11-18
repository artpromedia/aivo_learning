// @vitest-environment jsdom
/**
 * FocusEntitlementCard & FocusDevicesCard honest tier availability tests.
 *
 * Verifies parents see honest `Aivo Focus Guard Only` (`guard_only`) copy
 * whenever iOS shields, Android screen pinning, or Managed Android lock-task
 * flags are disabled for the tenant, and never see a checkout CTA when
 * `focusSessions` or `STRIPE_PRICE_FOCUS` is unavailable.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { afterEach, describe, expect, it, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import enMessages from "../../../../messages/en.json";
import type { FocusEntitlementWire } from "@/lib/api/wire/billing";
import type { FocusDeviceWire } from "@/lib/api/wire/focus";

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

const mockWire: FocusEntitlementWire = {
  displayPrice: "$9.99/month",
  cancelAtPeriodEnd: false,
  resolution: {
    granted: false,
    decision: "denied",
    source: "none",
    status: null,
    validUntil: null,
    reconciliationDelayed: false,
  },
  manage: {
    origin: null,
    managedOn: null,
    manageUrl: null,
  },
};

vi.mock("@/lib/api", () => ({
  getFocusEntitlement: vi.fn(async () => ({ ok: true, status: "success", data: mockWire })),
  startFocusAddonCheckout: vi.fn(),
  removeFocusDevice: vi.fn(),
}));

vi.mock("@/lib/api/useResult", () => ({
  useResult: () => ({
    status: "success" as const,
    data: mockWire,
    error: null,
    reload: vi.fn(),
  }),
}));

import { FocusRolloutProvider, type FocusRolloutUiState } from "./FocusRolloutContext";
import { FocusEntitlementCard } from "./FocusEntitlementCard";
import { FocusDevicesCard } from "./FocusDevicesCard";

const catalog = enMessages as {
  focus: { capability: Record<string, string> };
  parent: {
    focus: {
      reason: { rollout: string };
      entitlement: { purchase: { cta: string; failed: string } };
      devices: {
        ios: { shieldCounts: string; privacyNote: string };
        android: { managedOption: string; locked: string };
      };
    };
  };
};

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

const byTestId = (id: string) => container!.querySelector(`[data-testid="${id}"]`)?.textContent ?? "";
const text = () => container!.textContent ?? "";

const sampleDevices: FocusDeviceWire[] = [
  {
    id: "dev-ios-1",
    name: "Liam iPad",
    platform: "ios",
    deviceClass: "tablet",
    managementMode: "ios_unsupervised",
    capability: "ios_family_controls",
    capabilityStatus: "verified",
    setupState: "setup_pending",
    needsAttentionReason: null,
    entitlementSource: "addon",
    isDeviceOwner: false,
    lockTaskState: null,
    iosAuthorization: "approved_child",
    guidedAccess: null,
    iosSelection: { apps: 5, categories: 3, domains: 2 },
    appVersion: "4.2.0",
    osVersion: "18.1",
    aivoosVersion: null,
    policyVersionApplied: 1,
    policyChecksumApplied: "abc",
    lastHeartbeatAt: new Date().toISOString(),
    lastFocusTestAt: new Date().toISOString(),
    lastFocusTestPassed: true,
    linkedAt: new Date().toISOString(),
  },
  {
    id: "dev-android-1",
    name: "Liam Galaxy Tab",
    platform: "android",
    deviceClass: "tablet",
    managementMode: "android_unmanaged",
    capability: "android_screen_pinning",
    capabilityStatus: "verified",
    setupState: "setup_pending",
    needsAttentionReason: null,
    entitlementSource: "addon",
    isDeviceOwner: false,
    lockTaskState: "LOCK_TASK_MODE_LOCKED",
    iosAuthorization: null,
    guidedAccess: null,
    iosSelection: null,
    appVersion: "4.2.0",
    osVersion: "14",
    aivoosVersion: null,
    policyVersionApplied: 1,
    policyChecksumApplied: "abc",
    lastHeartbeatAt: new Date().toISOString(),
    lastFocusTestAt: new Date().toISOString(),
    lastFocusTestPassed: true,
    linkedAt: new Date().toISOString(),
  },
];

describe("FocusEntitlementCard & FocusDevicesCard rollout truthfulness", () => {
  it("shows Aivo Focus Guard Only for disabled native tiers and never promises iOS shields or Android lock-task", () => {
    const guardOnlyRollout: FocusRolloutUiState = {
      focusSessions: true,
      focusSessionV2Protocol: true,
      focusIosShields: false,
      focusAndroidPinning: false,
      focusManagedAndroid: false,
      checkoutConfigured: true,
    };

    render(
      <FocusRolloutProvider value={guardOnlyRollout}>
        <FocusEntitlementCard learnerId="liam" tenantId="t1" learnerName="Liam" />
        <FocusDevicesCard learnerId="liam" learnerName="Liam" devices={sampleDevices} history={[]} onChanged={() => {}} />
      </FocusRolloutProvider>,
    );

    const guardLabel = catalog.focus.capability.in_app_focus_only;
    expect(byTestId("focus-tier-ios")).toContain(guardLabel);
    expect(byTestId("focus-tier-ios")).not.toContain(catalog.focus.capability.ios_family_controls);
    expect(byTestId("focus-tier-android")).toContain(guardLabel);
    expect(byTestId("focus-tier-android")).not.toContain(catalog.focus.capability.android_screen_pinning);
    expect(byTestId("focus-tier-managed-android")).toContain(`: ${guardLabel}`);

    // Linked devices clamp to Guard Only (●●○○○), omit iOS shield counts, omit Android locked claim, and hide managed Android option.
    expect(text()).not.toContain("5 apps");
    expect(text()).not.toContain(catalog.parent.focus.devices.android.locked);
    expect(text()).not.toContain(catalog.parent.focus.devices.android.managedOption);
    expect(text()).toContain(catalog.parent.focus.entitlement.purchase.cta);
  });

  it("surfaces native capability labels and Managed Android option when tier flags are enabled", () => {
    const fullRollout: FocusRolloutUiState = {
      focusSessions: true,
      focusSessionV2Protocol: true,
      focusIosShields: true,
      focusAndroidPinning: true,
      focusManagedAndroid: true,
      checkoutConfigured: true,
    };

    render(
      <FocusRolloutProvider value={fullRollout}>
        <FocusEntitlementCard learnerId="liam" tenantId="t1" learnerName="Liam" />
        <FocusDevicesCard learnerId="liam" learnerName="Liam" devices={sampleDevices} history={[]} onChanged={() => {}} />
      </FocusRolloutProvider>,
    );

    expect(byTestId("focus-tier-ios")).toContain(catalog.focus.capability.ios_family_controls);
    expect(byTestId("focus-tier-android")).toContain(catalog.focus.capability.android_screen_pinning);
    expect(text()).toContain(catalog.parent.focus.devices.ios.privacyNote);
    expect(text()).toContain(catalog.parent.focus.devices.android.managedOption);
  });

  it("hides web purchase CTA when focusSessions is false or checkout price is unconfigured", () => {
    render(
      <FocusRolloutProvider
        value={{
          focusSessions: false,
          focusSessionV2Protocol: true,
          focusIosShields: false,
          focusAndroidPinning: false,
          focusManagedAndroid: false,
          checkoutConfigured: true,
        }}
      >
        <FocusEntitlementCard learnerId="liam" tenantId="t1" learnerName="Liam" />
      </FocusRolloutProvider>,
    );
    expect(text()).toContain(catalog.parent.focus.reason.rollout);
    expect(text()).not.toContain(catalog.parent.focus.entitlement.purchase.cta);

    render(
      <FocusRolloutProvider
        value={{
          focusSessions: true,
          focusSessionV2Protocol: true,
          focusIosShields: false,
          focusAndroidPinning: false,
          focusManagedAndroid: false,
          checkoutConfigured: false,
        }}
      >
        <FocusEntitlementCard learnerId="liam" tenantId="t1" learnerName="Liam" />
      </FocusRolloutProvider>,
    );
    expect(byTestId("focus-checkout-unavailable")).toContain(catalog.parent.focus.entitlement.purchase.failed);
    expect(text()).not.toContain(catalog.parent.focus.entitlement.purchase.cta);
  });
});
