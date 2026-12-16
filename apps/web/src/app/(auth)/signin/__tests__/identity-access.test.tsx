// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { NextIntlClientProvider, createTranslator } from "next-intl";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SUPPORTED_LOCALES, type SupportedLocale } from "@aivo/i18n-contract";
import { loadCatalog } from "@/i18n/catalog";
import { InnerAuthScreenShell } from "@/components/auth/InnerAuthShell";
import { AuthScreenShell } from "@/components/auth/clerk/AuthScreenShell";
import Layout from "../../layout";
import District from "../district/page";
import Legacy from "../legacy/page";
import Forgot from "../../forgot-password/page";
import Reset from "../../reset-password/page";

const io = vi.hoisted(() => ({
  enabled: vi.fn(), current: vi.fn(), provider: vi.fn(), notice: vi.fn(),
  translate: vi.fn(), signIn: vi.fn(), sso: vi.fn(), verify: vi.fn(), fetch: vi.fn(),
}));
vi.mock("@/lib/one-product/area-flags", () => ({ oneProductAccessEnabled: io.enabled }));
vi.mock("@/lib/auth/session", () => ({ getCurrentUser: io.current }));
vi.mock("@/lib/auth/provider-mode", () => ({ clerkWebEnabled: io.provider, authProviderMode: () => "dual" }));
vi.mock("@/lib/auth/access-entry", () => ({ accessEntryEnabled: () => true }));
vi.mock("@/lib/auth/legacy-notice", () => ({ readLegacyNotice: io.notice }));
vi.mock("@/lib/auth/actions", () => ({ signInWithRole: io.signIn, verifyMfaAction: io.verify }));
vi.mock("@/components/auth/sso", () => ({ startSsoForEmail: io.sso }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => { throw new Error(url); },
  useRouter: () => ({ push: vi.fn() }),
  useSearchParams: () => new URLSearchParams(),
  usePathname: () => "/signin",
}));
vi.mock("next-intl/server", () => ({ getTranslations: io.translate }));
vi.mock("@/hooks/useLocalePreferences", () => ({
  useLocalePreferences: () => ({ options: [] }), useLocaleErrorMessage: () => vi.fn(),
}));
vi.mock("@/components/i18n/FamilyCascadeDialog", () => ({ FamilyCascadeDialog: () => null }));
vi.mock("@/components/auth/AuthAppPrompt", () => ({ AuthAppPrompt: () => null }));

const returnTo = "/admin/district/overview";
const routes = {
  district: () => District({ searchParams: Promise.resolve({ returnTo, error: "login_failed" }) }),
  legacy: () => Legacy({ searchParams: Promise.resolve({ returnTo }) }),
  notice: () => Legacy({ searchParams: Promise.resolve({ notice: "clerk_required" }) }),
  forgot: () => Forgot({ searchParams: Promise.resolve({ credential: "identity" }) }),
  reset: () => Reset({ searchParams: Promise.resolve({ token: "  fixture-link  " }) }),
};
type Route = keyof typeof routes;

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal("fetch", io.fetch);
  io.current.mockResolvedValue(null);
  io.provider.mockReturnValue(true);
  io.notice.mockResolvedValue({ org: "Example School" });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

async function mount(route: Route, enabled: boolean, locale: SupportedLocale = "en") {
  io.enabled.mockReturnValue(enabled);
  const messages = await loadCatalog(locale);
  io.translate.mockImplementation(async (namespace: string) => createTranslator({ locale, messages, namespace }));
  const page = await routes[route]();
  const content = page.type === InnerAuthScreenShell ? await InnerAuthScreenShell(page.props)
    : page.type === AuthScreenShell ? await AuthScreenShell(page.props) : page;
  return render(
    <NextIntlClientProvider messages={messages} locale={locale} timeZone="UTC" onError={e => { throw e; }}>
      <Layout>{content}</Layout>
    </NextIntlClientProvider>,
  );
}

