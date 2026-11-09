// @vitest-environment jsdom
/**
 * UnifiedStart (design contract screen A):
 *   • default framing is sign-in with a visible "create an account" toggle;
 *   • ?intent=signup swaps ONLY the framing (heading/subtitle/toggle) —
 *     same methods, no separate flow;
 *   • the toggle href preserves other query params (plan survives);
 *   • methods render ONLY from the capability snapshot (spec/03): uncertified
 *     means absent — never a disabled control — and every provider failure
 *     maps to a sanitized state with provider+stage analytics (spec/06).
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";

vi.mock("next-intl", async () => {
  const messages = (await import("../../../../messages/en.json")).default as Record<string, unknown>;
  const lookup = (path: string): unknown =>
    path
      .split(".")
      .reduce<unknown>(
        (acc, part) =>
          acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined,
        messages,
      );
  return {
    useTranslations: (ns: string) => (key: string, vals?: Record<string, unknown>) => {
      const raw = lookup(`${ns}.${key}`);
      if (typeof raw !== "string") throw new Error(`Missing i18n key: ${ns}.${key}`);
      return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
    },
  };
});

let search = "";
const push = vi.fn();
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(search),
  useRouter: () => ({ push, replace: vi.fn() }),
}));
vi.mock("next/link", () => ({
  // Spread every prop through — the capability tests assert data-testid.
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) =>
    React.createElement("a", { href, ...rest }, children),
}));
const authenticateWithPasskey = vi.fn();
const authenticateWithRedirect = vi.fn();
// Overridable per test: a LIVE Clerk session must skip the method list.
let mockSignedIn = false;
vi.mock("@clerk/nextjs/legacy", () => ({
  useSignIn: () => ({
    isLoaded: true,
    signIn: { authenticateWithRedirect, authenticateWithPasskey },
    setActive: vi.fn(),
  }),
}));
vi.mock("@clerk/nextjs", () => ({
  useAuth: () => ({ isLoaded: true, isSignedIn: mockSignedIn }),
}));
// The exchange phase's runner pulls the full @clerk/nextjs client — stubbed
// so the signed-in test can assert the handoff without jsdom Clerk bootstrap.
vi.mock("./ExchangeRunner", () => ({
  ExchangeRunner: () => React.createElement("div", { "data-testid": "exchange-runner" }),
}));
const trackAuthEvent = vi.fn();
vi.mock("@/lib/auth/analytics", () => ({
  trackAuthEvent: (...args: unknown[]) => trackAuthEvent(...args),
}));

import { UnifiedStart } from "./UnifiedStart";
import {
  defaultAuthCapabilities,
  resolveAuthCapabilities,
  type AuthCapabilities,
} from "@/lib/auth/capabilities";

/** All-methods-on snapshot (the pre-manifest dev posture, SMS flag on). */
function allOn(): AuthCapabilities {
  return resolveAuthCapabilities({
    clerkUiEnabled: true,
    smsFlag: true,
    socialFlag: true,
    manifestJson: null,
  });
}

class FakeClerkAPIResponseError extends Error {
  static kind = "ClerkAPIResponseError";
  errors: { code: string; message: string }[];
  constructor(code: string) {
    super(code);
    this.errors = [{ code, message: code }];
  }
}

let container: HTMLDivElement;
let root: Root;

function render(ui: React.ReactElement) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root.render(ui));
}

function openOtherWays() {
  const button = [...container.querySelectorAll("button")].find((node) =>
    node.textContent?.includes("Other ways"),
  )!;
  act(() => button.dispatchEvent(new MouseEvent("click", { bubbles: true })));
}

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  search = "";
  mockSignedIn = false;
});

describe("UnifiedStart with a live Clerk session (mid-exchange limbo)", () => {
  // Signed in to Clerk but not to AIVO (409 review dead end, closed tab):
  // /signin must hand straight to the exchange — every sign-in method against
  // an active session answers 400 session_exists (red-team 2026-08-24).
  it("skips the method list and renders the exchange runner", () => {
    mockSignedIn = true;
    render(React.createElement(UnifiedStart, { capabilities: allOn() }));
    expect(container.querySelector('[data-testid="exchange-runner"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="auth-clerk-start-screen"]')).toBeNull();
    expect(container.textContent).not.toContain("Continue with Google");
  });
});

