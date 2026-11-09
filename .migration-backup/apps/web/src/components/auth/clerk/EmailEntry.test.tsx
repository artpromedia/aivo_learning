// @vitest-environment jsdom
/**
 * EmailEntry (design contract screen B1) — the production red-team regression
 * (2026-08): an EXISTING account whose supportedFirstFactors carries password
 * but no email_code used to fall into the generic "trouble checking codes"
 * banner with the cause discarded. It must instead (a) emit the named
 * auth_otp_request_failed diagnostic, (b) tell the truth — the channel is
 * unavailable and NO code was sent, (c) never claim codes are being checked,
 * and (d) introduce no account-enumerating copy. Also covered: the
 * form_identifier_exists account race (sign-up pivot losing to an account
 * that exists after all) now restarts ONE clean sign-in instead of parking
 * on the service banner.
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
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push, replace }),
  useSearchParams: () => new URLSearchParams(),
}));
vi.mock("next/link", () => ({
  default: ({ href, children }: { href: string; children: React.ReactNode }) =>
    React.createElement("a", { href }, children),
}));

const signInCreate = vi.fn();
const signUpCreate = vi.fn();
const prepareFirstFactor = vi.fn();
const prepareEmailAddressVerification = vi.fn();
vi.mock("@clerk/nextjs/legacy", () => ({
  useSignIn: () => ({
    isLoaded: true,
    signIn: { create: signInCreate, prepareFirstFactor },
    setActive: vi.fn(),
  }),
  useSignUp: () => ({
    isLoaded: true,
    signUp: { create: signUpCreate, prepareEmailAddressVerification },
  }),
}));
vi.mock("@clerk/nextjs", () => ({
  useAuth: () => ({ isLoaded: true, isSignedIn: false }),
}));
vi.mock("@/lib/auth/analytics", () => ({ trackAuthEvent: vi.fn() }));
// Only rendered in the passkey-autofill exchange phase, which these tests
// never enter; stubbed so its @clerk/nextjs import stays out of jsdom.
vi.mock("./ExchangeRunner", () => ({ ExchangeRunner: () => null }));

import { EmailEntry } from "./EmailEntry";
import { trackAuthEvent } from "@/lib/auth/analytics";

const tracked = vi.mocked(trackAuthEvent);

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

const EMAIL_FACTOR = { strategy: "email_code", emailAddressId: "idn_email_1" };

let container: HTMLDivElement;
let root: Root;

beforeEach(() => {
  container = document.createElement("div");
  document.body.appendChild(container);
  root = createRoot(container);
  signInCreate.mockReset();
  signUpCreate.mockReset();
  prepareFirstFactor.mockReset();
  prepareEmailAddressVerification.mockReset();
  tracked.mockReset();
  push.mockReset();
  replace.mockReset();
});

afterEach(() => {
  act(() => root.unmount());
  container.remove();
});

async function renderAndSubmit(address = "parent@example.com") {
  await act(async () => {
    root.render(React.createElement(EmailEntry));
  });
  const input = container.querySelector<HTMLInputElement>("#email-entry")!;
  const form = container.querySelector("form")!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")!.set!.call(
      input,
      address,
    );
    input.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await act(async () => {
    form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
  });
}

describe("EmailEntry missing email_code factor (production red-team regression)", () => {
  it("an existing password-only account gets truthful channel copy and the named diagnostic", async () => {
    // signIn.create SUCCEEDS — the account exists — but the instance/account
    // offers only a password first factor, exactly the production incident.
    signInCreate.mockResolvedValue({ supportedFirstFactors: [{ strategy: "password" }] });
    await renderAndSubmit();

    // (a) the named, sanitized operational event — never the raw address.
    expect(tracked).toHaveBeenCalledWith("auth_otp_request_failed", {
      channel: "email",
      reason: "missing_email_code_factor",
    });
    expect(tracked).not.toHaveBeenCalledWith("auth_otp_requested", expect.anything());
    // (b) truthful next action: channel unavailable, nothing was sent.
    expect(container.textContent).toContain("Email-code sign-in isn't available right now");
    expect(container.textContent).toContain("no code was sent");
    // (c) never the code-checking claim — no code exists to check.
    expect(container.textContent).not.toContain("trouble checking codes");
    // (d) no account-enumerating copy: nothing about the account existing,
    // being registered, or holding a password.
    expect(container.textContent).not.toMatch(/already|registered|exists|your account/i);
    // No code was requested and nobody navigated to the verify screen.
    expect(prepareFirstFactor).not.toHaveBeenCalled();
    expect(replace).not.toHaveBeenCalled();
  });

  it("treats null supportedFirstFactors the same as a factor list without email_code", async () => {
    signInCreate.mockResolvedValue({ supportedFirstFactors: null });
    await renderAndSubmit();
    expect(tracked).toHaveBeenCalledWith("auth_otp_request_failed", {
      channel: "email",
      reason: "missing_email_code_factor",
    });
    expect(container.textContent).toContain("no code was sent");
    expect(container.textContent).not.toContain("trouble checking codes");
  });

  it("a present email_code factor still prepares the code and navigates", async () => {
    signInCreate.mockResolvedValue({ supportedFirstFactors: [EMAIL_FACTOR] });
    prepareFirstFactor.mockResolvedValue({});
    await renderAndSubmit();
    expect(prepareFirstFactor).toHaveBeenCalledWith({
      strategy: "email_code",
      emailAddressId: "idn_email_1",
    });
    expect(tracked).toHaveBeenCalledWith("auth_otp_requested", { channel: "email", resend: false });
    expect(replace).toHaveBeenCalledWith("/signin/email/verify");
    expect(container.textContent).not.toContain("trouble checking codes");
  });
});

describe("EmailEntry sign-up pivot and the form_identifier_exists account race", () => {
  it("an unknown address pivots silently to sign-up with identical copy", async () => {
    signInCreate.mockRejectedValue(clerkApiError("form_identifier_not_found"));
    signUpCreate.mockResolvedValue({});
    prepareEmailAddressVerification.mockResolvedValue({});
    await renderAndSubmit();
    expect(prepareEmailAddressVerification).toHaveBeenCalledWith({ strategy: "email_code" });
    expect(replace).toHaveBeenCalledWith("/signin/email/verify");
  });

  it("recovers the race: sign-up loses to an existing account, ONE clean sign-in sends the code", async () => {
    // not-found → pivot → the account exists after all → clean sign-in retry.
    signInCreate
      .mockRejectedValueOnce(clerkApiError("form_identifier_not_found"))
      .mockResolvedValueOnce({ supportedFirstFactors: [EMAIL_FACTOR] });
    signUpCreate.mockRejectedValue(clerkApiError("form_identifier_exists"));
    prepareFirstFactor.mockResolvedValue({});
    await renderAndSubmit();

    expect(signInCreate).toHaveBeenCalledTimes(2);
    expect(prepareFirstFactor).toHaveBeenCalledWith({
      strategy: "email_code",
      emailAddressId: "idn_email_1",
    });
    expect(replace).toHaveBeenCalledWith("/signin/email/verify");
    // The recovered race renders NO error banner.
    expect(container.textContent).not.toContain("trouble checking codes");
  });

  it("a failing race retry surfaces its own mapped error without looping", async () => {
    signInCreate
      .mockRejectedValueOnce(clerkApiError("form_identifier_not_found"))
      .mockRejectedValueOnce(clerkApiError("too_many_requests"));
    signUpCreate.mockRejectedValue(clerkApiError("form_identifier_exists"));
    await renderAndSubmit();

    // Exactly one retry — never a create/exists ping-pong.
    expect(signInCreate).toHaveBeenCalledTimes(2);
    expect(signUpCreate).toHaveBeenCalledTimes(1);
    expect(container.textContent).toContain("Too many tries");
    expect(replace).not.toHaveBeenCalled();
  });

  it("a race retry that finds no email_code factor lands on the truthful channel copy", async () => {
    signInCreate
      .mockRejectedValueOnce(clerkApiError("form_identifier_not_found"))
      .mockResolvedValueOnce({ supportedFirstFactors: [{ strategy: "password" }] });
    signUpCreate.mockRejectedValue(clerkApiError("form_identifier_exists"));
    await renderAndSubmit();

    expect(tracked).toHaveBeenCalledWith("auth_otp_request_failed", {
      channel: "email",
      reason: "missing_email_code_factor",
    });
    expect(container.textContent).toContain("no code was sent");
    expect(container.textContent).not.toContain("trouble checking codes");
    expect(replace).not.toHaveBeenCalled();
  });

  it("a race retry that RE-diverges (not_found again) renders truthful copy, never the code-checking banner", async () => {
    // Persistent sign-in/sign-up divergence: sign-up says the address exists,
    // the clean sign-in retry says not found again (identifier reserved by an
    // unverified identification, deleted raced account, replica lag). The
    // mapped "not_found" has no truthful rendering here — it must NOT fall
    // through to "trouble checking codes" (red-team verify round).
    signInCreate.mockRejectedValue(clerkApiError("form_identifier_not_found"));
    signUpCreate.mockRejectedValue(clerkApiError("form_identifier_exists"));
    await renderAndSubmit();

    expect(signInCreate).toHaveBeenCalledTimes(2);
    expect(tracked).toHaveBeenCalledWith("auth_otp_request_failed", {
      channel: "email",
      reason: "identifier_race_diverged",
    });
    expect(container.textContent).toContain("no code was sent");
    expect(container.textContent).not.toContain("trouble checking codes");
    expect(replace).not.toHaveBeenCalled();
  });
});

describe("EmailEntry email_code strategy refused (code-less instance, sign-up leg)", () => {
  // The incident instance with email codes off, seen from an UNKNOWN address:
  // the sign-up pivot's prepare is refused. Both legs must render the SAME
  // truthful channel banner — known (no factor) and unknown (strategy
  // refused) addresses stay indistinguishable (enumeration safety).
  it("a refused sign-up verification strategy renders the same channel copy as the factorless account", async () => {
    signInCreate.mockRejectedValue(clerkApiError("form_identifier_not_found"));
    signUpCreate.mockResolvedValue({});
    prepareEmailAddressVerification.mockRejectedValue(clerkApiError("strategy_for_user_invalid"));
    await renderAndSubmit();

    expect(tracked).toHaveBeenCalledWith("auth_otp_request_failed", {
      channel: "email",
      reason: "email_code_strategy_refused",
    });
    expect(container.textContent).toContain("Email-code sign-in isn't available right now");
    expect(container.textContent).toContain("no code was sent");
    expect(container.textContent).not.toContain("trouble checking codes");
    expect(replace).not.toHaveBeenCalled();
  });

  it("a strategy refusal on the sign-in prepare leg gets the same treatment", async () => {
    signInCreate.mockRejectedValue(clerkApiError("verification_strategy_invalid"));
    await renderAndSubmit();
    expect(tracked).toHaveBeenCalledWith("auth_otp_request_failed", {
      channel: "email",
      reason: "email_code_strategy_refused",
    });
    expect(container.textContent).toContain("no code was sent");
    expect(container.textContent).not.toContain("trouble checking codes");
  });
});
