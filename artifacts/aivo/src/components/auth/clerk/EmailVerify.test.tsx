// @vitest-environment jsdom
/**
 * EmailVerify (design contract screen B2) — the OAuth/sign-up transfer path.
 *
 * Regression for the production Google sign-in failure: Clerk hands the
 * transferred sign-up to this screen via `verifyEmailAddressUrl`, the person
 * types the CORRECT code, and `attemptEmailAddressVerification` returns
 * `missing_requirements` because the instance still demands a field this
 * passwordless flow never collects. The screen used to answer "We're having
 * trouble checking codes right now… try again in a few minutes" — a lie the
 * person cannot act on, and an unbounded loop. It must now say the code was
 * correct, stop offering a retry, and name the blocking field in telemetry.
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
    useTranslations: (ns: string) => (key: string, vars?: Record<string, unknown>) => {
      const raw = lookup(`${ns}.${key}`);
      if (typeof raw !== "string") throw new Error(`Missing i18n key: ${ns}.${key}`);
      return raw.replace(/\{(\w+)\}/g, (_m, name) => String(vars?.[name] ?? `{${name}}`));
    },
  };
});

const push = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(""),
}));
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) =>
    React.createElement("a", { href }, children),
}));

const attemptEmailAddressVerification = vi.fn();
const setActiveFromSignUp = vi.fn();
vi.mock("@clerk/nextjs/legacy", () => ({
  // No sign-in in flight — exactly the post-OAuth transfer shape.
  useSignIn: () => ({ isLoaded: true, signIn: { status: "needs_identifier" }, setActive: vi.fn() }),
  useSignUp: () => ({
    isLoaded: true,
    signUp: { emailAddress: "parent@example.com", attemptEmailAddressVerification },
    setActive: setActiveFromSignUp,
  }),
}));

const trackAuthEvent = vi.fn();
vi.mock("@/lib/auth/analytics", () => ({ trackAuthEvent: (...a: unknown[]) => trackAuthEvent(...a) }));
vi.mock("./ExchangeRunner", () => ({ ExchangeRunner: () => React.createElement("div", null, "exchanging") }));

import { EmailVerify } from "./EmailVerify";

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  attemptEmailAddressVerification.mockReset();
  setActiveFromSignUp.mockReset();
  trackAuthEvent.mockReset();
  push.mockReset();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

/** Type a full 6-digit code, which submits via the input's onComplete. */
async function renderAndEnterCode() {
  await act(async () => {
    root.render(React.createElement(EmailVerify));
  });
  const inputs = container.querySelectorAll<HTMLInputElement>("input");
  const setNative = (el: HTMLInputElement, v: string) => {
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!.call(el, v);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  };
  await act(async () => {
    setNative(inputs[0], "022781");
  });
  // Flush the verify promise chain.
  await act(async () => {
    await Promise.resolve();
  });
}

describe("EmailVerify — sign-up held at missing_requirements", () => {
  it("says the code was correct instead of blaming code checking", async () => {
    attemptEmailAddressVerification.mockResolvedValue({
      status: "missing_requirements",
      missingFields: ["phone_number"],
      unverifiedFields: [],
    });
    await renderAndEnterCode();
    expect(container.textContent).toContain("That code was correct");
    expect(container.textContent).not.toContain("trouble checking codes");
    expect(setActiveFromSignUp).not.toHaveBeenCalled();
  });

  it("names the blocking field in telemetry so the misconfiguration is findable", async () => {
    attemptEmailAddressVerification.mockResolvedValue({
      status: "missing_requirements",
      missingFields: ["phone_number"],
      unverifiedFields: [],
    });
    await renderAndEnterCode();
    expect(trackAuthEvent).toHaveBeenCalledWith(
      "auth_otp_failed",
      expect.objectContaining({ channel: "email", reason: "incomplete", missing: "phone_number" }),
    );
  });

  it("stops offering a retry — the code is spent, so re-submitting cannot help", async () => {
    attemptEmailAddressVerification.mockResolvedValue({
      status: "missing_requirements",
      missingFields: ["username"],
      unverifiedFields: [],
    });
    await renderAndEnterCode();
    const submit = Array.from(container.querySelectorAll("button")).find((b) =>
      (b.textContent ?? "").includes("Verify and continue"),
    );
    expect(submit?.disabled).toBe(true);
  });

  it("still completes normally when the sign-up finishes", async () => {
    attemptEmailAddressVerification.mockResolvedValue({
      status: "complete",
      createdSessionId: "sess_1",
    });
    await renderAndEnterCode();
    expect(setActiveFromSignUp).toHaveBeenCalledWith({ session: "sess_1" });
    expect(container.textContent).toContain("exchanging");
  });
});
