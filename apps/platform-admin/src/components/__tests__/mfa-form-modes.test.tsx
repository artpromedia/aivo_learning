/**
 * MfaForm renders the flow for the SERVER-issued factor (red-team round 4,
 * gap B): a passkey challenge gets the ceremony button — never a six-digit
 * form as its primary UI — code factors get the OTP entry (resend for email
 * only), and every mode offers the recovery-code fallback.
 *
 * Server-render tests (node env, no DOM), matching the repo's component-test
 * convention: assertions are on the initial markup per mode.
 */
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import type { ComponentProps, ReactElement } from "react";
import enMessages from "../../../messages/en.json";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

import { MfaForm } from "@/app/login/mfa/MfaForm";

/** Render inside the intl provider (the root layout provides it in the app). */
const render = (el: ReactElement) =>
  renderToStaticMarkup(
    <NextIntlClientProvider locale="en" messages={enMessages as ComponentProps<typeof NextIntlClientProvider>["messages"]}>
      {el}
    </NextIntlClientProvider>,
  );

describe("MfaForm per-method rendering", () => {
  it("webauthn: passkey ceremony button is the primary UI — no six-digit form", () => {
    const html = render(<MfaForm method="webauthn" />);
    expect(html).toContain("mfa-passkey-button");
    expect(html).toContain("Continue with passkey");
    expect(html).toContain("Verify with your passkey");
    // No OTP entry and no resend on a passkey challenge.
    expect(html).not.toContain("6-digit");
    expect(html).not.toContain("Resend");
    // The recovery fallback is offered.
    expect(html).toContain("mfa-recovery-toggle");
    expect(html).toContain("Use a recovery code");
  });

  it("totp: OTP entry without a resend (nothing to resend for an authenticator app)", () => {
    const html = render(<MfaForm method="totp" email="op@aivo.dev" />);
    expect(html).toContain("authenticator app");
    expect(html).not.toContain("mfa-passkey-button");
    expect(html).not.toContain("Resend");
    expect(html).toContain("mfa-recovery-toggle");
  });

  it("email: OTP entry WITH the resend affordance", () => {
    const html = render(<MfaForm method="email" email="op@aivo.dev" />);
    expect(html).toContain("code we emailed you");
    expect(html).toContain("Resend");
    expect(html).not.toContain("mfa-passkey-button");
    expect(html).toContain("mfa-recovery-toggle");
  });

  it("recovery mode: a text input (not the OTP grid), for every factor", () => {
    for (const method of ["webauthn", "totp", "email"] as const) {
      const html = render(<MfaForm method={method} initialRecovery />);
      expect(html).toContain("mfa-recovery-input");
      expect(html).toContain("Use recovery code");
      expect(html).not.toContain("mfa-passkey-button");
    }
  });

  it("unspecified method falls back to the email flow (baseline factor)", () => {
    const html = render(<MfaForm />);
    expect(html).toContain("code we emailed you");
    expect(html).not.toContain("mfa-passkey-button");
  });
});
