// @vitest-environment jsdom
/**
 * Auth-zone app prompt — one mount, both shells, fail closed, route-gated.
 *   • (auth)/layout.tsx mounts AuthAppPrompt exactly once, after {children},
 *     so legacy AuthShell and Clerk AuthScreenShell pages get the same module;
 *   • with no verified store URL the server component returns null (the
 *     layout is byte-identical to before);
 *   • with a verified URL the module renders on human-facing routes and is
 *     suppressed on transient callback / signout / processing routes, with
 *     locale prefixes handled;
 *   • it never reads auth query params, cookies or tokens.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
import * as React from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import enMessages from "../../../../messages/en.json";

let pathname = "/signin";
vi.mock("next/navigation", () => ({ usePathname: () => pathname, useSearchParams: () => new URLSearchParams() }));
// The server component reads the signed auth-state cookie (a district invite
// return suppresses the prompt). No cookie here: an ordinary visitor.
vi.mock("next/headers", () => ({ cookies: async () => ({ get: () => undefined }) }));
vi.mock("next-intl", () => ({ useLocale: () => "en", useTranslations: () => (k: string) => k }));
vi.mock("next-intl/server", () => {
  const lookup = (path: string): unknown =>
    path.split(".").reduce<unknown>((acc, part) => (acc && typeof acc === "object" ? (acc as Record<string, unknown>)[part] : undefined), enMessages as Record<string, unknown>);
  return {
    getTranslations: async (ns: string) => (key: string) => {
      const raw = lookup(`${ns}.${key}`);
      if (typeof raw !== "string") throw new Error(`Missing i18n key: ${ns}.${key}`);
      return raw;
    },
  };
});
vi.mock("@/components/auth/AuthLanguageControl", () => ({ AuthLanguageControl: () => <div data-testid="lang" /> }));
vi.mock("@/lib/marketing/analytics", () => ({ track: vi.fn() }));

import { AuthAppPrompt } from "../AuthAppPrompt";
import { AUTH_APP_PROMPT_HIDDEN_ROUTES, isAuthAppPromptSuppressed } from "@/lib/auth/app-prompt-routes";
import AuthLayout from "@/app/(auth)/layout";

const APPLE = "https://apps.apple.com/us/app/aivo-learning/id6740000001";
const GOOGLE = "https://play.google.com/store/apps/details?id=com.aivo.mobile";
const ENV = ["AIVO_APP_STORE_URL", "AIVO_PLAY_STORE_URL", "NEXT_PUBLIC_APP_STORE_URL", "NEXT_PUBLIC_PLAY_STORE_URL"] as const;
const saved: Record<string, string | undefined> = {};

beforeEach(() => {
  for (const k of ENV) {
    saved[k] = process.env[k];
    delete process.env[k];
  }
  pathname = "/signin";
});
afterEach(() => {
  for (const k of ENV) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
  if (root) act(() => root!.unmount());
  container?.remove();
  root = null;
  container = null;
});

let container: HTMLDivElement | null = null;
let root: Root | null = null;
async function render(node: React.ReactNode) {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root!.render(node);
  });
}

describe("isAuthAppPromptSuppressed", () => {
  it("suppresses transient routes (with and without a locale prefix) and nothing else", () => {
    for (const r of AUTH_APP_PROMPT_HIDDEN_ROUTES) {
      expect(isAuthAppPromptSuppressed(r)).toBe(true);
      expect(isAuthAppPromptSuppressed(`${r}/`)).toBe(true);
      expect(isAuthAppPromptSuppressed(`/de${r}`)).toBe(true);
    }
    expect(isAuthAppPromptSuppressed("/signin/callback/oauth")).toBe(true);
    expect(isAuthAppPromptSuppressed("/ar/signin/callback/complete")).toBe(true);
    for (const r of ["/signin", "/signin/email", "/signin/email/verify", "/signin/phone", "/signin/password", "/signin/verify", "/signin/recovery", "/signin/sso", "/signin/learner", "/signin/legacy", "/signin/district", "/signup", "/forgot-password", "/reset-password", "/welcome", "/context", "/invite/abc", "/es/signup"]) {
      expect(isAuthAppPromptSuppressed(r), r).toBe(false);
    }
    expect(isAuthAppPromptSuppressed(null)).toBe(false);
    // Prefix matching is on path segments: "/signout-help" is not "/signout".
    expect(isAuthAppPromptSuppressed("/signout-help")).toBe(false);
  });
});

describe("AuthAppPrompt (server component)", () => {
  it("returns null with no verified store URL — the layout stays exactly as before", async () => {
    expect(await AuthAppPrompt()).toBeNull();
    process.env.AIVO_APP_STORE_URL = "https://example.com/not-a-store";
    expect(await AuthAppPrompt()).toBeNull();
  });

  it("renders the module on a human-facing route with only the verified stores (Apple only here)", async () => {
    process.env.AIVO_APP_STORE_URL = APPLE;
    process.env.AIVO_PLAY_STORE_URL = "http://play.google.com/store/apps/details?id=com.aivo.mobile"; // not https → absent
    const el = await AuthAppPrompt();
    expect(el).not.toBeNull();
    await render(el);
    const aside = container!.querySelector('[data-testid="auth-app-prompt"]')!;
    expect(aside).toBeTruthy();
    expect(aside.textContent).toContain("Prefer the Aivo app?");
    expect(aside.textContent).toContain("Continue on iPhone, iPad, or Android.");
    expect([...aside.querySelectorAll("a")].map((a) => a.dataset.store)).toEqual(["apple"]);
    expect(aside.querySelector("a")!.getAttribute("href")).toBe(APPLE);
  });

  it("renders both stores when both are verified, and is suppressed on callback / signout / verify-email / review", async () => {
    process.env.AIVO_APP_STORE_URL = APPLE;
    process.env.AIVO_PLAY_STORE_URL = GOOGLE;
    const el = await AuthAppPrompt();
    await render(el);
    expect(container!.querySelectorAll('[data-testid="auth-app-prompt"] a').length).toBe(2);
    for (const p of ["/signin/callback/oauth", "/signout", "/verify-email", "/signin/review", "/fr/signout"]) {
      pathname = p;
      await act(async () => {
        root!.render(await AuthAppPrompt());
      });
      expect(container!.innerHTML, p).toBe("");
    }
    pathname = "/signup";
    await act(async () => {
      root!.render(await AuthAppPrompt());
    });
    expect(container!.querySelectorAll('[data-testid="auth-app-prompt"]').length).toBe(1);
  });
});

describe("(auth)/layout.tsx", () => {
  it("mounts the language control above the page and the app prompt exactly once, after {children}", () => {
    const child = <div data-testid="page" />;
    const el = AuthLayout({ children: child }) as React.ReactElement<{ children: React.ReactNode[] }>;
    const kids = React.Children.toArray(el.props.children) as React.ReactElement<Record<string, unknown>>[];
    // [language row, children, AuthAppPrompt]
    expect(kids).toHaveLength(3);
    expect(kids[1].props["data-testid"]).toBe("page");
    const last = kids[2] as React.ReactElement;
    expect(last.type).toBe(AuthAppPrompt);
    const prompts = kids.filter((k) => React.isValidElement(k) && k.type === AuthAppPrompt);
    expect(prompts).toHaveLength(1);
  });
});
