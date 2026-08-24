// @vitest-environment jsdom
/**
 * PhoneEntry (design contract screen C1) error mapping: a number OUR OWN
 * E.164 plausibility check accepted must never be reported back as
 * "doesn't look complete" when the SERVER rejects it — that's the instance
 * refusing SMS (phone identification off / unconfigured), so the user gets
 * the SMS-unavailable guidance instead. Local incompleteness keeps the
 * original copy.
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
const signUpCreate = vi.fn();
const prepareFirstFactor = vi.fn();
vi.mock("@clerk/nextjs/legacy", () => ({
  useSignIn: () => ({
    isLoaded: true,
    signIn: { create: signInCreate, prepareFirstFactor },
  }),
  useSignUp: () => ({
    isLoaded: true,
    signUp: { create: signUpCreate, preparePhoneNumberVerification: vi.fn() },
  }),
}));
vi.mock("@clerk/nextjs", () => ({
  useAuth: () => ({ isLoaded: true, isSignedIn: false }),
}));
vi.mock("@/lib/auth/analytics", () => ({ trackAuthEvent: vi.fn() }));

import { PhoneEntry } from "./PhoneEntry";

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
  signUpCreate.mockReset();
  prepareFirstFactor.mockReset();
  push.mockReset();
  replace.mockReset();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

async function renderAndSubmit(national: string) {
  await act(async () => {
    root.render(React.createElement(PhoneEntry));
  });
  const input = container.querySelector<HTMLInputElement>("#phone-input")!;
  const form = container.querySelector("form")!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!.call(
      input,
      national,
    );
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => {
    form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  });
}

describe("PhoneEntry error mapping", () => {
  it("shows the SMS-unavailable guidance when the server rejects a plausible number", async () => {
    // Unknown identifier pivots to sign-up; the instance then refuses the
    // phone param (identification disabled) with a format error.
    signInCreate.mockRejectedValue(clerkApiError("form_identifier_not_found"));
    signUpCreate.mockRejectedValue(clerkApiError("form_param_format_invalid"));
    await renderAndSubmit("(612) 426 9213");
    expect(container.textContent).toContain("Text-message sign-in isn't available right now");
    expect(container.textContent).not.toContain("doesn't look complete");
  });

  it("maps form_param_unknown (phone identification off) to the same guidance", async () => {
    signInCreate.mockRejectedValue(clerkApiError("form_param_unknown"));
    await renderAndSubmit("6124269213");
    expect(container.textContent).toContain("Text-message sign-in isn't available right now");
  });

  it("keeps the incomplete copy for a locally implausible number", async () => {
    await renderAndSubmit("61242");
    expect(signInCreate).not.toHaveBeenCalled();
    expect(container.textContent).toContain("doesn't look complete");
  });

  it("keeps the region copy for Clerk's region rejections", async () => {
    signInCreate.mockRejectedValue(clerkApiError("sms_not_supported_for_region"));
    await renderAndSubmit("6124269213");
    expect(container.textContent).toContain("can't text this region yet");
  });

  // The previously missing regression (spec/07 "No phone_code factor"): a
  // SUCCESSFUL signIn.create whose supportedFirstFactors carries no phone_code
  // is the instance saying SMS does not exist here. It must render the
  // channel-unavailable guidance — NEVER the "trouble checking codes" error,
  // because no code was ever sent.
  it("maps a successful create with no phone_code factor to sms-unavailable, not the code error", async () => {
    signInCreate.mockResolvedValue({ supportedFirstFactors: [{ strategy: "email_code" }] });
    await renderAndSubmit("6124269213");
    expect(prepareFirstFactor).not.toHaveBeenCalled();
    expect(container.textContent).toContain("Text-message sign-in isn't available right now");
    expect(container.textContent).not.toContain("trouble checking codes");
  });

  it("treats null supportedFirstFactors the same as an empty factor list", async () => {
    signInCreate.mockResolvedValue({ supportedFirstFactors: null });
    await renderAndSubmit("6124269213");
    expect(container.textContent).toContain("Text-message sign-in isn't available right now");
    expect(container.textContent).not.toContain("trouble checking codes");
  });

  it("maps an abuse pause at send time to the abuse copy, never a code error", async () => {
    signInCreate.mockRejectedValue(clerkApiError("sms_verification_paused"));
    await renderAndSubmit("6124269213");
    expect(container.textContent).toContain("paused codes to this number");
    expect(container.textContent).not.toContain("trouble checking codes");
  });

  it("maps rate limiting distinctly and keeps the typed number in the field", async () => {
    signInCreate.mockRejectedValue(clerkApiError("too_many_requests"));
    await renderAndSubmit("6124269213");
    expect(container.textContent).toContain("Too many tries");
    const input = container.querySelector<HTMLInputElement>("#phone-input")!;
    expect(input.value.replace(/\D/g, "")).toContain("6124269213");
  });

  it("renders offline as connectivity — never claiming a code was sent", async () => {
    const spy = vi.spyOn(window.navigator, "onLine", "get").mockReturnValue(false);
    try {
      signInCreate.mockRejectedValue(new Error("network down"));
      await renderAndSubmit("6124269213");
      expect(container.textContent).toContain("You're offline");
      expect(container.textContent).toContain("nothing has been sent yet");
      expect(container.textContent).not.toContain("your code still works");
      const input = container.querySelector<HTMLInputElement>("#phone-input")!;
      expect(input.disabled).toBe(false);
      expect(input.value.replace(/\D/g, "")).toContain("6124269213");
    } finally {
      spy.mockRestore();
    }
  });

  it("maps an unmapped provider service error to send-failed copy, not the code-check error", async () => {
    signInCreate.mockRejectedValue(clerkApiError("sms_delivery_failed"));
    await renderAndSubmit("6124269213");
    expect(container.textContent).toContain("couldn't send a code right now");
    expect(container.textContent).not.toContain("trouble checking codes");
  });

  // The form_identifier_exists account race: the number existed after all
  // (created between the not-found sign-in and the sign-up pivot). Previously
  // the mapped "not_found" state rendered NOTHING — a silent dead end. One
  // clean sign-in retry sends the code instead.
  it("recovers the sign-up race with one clean sign-in retry", async () => {
    signInCreate
      .mockRejectedValueOnce(clerkApiError("form_identifier_not_found"))
      .mockResolvedValueOnce({
        supportedFirstFactors: [{ strategy: "phone_code", phoneNumberId: "idn_phone_1" }],
      });
    signUpCreate.mockRejectedValue(clerkApiError("form_identifier_exists"));
    prepareFirstFactor.mockResolvedValue({});
    await renderAndSubmit("6124269213");

    expect(signInCreate).toHaveBeenCalledTimes(2);
    expect(signUpCreate).toHaveBeenCalledTimes(1);
    expect(prepareFirstFactor).toHaveBeenCalledWith({
      strategy: "phone_code",
      phoneNumberId: "idn_phone_1",
    });
    expect(replace).toHaveBeenCalledWith("/signin/phone/verify");
  });

  it("a failing race retry surfaces its own mapped error without looping", async () => {
    signInCreate
      .mockRejectedValueOnce(clerkApiError("form_identifier_not_found"))
      .mockRejectedValueOnce(clerkApiError("too_many_requests"));
    signUpCreate.mockRejectedValue(clerkApiError("form_identifier_exists"));
    await renderAndSubmit("6124269213");

    expect(signInCreate).toHaveBeenCalledTimes(2);
    expect(container.textContent).toContain("Too many tries");
    expect(replace).not.toHaveBeenCalled();
  });

  it("a race retry that RE-diverges (not_found again) is NEVER silent — channel copy renders", async () => {
    // The mapped "not_found" state is suppressed by this screen's render; a
    // persistent sign-in/sign-up divergence must not end the submit with no
    // banner, no navigation, and an idle button (red-team verify round).
    signInCreate.mockRejectedValue(clerkApiError("form_identifier_not_found"));
    signUpCreate.mockRejectedValue(clerkApiError("form_identifier_exists"));
    await renderAndSubmit("6124269213");

    expect(signInCreate).toHaveBeenCalledTimes(2);
    expect(container.textContent).toContain("Text-message sign-in isn't available right now");
    expect(replace).not.toHaveBeenCalled();
  });

  it("a refused phone_code strategy maps to the channel copy, not send-failed", async () => {
    signInCreate.mockRejectedValue(clerkApiError("strategy_for_user_invalid"));
    await renderAndSubmit("6124269213");
    expect(container.textContent).toContain("Text-message sign-in isn't available right now");
    expect(container.textContent).not.toContain("couldn't send a code right now");
  });
});
