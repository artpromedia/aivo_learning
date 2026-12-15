import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import type { ReactElement } from "react";
import { SUPPORTED_LOCALES, type SupportedLocale } from "@aivo/i18n-contract";
import { loadMessages } from "@/i18n/messages";
import LoginPage from "../page";
import MfaPage from "../mfa/page";
import { MfaForm } from "../mfa/MfaForm";

const state = vi.hoisted(() => ({
  readRollout: vi.fn(() => false),
  signedIn: false,
  method: "email",
  sso: true,
  staffOnly: false,
}));
vi.mock("@/lib/control-plane", () => ({ controlPlaneEnabled: state.readRollout }));
vi.mock("@/lib/auth/session", () => ({ getCurrentPlatformUser: async () => state.signedIn ? {} : null }));
vi.mock("@/lib/auth/sso-config", () => ({
  platformSsoConfigured: () => state.sso,
  staffSsoRequired: () => state.staffOnly,
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (key: string) => key === "aivo_platform_mfa_method" ? { value: state.method } : undefined,
  }),
}));
vi.mock("next/navigation", () => ({
  redirect: (to: string) => { throw new Error(to); },
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

async function render(element: ReactElement, locale: SupportedLocale = "en") {
  const messages = await loadMessages(locale);
  return renderToStaticMarkup(
    <NextIntlClientProvider locale={locale} timeZone="UTC" messages={messages as AbstractIntlMessages}>
      {element}
    </NextIntlClientProvider>,
  );
}

const signIn = () => LoginPage({ searchParams: Promise.resolve({ next: "/platform/jobs" }) });
const logo = "/assets/aivo-logo-white-sm.png";

describe("Staff sign-in", () => {
  it.each([...SUPPORTED_LOCALES])("shares one localized frame between password and MFA in %s", async (locale) => {
    const messages = await loadMessages(locale);
    const auth = messages.auth as { banner: string };
    const password = await render(await signIn(), locale);
    const mfa = await render(await MfaPage(), locale);
    for (const html of [password, mfa]) {
      expect(html.match(/<main\b/g)).toHaveLength(1);
      expect(html.match(/<h1\b/g)).toHaveLength(1);
      expect(html.match(/<img\b/g)).toHaveLength(1);
      expect(html).toContain(`src="${logo}"`);
      expect(html).toContain('alt="Aivo Learning"');
      expect(html).toContain(renderToStaticMarkup(<span>{auth.banner}</span>));
      expect(html).not.toContain("bg-internal");
      expect(html).not.toContain("pa-control-login");
      expect(decodeURIComponent(html)).not.toContain("/brand/aivo-icon.png");
    }
    expect(password).toContain('data-testid="pa-lang-login-trigger"');
    expect(password).toContain('data-testid="pa-sso-button"');
    expect(password.match(/<form\b/g)).toHaveLength(1);
    expect(password).toContain('autoComplete="username"');
    expect(password).toContain('autoComplete="current-password"');
    expect(mfa).toContain('data-testid="pa-lang-mfa-trigger"');
    expect(mfa).not.toContain('autoComplete="current-password"');
  });

  it("does not consult the console rollout switch on either page", async () => {
    state.readRollout.mockClear();
    await signIn();
    await MfaPage();
    expect(state.readRollout).not.toHaveBeenCalled();
  });

  it("never offers password entry when staff SSO is required, including outages", async () => {
    state.staffOnly = true;
    try {
      for (const enabled of [true, false]) {
        state.sso = enabled;
        const html = await render(await signIn());
        expect(html).not.toContain("<input");
        expect(html).toContain(enabled ? "Continue with work sign-in" : "STF-SSO");
      }
      await expect(MfaPage()).rejects.toThrow("/login");
    } finally {
      state.sso = true;
      state.staffOnly = false;
    }
  });

  it("offers credentials without a dead SSO control when optional SSO is absent", async () => {
    state.sso = false;
    try {
      const html = await render(await signIn());
      expect(html).toContain('data-testid="pa-sso-unconfigured"');
      expect(html).not.toContain('data-testid="pa-sso-button"');
      expect(html).toContain('type="password"');
    } finally {
      state.sso = true;
    }
  });

  it.each(["email", "totp", "webauthn", "unknown"])("honours the factor cookie for %s", async (method) => {
    state.method = method;
    const html = await render(await MfaPage());
    expect(html).toContain(logo);
    expect(html).toContain('data-testid="pa-lang-mfa-trigger"');
    expect(html.match(/<h1\b/g)).toHaveLength(1);
    expect(html).toContain('data-testid="mfa-recovery-toggle"');
    expect(html.includes("mfa-passkey-button")).toBe(method === "webauthn");
    expect(html.match(/inputMode="numeric"/g) ?? []).toHaveLength(method === "webauthn" ? 0 : 6);
    expect(html.includes("Resend")).toBe(method === "email" || method === "unknown");
  });

  it("labels recovery instead of inviting another passkey attempt and keeps codes LTR", async () => {
    const html = await render(<MfaForm method="webauthn" initialRecovery />, "ar");
    expect(html).toMatch(/<input[^>]+mfa-recovery-input[^>]+dir="ltr"/);
    expect(html).not.toContain("mfa-passkey-button");
    const { auth } = await loadMessages("ar");
    const { mfa } = auth as { mfa: { useRecovery: string; headingPasskey: string; recoveryNote: string } };
    expect(html).toContain(mfa.useRecovery);
    expect(html).toContain(mfa.recoveryNote);
    expect(html).not.toContain(mfa.headingPasskey);
    expect(html).not.toContain("Verify with your passkey");
  });

  it("redirects verified users before rendering either page", async () => {
    state.signedIn = true;
    try {
      await expect(signIn()).rejects.toThrow("/platform");
      await expect(MfaPage()).rejects.toThrow("/platform");
    } finally {
      state.signedIn = false;
    }
  });
});