describe("UnifiedStart intent framing", () => {
  it("defaults to sign-in framing with a visible create-account toggle", () => {
    render(React.createElement(UnifiedStart, { capabilities: allOn() }));
    expect(container.textContent).toContain("Sign in to Aivo Learning");
    expect(container.textContent).toContain("New here? Create an account");
    const toggle = [...container.querySelectorAll("a")].find((a) =>
      a.textContent?.includes("Create an account"),
    )!;
    expect(toggle.getAttribute("href")).toBe("/signin?intent=signup");
    expect(container.querySelector('[data-testid="auth-clerk-start-screen"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="auth-web-signup-open"]')).toBeNull();
    expect(container.querySelector('[data-testid="auth-clerk-email-method"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="auth-clerk-google"]')).not.toBeNull();
    expect(container.querySelector("button[aria-expanded='false']")?.textContent).toContain(
      "Other ways to sign in",
    );
  });

  it("signup intent swaps the framing and toggles back, preserving params", () => {
    search = "intent=signup&plan=pro";
    render(React.createElement(UnifiedStart, { capabilities: allOn() }));
    // auth.clerk.start.titleSignup — reworded by 6ff5639 (activation-v2) from
    // "Create your Aivo Learning account"; this assertion was left behind.
    expect(container.textContent).toContain("Create your family account");
    expect(container.textContent).toContain("Already have an account? Sign in");
    const toggle = [...container.querySelectorAll("a")].find((a) =>
      a.textContent?.includes("Sign in"),
    )!;
    expect(toggle.getAttribute("href")).toBe("/signin?plan=pro");
    // Same methods in both framings — no separate signup flow.
    expect(container.textContent).toContain("Continue");
    // The signup framing carries the cross-platform web-signup id (spec/11).
    expect(container.querySelector('[data-testid="auth-web-signup-open"]')).not.toBeNull();
  });
});

describe("UnifiedStart capability gating (spec/03)", () => {
  it("hides the phone method when the phone_code capability is not available", () => {
    const caps = allOn();
    caps.methods.phone_code = "disabled_by_policy";
    render(React.createElement(UnifiedStart, { capabilities: caps }));
    expect(container.textContent).not.toContain("Continue with phone");
    expect(container.querySelector('[data-testid="auth-clerk-phone-method"]')).toBeNull();
    render(React.createElement(UnifiedStart, { capabilities: allOn() }));
    openOtherWays();
    expect(container.querySelector('[data-testid="auth-clerk-phone-method"]')).not.toBeNull();
  });

  it("renders only certified providers — never a disabled control", () => {
    const caps = allOn();
    caps.methods.apple = "not_configured_in_clerk";
    caps.methods.microsoft = "temporarily_unavailable";
    render(React.createElement(UnifiedStart, { capabilities: caps }));
    expect(container.querySelector('[data-testid="auth-clerk-google"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="auth-clerk-apple"]')).toBeNull();
    expect(container.querySelector('[data-testid="auth-clerk-microsoft"]')).toBeNull();
    // No greyed-out remnants: every rendered button is enabled.
    for (const btn of container.querySelectorAll("button")) {
      expect(btn.disabled).toBe(false);
    }
  });

  it("collapses the provider block AND its divider when no provider is certified", () => {
    const caps = allOn();
    caps.methods.google = "not_configured_in_clerk";
    caps.methods.apple = "not_configured_in_clerk";
    caps.methods.microsoft = "not_configured_in_clerk";
    render(React.createElement(UnifiedStart, { capabilities: caps }));
    expect(container.querySelector('[data-testid="auth-clerk-google"]')).toBeNull();
    // The "or" divider goes with the provider block (not just the buttons).
    const dividers = [...container.querySelectorAll("span")].filter((s) => s.textContent === "or");
    expect(dividers).toHaveLength(0);
    // Baseline methods keep the list working.
    expect(container.textContent).toContain("Continue");
    openOtherWays();
    expect(container.textContent).toContain("Use a password instead");
  });

  it("shows the honest provider-outage banner when every provider is down at runtime", () => {
    const caps = resolveAuthCapabilities({
      clerkUiEnabled: true,
      smsFlag: true,
      socialFlag: true,
      manifestJson: JSON.stringify({
        schema: 1,
        generatedAt: new Date().toISOString(),
        methods: {
          phone_code: "ok",
          passkey: "ok",
          google: "unavailable",
          apple: "unavailable",
          microsoft: "unavailable",
        },
      }),
    });
    render(React.createElement(UnifiedStart, { capabilities: caps }));
    openOtherWays();
    expect(container.textContent).toContain(
      "Google, Apple and Microsoft sign-in are down right now",
    );
    // At least two working methods remain on screen (spec/15).
    expect(container.textContent).toContain("Continue");
    expect(container.textContent).toContain("Continue with phone");
  });

  it("keeps phone, password, SSO, and legacy sign-in behind an expanded disclosure", () => {
    render(React.createElement(UnifiedStart, { capabilities: allOn() }));
    const disclosure = [...container.querySelectorAll("button")].find((button) =>
      button.textContent?.includes("Other ways to sign in"),
    )!;
    expect(disclosure.getAttribute("aria-expanded")).toBe("false");
    expect(container.querySelector('[data-testid="auth-clerk-phone-method"]')).toBeNull();
    expect(container.querySelector('[data-testid="auth-clerk-password-link"]')).toBeNull();
    expect(container.querySelector('[data-testid="auth-clerk-sso-link"]')).toBeNull();
    expect(container.querySelector('[data-testid="auth-legacy-signin-link"]')).toBeNull();
    openOtherWays();
    expect(disclosure.getAttribute("aria-expanded")).toBe("true");
    expect(container.querySelector('[data-testid="auth-clerk-phone-method"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="auth-clerk-password-link"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="auth-clerk-sso-link"]')).not.toBeNull();
    expect(container.querySelector('[data-testid="auth-legacy-signin-link"]')).not.toBeNull();
  });

  it("defaults every optional method hidden when mounted without a snapshot", () => {
    render(React.createElement(UnifiedStart));
    expect(container.querySelector('[data-testid="auth-clerk-google"]')).toBeNull();
    expect(container.querySelector('[data-testid="auth-clerk-phone-method"]')).toBeNull();
    expect(container.textContent).toContain("Continue");
    // Parity: the component default IS defaultAuthCapabilities().
    expect(defaultAuthCapabilities().methods.google).toBe("disabled_by_policy");
  });
});

