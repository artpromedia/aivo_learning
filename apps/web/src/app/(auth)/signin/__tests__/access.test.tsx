// @vitest-environment jsdom
import { cleanup, render, screen, fireEvent, waitFor } from "@testing-library/react";
import { NextIntlClientProvider, createTranslator } from "next-intl";
import { beforeEach, afterEach, it, describe, expect, vi } from "vitest";
import { SUPPORTED_LOCALES, type SupportedLocale } from "@aivo/i18n-contract";
import { loadCatalog } from "@/i18n/catalog";
import { defaultAuthCapabilities } from "@/lib/auth/capabilities";
import { AuthScreenShell } from "@/components/auth/clerk/AuthScreenShell";
import Page from "../page";
import Layout from "../../layout";

const stub = vi.hoisted(() => ({
  gate: vi.fn(),
  user: vi.fn(),
  capabilities: vi.fn(),
  entry: vi.fn(),
  cookies: vi.fn(),
  profiles: vi.fn(),
  fetch: vi.fn(),
  translate: vi.fn(),
  push: vi.fn(),
  authenticateWithRedirect: vi.fn(),
  create: vi.fn(),
  register: vi.fn(),
}));
vi.mock("next/navigation", () => ({
  redirect: (path: string) => {
    throw new Error(path);
  },
  useRouter: () => ({ push: stub.push }),
  usePathname: () => "/signin",
}));
vi.mock("next-intl/server", () => ({ getTranslations: stub.translate }));
vi.mock("@/hooks/useLocalePreferences", () => ({
  useLocalePreferences: () => ({ options: [] }),
  useLocaleErrorMessage: () => vi.fn(),
}));
vi.mock("@/lib/one-product/area-flags", () => ({ oneProductAccessEnabled: stub.gate }));
vi.mock("@/lib/auth/access-entry", () => ({ accessEntryEnabled: stub.entry }));
vi.mock("@/lib/auth/session", () => ({ getCurrentUser: stub.user }));
vi.mock("@/lib/auth/roles", () => ({ roleHome: () => "/parent" }));
vi.mock("@/lib/auth/provider-mode", () => ({
  clerkWebEnabled: () => true,
  serverAuthCapabilities: stub.capabilities,
}));
vi.mock("@/server/auth/device-learner-profiles", () => ({
  readCookieIds: stub.cookies,
  resolveDeviceProfiles: stub.profiles,
}));
vi.mock("@/server/db/client", () => ({ getDb: async () => ({}) }));
vi.mock("@/lib/auth/analytics", () => ({ trackAuthEvent: vi.fn() }));
vi.mock("@clerk/nextjs", () => ({ useAuth: () => ({ isLoaded: true, isSignedIn: false }) }));
vi.mock("@clerk/nextjs/legacy", () => ({
  useSignIn: () => ({
    isLoaded: true,
    signIn: { create: stub.create, authenticateWithRedirect: stub.authenticateWithRedirect },
  }),
  useSignUp: () => ({ isLoaded: true, signUp: { create: stub.register } }),
}));
vi.mock("@/components/auth/clerk/ExchangeRunner", () => ({ ExchangeRunner: () => null }));
vi.mock("@/components/auth/clerk/UnifiedStart", () => ({ UnifiedStart: () => <p>Unified</p> }));
vi.mock("@/components/auth/AuthAppPrompt", () => ({ AuthAppPrompt: () => null }));
vi.mock("@/components/auth/SigninForm", () => ({ SigninForm: () => null }));
vi.mock("@/components/auth/DistrictSigninForm", () => ({ DistrictSigninForm: () => null }));
vi.mock("@/components/auth/AuthAdultLearnerToggle", () => ({ AuthAdultLearnerToggle: () => null }));
vi.mock("@/components/i18n/FamilyCascadeDialog", () => ({ FamilyCascadeDialog: () => null }));