describe("identity password routes", () => {
  it("checks the provider and current session before choosing a frame", async () => {
    io.provider.mockReturnValue(false);
    await expect(routes.legacy()).rejects.toThrow("/signin");
    expect(io.current).not.toHaveBeenCalled();
    io.provider.mockReturnValue(true);
    io.current.mockResolvedValue({ role: "parent" });
    await expect(routes.district()).rejects.toThrow("/parent/home");
    await expect(routes.legacy()).rejects.toThrow(returnTo);
    await expect(Legacy({ searchParams: Promise.resolve({ returnTo: "//outside.invalid" }) })).rejects.toThrow("/parent/home");
    expect(io.enabled).not.toHaveBeenCalled();
  });

  it("sends bare recovery and blank tokens to adult recovery before reading the frame switch", async () => {
    await expect(Forgot({})).rejects.toThrow("/signin?adult=1&recovery=1");
    await expect(Reset({ searchParams: Promise.resolve({ token: " " }) })).rejects.toThrow("/signin?adult=1&recovery=1");
    expect(io.enabled).not.toHaveBeenCalled();
  });

  for (const enabled of [false, true]) {
    it.each(Object.keys(routes) as Route[])("renders the %s page with access=" + enabled, async route => {
      const { container } = await mount(route, enabled);
      expect(screen.getAllByRole("main")).toHaveLength(1);
      expect(container.querySelectorAll('[data-access-frame="adult"]')).toHaveLength(enabled ? 1 : 0);
      expect(container.querySelectorAll("aside")).toHaveLength(enabled ? 0 : 1);
      expect(screen.getAllByTestId("auth-language-control")).toHaveLength(1);
      if (route === "notice") {
        expect(io.notice).toHaveBeenCalledOnce();
        expect(screen.getByTestId("auth-legacy-continue-org").textContent).toContain("Example School");
        expect(container.querySelector('a[href="/signin/review"]')).toBeTruthy();
      }
      if (route === "district") {
        expect(screen.getByRole("alert").textContent).toContain("Check your email or password");
        expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
          enabled ? "Sign in to Aivo Learning for Districts" : "Sign in to Aivo for Districts",
        );
      }
      if (route === "legacy") {
        expect(container.textContent).toContain(enabled ? "New to Aivo Learning?" : "New to Aivo?");
        expect(container.querySelectorAll("button[aria-pressed]")).toHaveLength(4);
      }
    });

    it.each(["district", "legacy"] as const)("preserves SSO, MFA and return path for %s with access=" + enabled, async route => {
      const { container } = await mount(route, enabled);
      expect(container.querySelector('a[href="/forgot-password?credential=identity"]')).toBeTruthy();
      const form = container.querySelector("form")!;
      expect(new FormData(form).get("door")).toBe(route);
      expect(new FormData(form).get("role")).toBe(route === "district" ? "district_admin" : "parent");
      expect(new FormData(form).get("returnTo")).toBe(returnTo);
      io.sso.mockResolvedValue({ ok: false, message: "Try again" });
      fireEvent.change(screen.getByRole("textbox"), { target: { value: "school@example.invalid" } });
      fireEvent.click(screen.getByRole("button", { name: /SSO/ }));
      await screen.findByText("Try again");
      expect(io.sso).toHaveBeenCalledWith("school@example.invalid", returnTo);
      io.signIn.mockResolvedValue({ mfaPending: true, mfaMethod: "totp", mfaToken: "fixture-challenge" });
      fireEvent.submit(form);
      const code = await screen.findByLabelText("Verification code");
      expect(container.querySelector('input[name="password"]')).toBeNull();
      fireEvent.change(code, { target: { value: "123456" } });
      io.verify.mockResolvedValue({ ok: false, code: "invalid_code" });
      fireEvent.submit(container.querySelector("form")!);
      await waitFor(() => expect(io.verify).toHaveBeenCalledWith("fixture-challenge", "123456", returnTo));
      expect((await screen.findByRole("alert")).textContent).toContain("try again");
    });

    it("keeps both identity recovery actions and requires receipts with access=" + enabled, async () => {
      const forgot = await mount("forgot", enabled);
      io.fetch.mockResolvedValueOnce(Response.json({ ok: true }));
      fireEvent.change(screen.getByRole("textbox"), { target: { value: "school@example.invalid" } });
      fireEvent.submit(forgot.container.querySelector("form")!);
      expect((await screen.findByRole("status")).textContent).toContain("Check your email");
      expect(io.fetch).toHaveBeenCalledWith("/api/auth/forgot-password", expect.objectContaining({
        method: "POST", body: JSON.stringify({ email: "school@example.invalid" }),
      }));
      forgot.unmount();
      const reset = await mount("reset", enabled);
      const newPassword = "Fixture!Strong83Word";
      expect(reset.container.innerHTML).not.toContain("fixture-link");
      for (const input of reset.container.querySelectorAll('input[autocomplete="new-password"]')) {
        fireEvent.change(input, { target: { value: newPassword } });
      }
      io.fetch.mockResolvedValueOnce(Response.json({ ok: false }));
      fireEvent.submit(reset.container.querySelector("form")!);
      expect((await screen.findByRole("alert")).textContent).toContain("invalid or expired");
      expect(io.fetch).toHaveBeenCalledWith("/api/auth/reset-password", expect.objectContaining({
        method: "POST", body: JSON.stringify({ token: "fixture-link", newPassword }),
      }));
      io.fetch.mockResolvedValueOnce(Response.json({ ok: true }));
      fireEvent.submit(reset.container.querySelector("form")!);
      await screen.findByText("Password updated");
      expect(reset.container.querySelectorAll('img[src*="aivo-logo-"]')).toHaveLength(enabled ? 1 : 2);
    });
  }

  it.each(SUPPORTED_LOCALES)("uses one logo, one heading and the product name in %s", async locale => {
    for (const route of Object.keys(routes) as Route[]) {
      const { container, unmount } = await mount(route, true, locale);
      expect(container.querySelectorAll('img[src*="aivo-logo-"]')).toHaveLength(1);
      expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
      if (route === "district" || route === "legacy") {
        expect(container.textContent).toContain("Aivo Learning");
        expect(container.textContent).not.toMatch(/Aivo(?! Learning)/);
      }
      unmount();
    }
  });
});
