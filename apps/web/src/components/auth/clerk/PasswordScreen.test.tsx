// @vitest-environment jsdom
/**
 * PasswordScreen (design contract screen P) error mapping:
 *   • an account with NO password credential (strategy_for_user_invalid) gets the neutral mismatch message;
 *   • wrong password stays on the enumeration-safe no-match copy;
 *   • unknown failures use the method-neutral password service copy — never
 *     the code-verify screen's "trouble checking codes" line.
 */
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

import { describe, it, expect, afterEach, beforeEach, vi } from "vitest";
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
    useTranslations: (ns: string) => (key: string) => {
      const raw = lookup(`${ns}.${key}`);
      if (typeof raw !== "string") throw new Error(`Missing i18n key: ${ns}.${key}`);
      return raw;
    },
  };
});

const push = vi.fn();
const replace = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace }) }));
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) =>
    React.createElement("a", { href }, children),
}));

const signInCreate = vi.fn();
vi.mock("@clerk/nextjs/legacy", () => ({
  useSignIn: () => ({
    isLoaded: true,
    signIn: { create: signInCreate },
    setActive: vi.fn(),
  }),
}));
vi.mock("@clerk/nextjs", () => ({
  useAuth: () => ({ isLoaded: true, isSignedIn: false }),
}));
// Stubbed: the session_exists catch can enter the exchange phase, whose
// runner pulls the full @clerk/nextjs client into jsdom otherwise.
vi.mock("./ExchangeRunner", () => ({ ExchangeRunner: () => null }));
vi.mock("@/lib/auth/analytics", () => ({ trackAuthEvent: vi.fn() }));

import { PasswordScreen } from "./PasswordScreen";

class FakeClerkAPIResponseError extends Error {
  // Recognised by @clerk/shared's createErrorTypeGuard via constructor.kind.
  static kind = "ClerkAPIResponseError";
  errors: { code: string; message: string }[];
  constructor(code: string) {
    super(code);
    this.errors = [{ code, message: code }];
  }
}

function clerkApiError(code: string) {
  return new FakeClerkAPIResponseError(code);
}

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  signInCreate.mockReset();
  push.mockReset();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

async function renderAndSubmit() {
  await act(async () => {
    root.render(React.createElement(PasswordScreen));
  });
  const email = container.querySelector<HTMLInputElement>("#password-email")!;
  const password = container.querySelector<HTMLInputElement>("#password-password")!;
  const form = container.querySelector("form")!;
  await act(async () => {
    const setNative = (el: HTMLInputElement, v: string) => {
      Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!.call(el, v);
      el.dispatchEvent(new Event("input", { bubbles: true }));
    };
    setNative(email, "parent@example.com");
    setNative(password, "hunter2hunter2");
  });
  await act(async () => {
    form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  });
}

describe("PasswordScreen device trust", () => {
  it("routes needs_client_trust to the verify screen", async () => {
    signInCreate.mockResolvedValue({ status: "needs_client_trust" });
    await renderAndSubmit();
    expect(replace).toHaveBeenCalledWith("/signin/verify");
  });
});

describe("PasswordScreen error mapping", () => {
  it("maps a password-less account to the same error as a wrong password", async () => {
    signInCreate.mockRejectedValue(clerkApiError("strategy_for_user_invalid"));
    await renderAndSubmit();
    expect(container.textContent).toContain("didn't match our records");
    expect(container.textContent).not.toContain("This account signs in with a code");
    expect(container.textContent).not.toContain("trouble checking codes");
  });

  it("keeps the enumeration-safe no-match copy for a wrong password", async () => {
    signInCreate.mockRejectedValue(clerkApiError("form_password_incorrect"));
    await renderAndSubmit();
    expect(container.textContent).toContain("didn't match our records");
  });

  it("uses the method-neutral service copy for unknown failures", async () => {
    signInCreate.mockRejectedValue(clerkApiError("totally_unexpected_code"));
    await renderAndSubmit();
    expect(container.textContent).toContain("trouble signing you in right now");
    expect(container.textContent).not.toContain("trouble checking codes");
  });
});