beforeEach(() => {
  vi.clearAllMocks();
  stub.user.mockResolvedValue(null);
  stub.entry.mockReturnValue(true);
  stub.cookies.mockResolvedValue([]);
  stub.capabilities.mockReturnValue(defaultAuthCapabilities());
  stub.fetch.mockResolvedValue(Response.json({ mode: "password" }));
  vi.stubGlobal("fetch", stub.fetch);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
async function show(enabled: boolean, locale: SupportedLocale = "en", query = {}) {
  stub.gate.mockReturnValue(enabled);
  const messages = await loadCatalog(locale);
  stub.translate.mockImplementation(async (namespace: string) => createTranslator({ locale, messages, namespace }));
  const page = await Page({ searchParams: Promise.resolve(query) });
  const content = await AuthScreenShell(page.props);
  return render(
    <NextIntlClientProvider messages={messages} locale={locale} timeZone="UTC">
      <Layout>{content}</Layout>
    </NextIntlClientProvider>,
  );
}
function submit() {
  const form = document.querySelector("form")!;
  fireEvent.change(screen.getByRole("textbox"), { target: { value: "sample@example.invalid" } });
  fireEvent.submit(form);
}

describe("email-first access", () => {
  it("reads no design choice before signed-in, invitation and remembered learner redirects", async () => {
    stub.user.mockResolvedValueOnce({ role: "parent" });
    await expect(Page({ searchParams: Promise.resolve({}) })).rejects.toThrow("/parent");
    await expect(Page({ searchParams: Promise.resolve({ invite: "invite-id" }) })).rejects.toThrow(
      "/invite/invite-id",
    );
    stub.cookies.mockResolvedValueOnce(["fictional"]);
    stub.profiles.mockResolvedValueOnce({ profiles: [{}] });
    await expect(Page({ searchParams: Promise.resolve({}) })).rejects.toThrow("/signin/learner");
    expect(stub.gate).not.toHaveBeenCalled();
  });
  it("does not replace the existing provider flow outside V2", async () => {
    stub.entry.mockReturnValue(false);
    await show(true);
    expect(screen.getByText("Unified")).toBeTruthy();
    expect(stub.gate).not.toHaveBeenCalled();
  });
  it("keeps today's heading and markup when the switch is off", async () => {
    const { container } = await show(false);
    expect(screen.getByRole("heading", { name: "Sign in to Aivo" })).toBeTruthy();
    expect(container.querySelector("[data-access-frame]")).toBeNull();
    expect(container.querySelector(".aivo-access-grid")).toBeTruthy();
  });
  it.each([false, true])("keeps the session-ended notice in the adult flow (%s)", async (enabled) => {
    stub.cookies.mockResolvedValue(["fictional"]);
    stub.profiles.mockResolvedValue({ profiles: [{ id: "learner-a" }] });
    const { container } = await show(enabled, "en", { reason: "expired", returnTo: "/parent/progress" });
    expect(screen.getByTestId("auth-notice-banner").textContent).toBe(
      "For your family’s security, please sign in again.",
    );
    expect(stub.profiles).not.toHaveBeenCalled();
    expect(Boolean(container.querySelector("[data-access-frame]"))).toBe(enabled);
  });
  it.each([false, true])("keeps the signup intent on family email verification (%s)", async (enabled) => {
    const prepareEmailAddressVerification = vi.fn();
    stub.register.mockResolvedValueOnce({ id: "signup", prepareEmailAddressVerification });
    const { container } = await show(enabled, "en", { intent: "signup" });
    submit();
    await waitFor(() => expect(container.querySelector('[autocomplete="one-time-code"]')).toBeTruthy());
    expect(stub.register).toHaveBeenCalledWith({ emailAddress: "sample@example.invalid" });
    expect(prepareEmailAddressVerification).toHaveBeenCalledWith({ strategy: "email_code" });
    expect(stub.create).not.toHaveBeenCalled();
    expect(Boolean(container.querySelector("[data-access-frame]"))).toBe(enabled);
  });
  it.each([false, true])("keeps password recovery on the reset code path (%s)", async (enabled) => {
    stub.create.mockResolvedValueOnce({ id: "reset" });
    const { container } = await show(enabled, "en", { recovery: "1" });
    submit();
    await waitFor(() => expect(container.querySelector('[autocomplete="one-time-code"]')).toBeTruthy());
    expect(stub.create).toHaveBeenCalledWith({
      identifier: "sample@example.invalid",
      strategy: "reset_password_email_code",
    });
    expect(stub.register).not.toHaveBeenCalled();
    expect(Boolean(container.querySelector("[data-access-frame]"))).toBe(enabled);
  });
  it.each(SUPPORTED_LOCALES)(
    "uses one official logo, one main, and the full product name in %s",
    async (locale) => {
      const { container } = await show(true, locale);
      expect(container.querySelectorAll('img[src*="aivo-logo"]')).toHaveLength(1);
      expect(screen.getByRole("img", { name: "Aivo Learning" })).toBeTruthy();
      const firstLink = screen.getAllByRole("link")[0];
      expect(firstLink.getAttribute("href")).toBe("#main-content");
      expect(firstLink.textContent).toBe(
        createTranslator({ locale, messages: await loadCatalog(locale) })("nav.skipToContent"),
      );
      expect(screen.getByRole("main").id).toBe("main-content");
      expect(screen.getByRole("main").getAttribute("data-access-frame")).toBe("adult");
      expect(container.querySelector('a[href="/legal/privacy"]')?.textContent).toContain("Aivo Learning");
      expect(container.querySelector('a[href="/trust/privacy-child-data"]')).toBeTruthy();
      expect(container.querySelectorAll('button[type="submit"]')).toHaveLength(1);
      expect(container.querySelectorAll('input[type="password"]')).toHaveLength(0);
    },
  );
  it.each([false, true])("retains email discovery, password failure and code selection (%s)", async (enabled) => {
    await show(enabled);
    stub.create.mockRejectedValueOnce(new Error("invalid")).mockResolvedValueOnce({ supportedFirstFactors: [] });
    submit();
    const password = await screen.findByLabelText("Password");
    expect(stub.fetch).toHaveBeenCalledWith(
      "/api/bff/identity/api/auth/discover",
      expect.objectContaining({ method: "POST", cache: "no-store" }),
    );
    fireEvent.change(password, { target: { value: "fictional" } });
    fireEvent.submit(password.closest("form")!);
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(stub.push).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("Email me a code instead"));
    await waitFor(() => expect(document.querySelector('[autocomplete="one-time-code"]')).toBeTruthy());
  });
  it("keeps organization discovery on the configured provider path", async () => {
    await show(true);
    stub.fetch.mockResolvedValueOnce(Response.json({ mode: "sso", ssoLoginUrl: "/api/sso/oidc/school/login" }));
    submit();
    await waitFor(() =>
      expect(stub.authenticateWithRedirect).toHaveBeenCalledWith(
        expect.objectContaining({ strategy: "enterprise_sso", identifier: "sample@example.invalid" }),
      ),
    );
  });
  it("keeps invalid organization targets on this screen", async () => {
    await show(true);
    stub.fetch.mockResolvedValueOnce(Response.json({ mode: "sso", ssoLoginUrl: "https://example.invalid/login" }));
    submit();
    expect(await screen.findByRole("alert")).toBeTruthy();
    expect(stub.authenticateWithRedirect).not.toHaveBeenCalled();
  });
});
