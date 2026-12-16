// @vitest-environment jsdom
/**
 * /parent/focus and the parent layout follow the tenant's resolved Focus
 * rollout. Focus on: the Focus Center. Focus off: the route still answers
 * (notifications and Stripe returns land here) with the paused view, and the
 * layout hands every parent page the same rollout (nav entry, add-on card).
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

const flags = vi.hoisted(() => ({ focusSessions: true, family: false }));
vi.mock("@/server/services/tenant-flags", () => ({
  resolveWebTenantFlags: vi.fn(async (tenantId: string) => ({
    oneProductFamily: tenantId === "family" && flags.family,
  })),
}));
vi.mock("@/server/services/focus/rollout", () => ({
  resolveFocusTenantRollout: vi.fn(async () => ({
    focusSessions: flags.focusSessions,
    focusSessionV2Protocol: flags.focusSessions,
    focusIosShields: false,
    focusAndroidPinning: false,
    focusManagedAndroid: false,
    globallyKilled: false,
  })),
}));
vi.mock("next/navigation", () => ({ redirect: vi.fn(() => { throw new Error("redirect"); }) }));
vi.mock("@/lib/auth/session", () => ({
  getSession: vi.fn(async () => ({ userId: "p-1", role: "parent", tenantId: "family" })),
  getCurrentUser: vi.fn(async () => ({ id: "p-1", role: "parent", tenantId: "family" })),
  requireRole: vi.fn(async () => ({ user: { id: "p-1", role: "parent", tenantId: "family" }, allowed: true })),
}));
vi.mock("@/lib/auth/access-entry", () => ({ accessEntryEnabled: () => false }));
vi.mock("@/components/shell/RoleDenied", () => ({ RoleDenied: () => <p>denied</p> }));
vi.mock("@/components/parent/views/FocusCenterView", () => ({
  FocusCenterView: () => <p data-view="center">center</p>,
}));
vi.mock("@/components/parent/focus/FocusPausedView", () => ({
  FocusPausedView: ({ initialLearnerId }: { initialLearnerId?: string }) => (
    <p data-view="paused" data-learner={initialLearnerId ?? ""}>
      paused
    </p>
  ),
}));
vi.mock("@/components/parent/ParentShell", () => ({
  ParentShell: ({ children }: { children: React.ReactNode }) => <RolloutProbe shell="classic">{children}</RolloutProbe>,
}));
vi.mock("@/components/family/FamilyWorkspace", () => ({
  ParentWorkspace: ({ children }: { children: React.ReactNode }) => <RolloutProbe shell="family">{children}</RolloutProbe>,
}));

import { useFocusRollout } from "@/components/parent/focus/FocusRolloutContext";
import ParentFocusPage from "../page";
import ParentLayout from "../../layout";

let root: Root | null = null;
let host: HTMLDivElement | null = null;
beforeEach(() => {
  vi.stubEnv("STRIPE_PRICE_FOCUS", "price_test");
});
afterEach(() => {
  act(() => root?.unmount());
  host?.remove();
  root = null;
  host = null;
  vi.unstubAllEnvs();
});

function mount(node: React.ReactNode): HTMLDivElement {
  host = document.createElement("div");
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root!.render(node));
  return host;
}

async function page(focusSessions: boolean, learner?: string): Promise<HTMLDivElement> {
  flags.focusSessions = focusSessions;
  return mount(await ParentFocusPage({ searchParams: Promise.resolve({ learner }) }));
}

function RolloutProbe({ shell, children }: { shell: string; children: React.ReactNode }) {
  const rollout = useFocusRollout();
  return (
    <div data-shell={shell} data-shell-focus={String(rollout.focusSessions)} data-shell-checkout={String(rollout.checkoutConfigured)}>
      {children}
    </div>
  );
}

async function layout(focusSessions: boolean): Promise<HTMLDivElement> {
  flags.focusSessions = focusSessions;
  const el = mount(await ParentLayout({ children: <p>child</p> }));
  expect(el.querySelector("[data-shell]")?.getAttribute("data-shell")).toBe(flags.family ? "family" : "classic");
  return el;
}

describe("/parent/focus × Focus rollout", () => {
  it("Focus on: renders the Focus Center", async () => {
    const el = await page(true);
    expect(el.querySelector('[data-view="center"]')).not.toBeNull();
    expect(el.querySelector('[data-view="paused"]')).toBeNull();
  });

  it("Focus off: still routable, renders the paused view and keeps the ?learner= deep link", async () => {
    const el = await page(false, "liam");
    expect(el.querySelector('[data-view="center"]')).toBeNull();
    expect(el.querySelector('[data-view="paused"]')?.getAttribute("data-learner")).toBe("liam");
  });
});

describe.each([false, true])("parent layout × Focus rollout (family switch %s)", (family) => {
  beforeEach(() => {
    flags.family = family;
  });

  it("Focus on: every parent page reads Focus on", async () => {
    const el = await layout(true);
    expect(el.querySelector("[data-shell-focus]")?.getAttribute("data-shell-focus")).toBe("true");
    expect(el.querySelector("[data-shell-checkout]")?.getAttribute("data-shell-checkout")).toBe("true");
  });

  it("Focus off: every parent page reads Focus off (nav entry and add-on card follow it)", async () => {
    const el = await layout(false);
    expect(el.querySelector("[data-shell-focus]")?.getAttribute("data-shell-focus")).toBe("false");
    expect(el.textContent).toContain("child");
  });
});
