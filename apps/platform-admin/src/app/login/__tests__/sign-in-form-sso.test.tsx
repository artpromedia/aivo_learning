/**
 * SSO availability is server-derived: the /login page offers "Continue with
 * AIVO SSO" only when every PLATFORM_SSO_* setting the start + callback
 * routes need is present; otherwise the button renders disabled with an
 * explanation. SSO callback errors (?error=sso_*) render a specific message.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import type { ComponentProps, ReactElement } from "react";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  redirect: vi.fn(() => {
    throw new Error("redirect must not run for a signed-out visitor");
  }),
}));
vi.mock("@/lib/auth/session", () => ({ getCurrentPlatformUser: async () => null }));
vi.mock("next/image", () => ({
  default: (props: Record<string, unknown>) => {
    const { alt, src } = props as { alt: string; src: string };
    // eslint-disable-next-line @next/next/no-img-element
    return <img alt={alt} src={src} />;
  },
}));

import LoginPage from "@/app/login/page";
import { platformSsoConfigured } from "@/lib/auth/sso";
import { loadMessages } from "@/i18n/messages";

const SSO_ENV = {
  PLATFORM_SSO_AUTHORIZE_URL: "https://idp.example/authorize",
  PLATFORM_SSO_TOKEN_URL: "https://idp.example/token",
  PLATFORM_SSO_CLIENT_ID: "client",
  PLATFORM_SSO_JWKS_URL: "https://idp.example/jwks",
  PLATFORM_SSO_ISSUER: "https://idp.example",
  JWT_PRIVATE_KEY: "pem",
  JWT_PUBLIC_KEY: "pem",
  INTERNAL_SERVICE_KEY: "k",
  IDENTITY_SVC_URL: "http://identity-svc:3000",
};

const saved: Record<string, string | undefined> = {};
beforeEach(() => {
  for (const k of Object.keys(SSO_ENV)) {
    saved[k] = process.env[k];
    delete process.env[k];
  }
});
afterEach(() => {
  for (const [k, v] of Object.entries(saved)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
});

async function renderLogin(searchParams: { error?: string } = {}): Promise<string> {
  const messages = (await loadMessages("en")) as ComponentProps<typeof NextIntlClientProvider>["messages"];
  const page = (await LoginPage({ searchParams: Promise.resolve(searchParams) })) as ReactElement;
  return renderToStaticMarkup(
    <NextIntlClientProvider locale="en" messages={messages}>
      {page}
    </NextIntlClientProvider>,
  );
}

function ssoButton(html: string): string {
  const m = html.match(/<button[^>]*data-testid="pa-sso-button"[^>]*>/);
  expect(m).not.toBeNull();
  return m![0];
}

describe("platformSsoConfigured", () => {
  it("is false when any required setting is missing or blank", () => {
    expect(platformSsoConfigured({ ...SSO_ENV })).toBe(true);
    for (const k of Object.keys(SSO_ENV)) {
      expect(platformSsoConfigured({ ...SSO_ENV, [k]: undefined }), k).toBe(false);
      expect(platformSsoConfigured({ ...SSO_ENV, [k]: "  " }), k).toBe(false);
    }
  });
});

describe("/login SSO availability", () => {
  it("unconfigured SSO: button disabled and explained", async () => {
    const html = await renderLogin();
    const btn = ssoButton(html);
    expect(btn).toContain("disabled");
    expect(btn).toContain('data-sso-enabled="false"');
    expect(btn).toContain('aria-describedby="pa-sso-unconfigured"');
    expect(html).toContain("AIVO SSO isn&#x27;t enabled for this environment");
  });

  it("partially configured SSO (authorize + client id only) is still unavailable", async () => {
    process.env.PLATFORM_SSO_AUTHORIZE_URL = SSO_ENV.PLATFORM_SSO_AUTHORIZE_URL;
    process.env.PLATFORM_SSO_CLIENT_ID = SSO_ENV.PLATFORM_SSO_CLIENT_ID;
    expect(ssoButton(await renderLogin())).toContain('data-sso-enabled="false"');
  });

  it("fully configured SSO: button enabled, no hint", async () => {
    Object.assign(process.env, SSO_ENV);
    const html = await renderLogin();
    const btn = ssoButton(html);
    expect(btn).not.toMatch(/\sdisabled(=|\s|>)/);
    expect(btn).toContain('data-sso-enabled="true"');
    expect(html).not.toContain("pa-sso-unconfigured");
  });

  it.each([
    ["sso_unavailable", "AIVO SSO isn&#x27;t available right now"],
    ["sso_unconfigured", "AIVO SSO isn&#x27;t available right now"],
    ["sso_denied", "SSO sign-in was cancelled or denied."],
    ["sso_invalid", "SSO sign-in couldn&#x27;t be verified."],
    ["sso_expired", "Your SSO sign-in took too long and expired."],
    ["sso_not_authorized", "Your SSO identity isn&#x27;t authorized"],
    ["sso_unreachable", "Couldn&#x27;t reach the SSO provider."],
    ["unauthorized", "Your account is not authorized for the control plane."],
  ])("?error=%s renders a specific alert", async (code, expected) => {
    const html = await renderLogin({ error: code });
    expect(html).toContain('role="alert"');
    expect(html).toContain(expected);
  });

  it("an unknown ?error value renders no alert and is never echoed", async () => {
    const html = await renderLogin({ error: "<img src=x onerror=alert(1)>" });
    expect(html).not.toContain('data-testid="pa-login-error"');
    expect(html).not.toContain("onerror");
  });
});
