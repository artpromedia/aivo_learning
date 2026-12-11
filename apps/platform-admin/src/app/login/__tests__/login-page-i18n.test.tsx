/**
 * /login render contract (node env, static markup):
 *   · the page includes the language-picker TRIGGER, sourced from the contract
 *     registry — present BEFORE any account request could resolve (the static
 *     render performs none), and named for the current language;
 *   · the sign-in card and internal-use band render from the `auth` catalog,
 *     in the active locale;
 *   · the same page renders fully translated for a non-English locale.
 */
import { describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import type { ComponentProps, ReactElement } from "react";

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  redirect: vi.fn(() => {
    throw new Error("redirect must not run for a signed-out visitor");
  }),
}));

// Signed-out visitor: the page renders the sign-in screen, no redirect.
vi.mock("@/lib/auth/session", () => ({
  getCurrentPlatformUser: async () => null,
}));

// next/image needs the Next runtime; a plain img preserves the markup contract.
vi.mock("next/image", () => ({
  default: (props: Record<string, unknown>) => {
    const { alt, src, width, height } = props as { alt: string; src: string; width?: number; height?: number };
    // eslint-disable-next-line @next/next/no-img-element
    return <img alt={alt} src={src} width={width} height={height} />;
  },
}));

import LoginPage from "@/app/login/page";
import { loadMessages } from "@/i18n/messages";

async function renderLogin(locale: "en" | "fr"): Promise<string> {
  const messages = (await loadMessages(locale)) as ComponentProps<typeof NextIntlClientProvider>["messages"];
  const page = (await LoginPage({ searchParams: Promise.resolve({}) })) as ReactElement;
  return renderToStaticMarkup(
    <NextIntlClientProvider locale={locale} timeZone="UTC" messages={messages}>
      {page}
    </NextIntlClientProvider>,
  );
}

describe("/login i18n render", () => {
  it("includes the language picker trigger, named for the current language (en)", async () => {
    const html = await renderLogin("en");
    expect(html).toContain('data-testid="pa-lang-login-trigger"');
    expect(html).toContain('aria-label="Language: English"');
    // The visible trigger label is the static native name from the registry.
    expect(html).toContain(">English<");
    // Sign-in card + band from the auth catalog.
    expect(html).toContain("Sign in");
    expect(html).not.toContain('data-testid="pa-sso-button"');
    expect(html).toContain("Authorized Aivo platform staff only");
  });

  it("renders fully translated for fr — picker trigger included", async () => {
    const html = await renderLogin("fr");
    expect(html).toContain('data-testid="pa-lang-login-trigger"');
    expect(html).toContain("Langue : Français");
    expect(html).toContain("Se connecter");
    expect(html).not.toContain('data-testid="pa-sso-button"');
    expect(html).toContain("Réservé au personnel autorisé de la plateforme Aivo");
    // No English chrome leaks through.
    expect(html).not.toContain("Use your Aivo staff account");
  });
});