describe("UnifiedStart social failure mapping (spec/06)", () => {
  async function clickProvider(provider: string) {
    const btn = container.querySelector<HTMLButtonElement>(`[data-testid="auth-clerk-${provider}"]`)!;
    await act(async () => {
      btn.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
  }

  it("starts the redirect with the provider's exact strategy and records analytics", async () => {
    authenticateWithRedirect.mockResolvedValue(undefined);
    render(React.createElement(UnifiedStart, { capabilities: allOn() }));
    await clickProvider("google");
    expect(authenticateWithRedirect).toHaveBeenCalledWith(
      expect.objectContaining({ strategy: "oauth_google" }),
    );
    expect(trackAuthEvent).toHaveBeenCalledWith("auth_social_started", { provider: "google" });
    expect(sessionStorage.getItem("aivo_oauth_provider")).toBe("google");
  });

  it("renders canceled neutrally — no error styling, no failure language", async () => {
    authenticateWithRedirect.mockRejectedValue(new FakeClerkAPIResponseError("oauth_access_denied"));
    render(React.createElement(UnifiedStart, { capabilities: allOn() }));
    await clickProvider("google");
    expect(container.textContent).toContain("No problem — nothing was changed");
    expect(container.querySelector('[role="alert"]')).toBeNull(); // info tone only
    expect(trackAuthEvent).toHaveBeenCalledWith("auth_social_failed", {
      provider: "google",
      reason: "canceled",
      stage: "start",
    });
  });

  it("maps popup_blocked to the named fix, preserving the provider", async () => {
    authenticateWithRedirect.mockRejectedValue(new FakeClerkAPIResponseError("popup_blocked"));
    render(React.createElement(UnifiedStart, { capabilities: allOn() }));
    await clickProvider("apple");
    expect(container.textContent).toContain("Allow pop-ups for aivolearning.com to use Apple");
    expect(trackAuthEvent).toHaveBeenCalledWith("auth_social_failed", {
      provider: "apple",
      reason: "popup_blocked",
      stage: "start",
    });
  });

  it("maps rate limiting to the wait copy with alternatives", async () => {
    authenticateWithRedirect.mockRejectedValue(new FakeClerkAPIResponseError("too_many_requests"));
    render(React.createElement(UnifiedStart, { capabilities: allOn() }));
    await clickProvider("microsoft");
    expect(container.textContent).toContain("Too many tries");
    expect(trackAuthEvent).toHaveBeenCalledWith("auth_social_failed", {
      provider: "microsoft",
      reason: "rate_limited",
      stage: "start",
    });
  });

  it.each([
    ["oauth_provider_not_enabled", "provider_disabled"],
    ["oauth_missing_access_token", "credentials_missing"],
    ["invalid_redirect_url", "redirect_invalid"],
    ["totally_unknown_code", "service"],
  ])("maps %s to the generic recovery without leaking the raw error", async (code, reason) => {
    authenticateWithRedirect.mockRejectedValue(new FakeClerkAPIResponseError(code));
    render(React.createElement(UnifiedStart, { capabilities: allOn() }));
    await clickProvider("google");
    expect(container.textContent).toContain("That sign-in didn't complete");
    // The Clerk machine code never reaches the user.
    expect(container.textContent).not.toContain(code);
    expect(trackAuthEvent).toHaveBeenCalledWith("auth_social_failed", {
      provider: "google",
      reason,
      stage: "start",
    });
    act(() => root.unmount());
    container.remove();
    trackAuthEvent.mockClear();
  });
});

describe("UnifiedStart passkey entry", () => {
  it("offers passkey sign-in only when the browser supports WebAuthn", () => {
    const w = window as unknown as { PublicKeyCredential?: unknown };
    delete w.PublicKeyCredential;
    render(React.createElement(UnifiedStart, { capabilities: allOn() }));
    expect(container.textContent).not.toContain("Sign in with a passkey");
    act(() => root.unmount());
    container.remove();

    w.PublicKeyCredential = class {};
    render(React.createElement(UnifiedStart, { capabilities: allOn() }));
    openOtherWays();
    expect(container.textContent).toContain("Sign in with a passkey");
    delete w.PublicKeyCredential;
  });
});
