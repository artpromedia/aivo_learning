// @vitest-environment jsdom
/**
 * PhoneVerify (design contract screen C2) — the SMS sign-up pivot dead end.
 *
 * Regression for the production report: a person whose phone is on no Clerk
 * user types the CORRECT code, Clerk holds the pivoted sign-up at
 * `missing_requirements` (the instance demands an email this lane never
 * collects), and the old screen stranded them on a banner over a disabled
 * input. It must now steer: say the code was right, explain the number isn't
 * connected yet, and put the email door one tap away.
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
const replace = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace }),
  useSearchParams: () => new URLSearchParams(""),
}));
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) =>
    React.createElement("a", { href }, children),
}));

const attemptPhoneNumberVerification = vi.fn();
const setActiveFromSignUp = vi.fn();
vi.mock("@clerk/nextjs/legacy", () => ({
  // No sign-in in flight — exactly the enumeration-safe sign-up pivot shape.
  useSignIn: () => ({ isLoaded: true, signIn: { status: "needs_identifier" }, setActive: vi.fn() }),
  useSignUp: () => ({
    isLoaded: true,
    signUp: { phoneNumber: "+15555559213", attemptPhoneNumberVerification },
    setActive: setActiveFromSignUp,
  }),
}));

const trackAuthEvent = vi.fn();
vi.mock("@/lib/auth/analytics", () => ({ trackAuthEvent: (...a: unknown[]) => trackAuthEvent(...a) }));
vi.mock("./ExchangeRunner", () => ({ ExchangeRunner: () => React.createElement("div", null, "exchanging") }));

import { PhoneVerify } from "./PhoneVerify";

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  attemptPhoneNumberVerification.mockReset();
  setActiveFromSignUp.mockReset();
  trackAuthEvent.mockReset();
  push.mockReset();
  replace.mockReset();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

async function renderAndEnterCode() {
  await act(async () => {
    root.render(React.createElement(PhoneVerify));
  });
  const inputs = container.querySelectorAll<HTMLInputElement>("input");
  const setNative = (el: HTMLInputElement, v: string) => {
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!.call(el, v);
    el.dispatchEvent(new Event("input", { bubbles: true }));
  };
  await act(async () => {
    setNative(inputs[0], "742868");
  });
  await act(async () => {
    await Promise.resolve();
  });
}

describe("PhoneVerify — sign-up pivot held at missing_requirements", () => {
  it("steers to the email door instead of stranding a disabled input", async () => {
    attemptPhoneNumberVerification.mockResolvedValue({
      status: "missing_requirements",
      missingFields: ["email_address"],
      unverifiedFields: [],
    });
    await renderAndEnterCode();
    expect(container.textContent).toContain("That code was right");
    expect(container.textContent).toContain("isn't connected to an account yet");
    expect(setActiveFromSignUp).not.toHaveBeenCalled();
    const useEmail = Array.from(container.querySelectorAll("button")).find((b) =>
      (b.textContent ?? "").includes("Email me a code instead"),
    );
    expect(useEmail).toBeTruthy();
    await act(async () => {
      useEmail!.click();
    });
    expect(replace).toHaveBeenCalledWith("/signin/email");
  });

  it("names the blocking field in telemetry so the misconfiguration is findable", async () => {
    attemptPhoneNumberVerification.mockResolvedValue({
      status: "missing_requirements",
      missingFields: ["email_address"],
      unverifiedFields: [],
    });
    await renderAndEnterCode();
    expect(trackAuthEvent).toHaveBeenCalledWith(
      "auth_otp_failed",
      expect.objectContaining({ channel: "sms", reason: "incomplete", missing: "email_address" }),
    );
  });

  it("still completes normally when the sign-up finishes", async () => {
    attemptPhoneNumberVerification.mockResolvedValue({
      status: "complete",
      createdSessionId: "sess_1",
    });
    await renderAndEnterCode();
    expect(setActiveFromSignUp).toHaveBeenCalledWith({ session: "sess_1" });
  });
});
