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
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) =>
    React.createElement("a", { href }, children),
}));

const signInCreate = vi.fn();
const signUpCreate = vi.fn();
vi.mock("@clerk/nextjs/legacy", () => ({
  useSignIn: () => ({
    isLoaded: true,
    signIn: { create: signInCreate, prepareFirstFactor: vi.fn() },
  }),
  useSignUp: () => ({
    isLoaded: true,
    signUp: { create: signUpCreate, preparePhoneNumberVerification: vi.fn() },
  }),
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
});
