// @vitest-environment jsdom
/**
 * CallbackScreen (design contract screen D + spec/06): every return-leg
 * failure maps by sanitized Clerk machine code to a contract state with a
 * working next action; the in-flight provider is recovered from the session
 * note for BOTH copy and analytics; the raw provider response, machine code,
 * and OAuth state param never reach the user.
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
    useTranslations: (ns: string) => (key: string, vals?: Record<string, unknown>) => {
      const raw = lookup(`${ns}.${key}`);
      if (typeof raw !== "string") throw new Error(`Missing i18n key: ${ns}.${key}`);
      return raw.replace(/\{(\w+)\}/g, (_, name: string) => String(vals?.[name] ?? `{${name}}`));
    },
  };
});

const push = vi.fn();
const replace = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, replace }) }));

const handleRedirectCallback = vi.fn();
vi.mock("@clerk/nextjs", () => ({
  useClerk: () => ({ handleRedirectCallback }),
}));

const trackAuthEvent = vi.fn();
vi.mock("@/lib/auth/analytics", () => ({
  trackAuthEvent: (...args: unknown[]) => trackAuthEvent(...args),
}));
vi.mock("./ExchangeRunner", () => ({
  ExchangeRunner: () => React.createElement("div", { "data-testid": "exchange-runner" }),
}));

import { CallbackScreen } from "./CallbackScreen";

class FakeClerkAPIResponseError extends Error {
  static kind = "ClerkAPIResponseError";
  errors: { code: string; message: string }[];
  constructor(code: string, message = "raw provider text that must never render") {
    super(message);
    this.errors = [{ code, message }];
  }
}

let container: HTMLDivElement;
let root: Root;

async function render(provider = "oauth") {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  await act(async () => {
    root.render(React.createElement(CallbackScreen, { provider }));
  });
}

beforeEach(() => {
  handleRedirectCallback.mockReset();
  trackAuthEvent.mockReset();
  push.mockReset();
  sessionStorage.clear();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

describe("CallbackScreen states (spec/06)", () => {
  it("shows the connecting state, naming the provider from the session note", async () => {
    sessionStorage.setItem("aivo_oauth_provider", "google");
    handleRedirectCallback.mockReturnValue(new Promise(() => {}));
    await render();
    expect(container.textContent).toContain("Connecting to Google");
    expect(container.textContent).toContain("We never see your Google password.");
  });

  it("routes the complete leg straight to the exchange", async () => {
    await render("complete");
    expect(container.querySelector('[data-testid="exchange-runner"]')).not.toBeNull();
    expect(handleRedirectCallback).not.toHaveBeenCalled();
  });

  it("records completion with the real provider enum, not 'oauth'", async () => {
    sessionStorage.setItem("aivo_oauth_provider", "microsoft");
    handleRedirectCallback.mockResolvedValue(undefined);
    await render();
    expect(trackAuthEvent).toHaveBeenCalledWith("auth_social_completed", {
      provider: "microsoft",
    });
  });

  it("renders canceled neutrally — no alert role, everything available again", async () => {
    sessionStorage.setItem("aivo_oauth_provider", "google");
    handleRedirectCallback.mockRejectedValue(new FakeClerkAPIResponseError("oauth_access_denied"));
    await render();
    expect(container.textContent).toContain("Sign-in canceled");
    expect(container.textContent).toContain("No problem — nothing was changed");
    expect(trackAuthEvent).toHaveBeenCalledWith("auth_social_failed", {
      provider: "google",
      reason: "canceled",
      stage: "callback",
    });
  });

  it("renders popup-blocked with the named fix", async () => {
    sessionStorage.setItem("aivo_oauth_provider", "apple");
    handleRedirectCallback.mockRejectedValue(new FakeClerkAPIResponseError("popup_blocked"));
    await render();
    expect(container.textContent).toContain("Pop-up blocked");
    expect(container.textContent).toContain("Allow pop-ups for aivolearning.com to use Apple");
  });

  it("renders provider-unavailable naming the provider, with retry + email + all-options", async () => {
    sessionStorage.setItem("aivo_oauth_provider", "google");
    handleRedirectCallback.mockRejectedValue(new FakeClerkAPIResponseError("oauth_fetch_error"));
    await render();
    expect(container.textContent).toContain("Google sign-in didn't come back");
    expect(container.textContent).toContain("Nothing changed on your account");
    // All three next actions present (spec/06: always a working next action).
    expect(container.textContent).toContain("Try Google again");
    expect(container.textContent).toContain("Email me a code instead");
    expect(container.textContent).toContain("Back to all sign-in options");
    expect(trackAuthEvent).toHaveBeenCalledWith("auth_social_failed", {
      provider: "google",
      reason: "service",
      stage: "callback",
    });
  });

  it("degrades to generic copy when the provider note is missing — never guesses", async () => {
    handleRedirectCallback.mockRejectedValue(new FakeClerkAPIResponseError("oauth_fetch_error"));
    await render();
    expect(container.textContent).toContain("That service isn't responding");
    expect(trackAuthEvent).toHaveBeenCalledWith("auth_social_failed", {
      provider: "unknown",
      reason: "service",
      stage: "callback",
    });
  });

  it("maps rate limiting and offline to their own states", async () => {
    sessionStorage.setItem("aivo_oauth_provider", "google");
    handleRedirectCallback.mockRejectedValue(new FakeClerkAPIResponseError("too_many_requests"));
    await render();
    expect(container.textContent).toContain("Too many tries");

    act(() => root.unmount());
    container.remove();
    const spy = vi.spyOn(window.navigator, "onLine", "get").mockReturnValue(false);
    try {
      handleRedirectCallback.mockRejectedValue(new Error("network"));
      await render();
      expect(container.textContent).toContain("You're offline");
    } finally {
      spy.mockRestore();
    }
  });

  it("maps redirect-state failures to the callback-error copy", async () => {
    handleRedirectCallback.mockRejectedValue(new FakeClerkAPIResponseError("authorization_invalid"));
    await render();
    expect(container.textContent).toContain("Something went wrong");
    expect(container.textContent).toContain("head back and try again");
  });

  it("never exposes the raw provider response, machine code, or the word callback", async () => {
    handleRedirectCallback.mockRejectedValue(
      new FakeClerkAPIResponseError("oauth_token_exchange_error"),
    );
    await render();
    expect(container.textContent).not.toContain("raw provider text");
    expect(container.textContent).not.toContain("oauth_token_exchange_error");
    expect(container.textContent?.toLowerCase()).not.toContain("callback");
    expect(container.textContent?.toLowerCase()).not.toContain("token");
  });

  it("routes MFA and verify-email transfers to their dedicated screens", async () => {
    handleRedirectCallback.mockResolvedValue(undefined);
    await render();
    expect(handleRedirectCallback).toHaveBeenCalledWith(
      expect.objectContaining({
        secondFactorUrl: "/signin/verify",
        verifyEmailAddressUrl: "/signin/email/verify?from=oauth",
      }),
    );
  });
});
