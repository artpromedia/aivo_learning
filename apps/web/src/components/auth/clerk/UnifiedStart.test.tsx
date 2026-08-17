// @vitest-environment jsdom
/**
 * UnifiedStart (design contract screen A):
 *   • default framing is sign-in with a visible "create an account" toggle;
 *   • ?intent=signup swaps ONLY the framing (heading/subtitle/toggle) —
 *     same methods, no separate flow;
 *   • the toggle href preserves other query params (plan survives);
 *   • smsEnabled=false hides the phone method entirely.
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
  useRouter: () => ({ push }),
}));
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) =>
    React.createElement("a", { href }, children),
}));
const authenticateWithPasskey = vi.fn();
vi.mock("@clerk/nextjs/legacy", () => ({
  useSignIn: () => ({
    isLoaded: true,
    signIn: { authenticateWithRedirect: vi.fn(), authenticateWithPasskey },
    setActive: vi.fn(),
  }),
}));
vi.mock("@/lib/auth/analytics", () => ({ trackAuthEvent: vi.fn() }));

import { UnifiedStart } from "./UnifiedStart";

let container: HTMLDivElement;
let root: Root;

function render(ui: React.ReactElement) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  act(() => root.render(ui));
}

afterEach(() => {
  act(() => root.unmount());
  container.remove();
  search = "";
});

describe("UnifiedStart intent framing", () => {
  it("defaults to sign-in framing with a visible create-account toggle", () => {
    render(React.createElement(UnifiedStart));
    expect(container.textContent).toContain("Sign in to Aivo Learning");
    expect(container.textContent).toContain("New here? Create an account");
    const toggle = [...container.querySelectorAll("a")].find((a) =>
      a.textContent?.includes("Create an account"),
    )!;
    expect(toggle.getAttribute("href")).toBe("/signin?intent=signup");
  });

  it("signup intent swaps the framing and toggles back, preserving params", () => {
    search = "intent=signup&plan=pro";
    render(React.createElement(UnifiedStart));
    expect(container.textContent).toContain("Create your Aivo Learning account");
    expect(container.textContent).toContain("Already have an account? Sign in");
    const toggle = [...container.querySelectorAll("a")].find((a) =>
      a.textContent?.includes("Sign in"),
    )!;
    expect(toggle.getAttribute("href")).toBe("/signin?plan=pro");
    // Same methods in both framings — no separate signup flow.
    expect(container.textContent).toContain("Continue with email");
  });

  it("hides the phone method when SMS is off", () => {
    render(React.createElement(UnifiedStart, { smsEnabled: false }));
    expect(container.textContent).not.toContain("Continue with phone");
    render(React.createElement(UnifiedStart, { smsEnabled: true }));
    expect(container.textContent).toContain("Continue with phone");
  });
});

describe("UnifiedStart passkey entry", () => {
  it("offers passkey sign-in only when the browser supports WebAuthn", () => {
    const w = window as unknown as { PublicKeyCredential?: unknown };
    delete w.PublicKeyCredential;
    render(React.createElement(UnifiedStart));
    expect(container.textContent).not.toContain("Sign in with a passkey");
    act(() => root.unmount());
    container.remove();

    w.PublicKeyCredential = class {};
    render(React.createElement(UnifiedStart));
    expect(container.textContent).toContain("Sign in with a passkey");
    delete w.PublicKeyCredential;
  });
});
