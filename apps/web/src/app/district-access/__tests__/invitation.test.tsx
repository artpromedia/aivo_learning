// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import { SUPPORTED_LOCALES } from "@aivo/i18n-contract";
import { DistrictInvitationEntry } from "@/components/district-launch/DistrictInvitationEntry";
import DistrictAccessPage, { metadata } from "../page";

const mocks = vi.hoisted(() => ({
  enabled: false, locale: "en", preview: vi.fn(), user: vi.fn(), signOut: vi.fn(), password: vi.fn(),
}));
vi.mock("@aivo/feature-flags", () => ({ resolveEnterpriseFlags: () => ({ oneProductAccess: mocks.enabled }) }));
vi.mock("@/lib/auth/access-entry", () => ({ accessEntryEnabled: () => true }));
vi.mock("@/server/services/tenant-flags", () => ({ resolveWebTenantFlags: vi.fn() }));
vi.mock("@/lib/notification-preferences-display", () => ({ localTimeZone: () => "America/Chicago" }));
vi.mock("@/lib/auth/identity", () => ({ previewIdentityInvite: mocks.preview }));
vi.mock("@/lib/auth/session", () => ({ getCurrentUser: mocks.user, getSession: vi.fn() }));
vi.mock("@/lib/auth/actions", () => ({ signOutAction: mocks.signOut, acceptInviteWithPassword: mocks.password }));
vi.mock("@/lib/invites/analytics", () => ({ trackInviteEvent: vi.fn() }));
vi.mock("@/components/i18n/LanguageSwitcher", () => ({ LanguageSwitcher: () => <button>Language</button> }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("next-intl/server", () => ({
  getTranslations: async () => (key: string) => key,
  getLocale: async () => mocks.locale,
}));

const token = "h".repeat(43);
const invite = {
  email: "adult@example.org", role: "DISTRICT_ADMIN", districtName: "West School District",
  expiresAt: "2027-01-01T10:00:00Z", schoolName: null, name: null,
};
const returnTo = "/district-access?token=" + token;
const districtSignIn = "/signin?returnTo=%2Fadmin%2Fdistrict%2Flaunch%2Fda2";
function messagesFor(locale: string) {
  const { brand, language, mobile } = JSON.parse(readFileSync(`messages/${locale}.json`, "utf8"));
  return { brand, language, mobile: { pages: { inviteGate: mobile.pages.inviteGate } } };
}
const english = messagesFor("en");

async function mount(value: string | string[] = token) {
  const page = await DistrictAccessPage({ searchParams: Promise.resolve({ token: value }) });
  const content = page.type === DistrictInvitationEntry ? await DistrictInvitationEntry(page.props) : page;
  const messages = mocks.locale === "en" ? english : messagesFor(mocks.locale);
  const { container } = render(
    <NextIntlClientProvider locale={mocks.locale} timeZone="UTC" messages={messages}>
      {content}
    </NextIntlClientProvider>,
  );
  expect(metadata.referrer).toBe("no-referrer");
  expect(screen.getAllByRole("main")).toHaveLength(1);
  expect(screen.getAllByRole("img")).toHaveLength(1);
  expect(screen.getAllByTestId("auth-language-control")).toHaveLength(1);
  expect(screen.getAllByRole("heading", { level: 1 })).toHaveLength(1);
  expect(screen.getByRole("main").getAttribute("data-access-frame")).toBe(mocks.enabled ? "adult" : null);
  if (mocks.enabled) {
    expect(screen.getAllByRole("banner")).toHaveLength(1);
    expect(container.querySelector("a")?.getAttribute("href")).toBe("#main-content");
    expect(screen.getByRole("main").id).toBe("main-content");
  }
  return container;
}
beforeEach(() => {
  vi.stubEnv("IDENTITY_SVC_URL", "https://identity.invalid");
  mocks.locale = "en";
  mocks.user.mockResolvedValue(null);
  mocks.preview.mockResolvedValue({ ok: true, invite });
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe.each([false, true])("district access frame enabled=%s", (enabled) => {
  beforeEach(() => { mocks.enabled = enabled; });

  it("preserves the private return and guest activation fields", async () => {
    const root = await mount();
    expect(within(screen.getByRole("main")).getByRole("link").getAttribute("href")).toBe("/signin?returnTo=" + encodeURIComponent(returnTo));
    expect(screen.getByText(invite.email)).toBeTruthy();
    expect(root.textContent).toContain(invite.districtName);
    expect(root.textContent).toContain(enabled ? "Aivo Learning" : "AIVO");
    const time = root.querySelector("time");
    expect(time?.dateTime).toBe(invite.expiresAt);
    expect(time?.textContent).toContain(enabled ? "4:00" : invite.expiresAt);
    if (enabled) expect(time?.textContent).toContain("CST");
    fireEvent.click(screen.getByRole("button", { name: "Create a new account" }));
    expect(root.querySelector<HTMLInputElement>("[name=token]")?.value).toBe(token);
    expect(root.querySelectorAll("input[type=password][required][minlength='8']")).toHaveLength(2);
    expect(screen.getByRole("button", { name: "Create account and accept invitation" })).toBeTruthy();
  });

  it.each(["other@example.org", null])("keeps a signed-in account with email %s on sign-out only", async (email) => {
    mocks.user.mockResolvedValue({ email });
    const root = await mount();
    expect(screen.getByText(invite.email)).toBeTruthy();
    if (email) expect(screen.getByText(email)).toBeTruthy();
    expect(root.querySelector<HTMLInputElement>("[name=districtInviteReturn]")?.value).toBe(returnTo);
    expect(root.querySelector("input[type=password], main a")).toBeNull();
    expect(screen.getByRole("button", { name: "Sign out of this account" })).toBeTruthy();
    expect(screen.queryByRole("button", { name: /accept|decline|create/i })).toBeNull();
  });

  it.each(["accept", "decline"])("lets the matching account %s once and shows its receipt", async (decision) => {
    mocks.user.mockResolvedValue({ email: " ADULT@EXAMPLE.ORG " });
    const send = vi.fn().mockResolvedValue(Response.json({ id: "decision-1", state: decision === "accept" ? "accepted" : "declined" }));
    vi.stubGlobal("fetch", send);
    const root = await mount();
    expect(root.querySelector("input, main a")).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: new RegExp(decision + " invitation", "i") }));
    expect((await screen.findByRole("status")).textContent).toContain("decision-1");
    expect(send).toHaveBeenCalledTimes(1);
    const [url, options] = send.mock.calls[0]!;
    expect(url).toBe("/api/bff/identity/api/staff/district-invitations/decide");
    expect(JSON.parse(options.body)).toEqual({ token, decision, operationId: options.headers["Idempotency-Key"] });
    expect(within(screen.getByRole("main")).getByRole("link").getAttribute("href")).toBe(districtSignIn);
  });

  it("keeps an uncertain decision retryable with the original operation key", async () => {
    mocks.user.mockResolvedValue({ email: invite.email });
    const send = vi.fn()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValueOnce(Response.json({ id: "accepted-1", state: "accepted" }));
    vi.stubGlobal("fetch", send);
    await mount();
    const accept = screen.getByRole("button", { name: "Accept invitation" });
    fireEvent.click(accept);
    expect((await screen.findByRole("alert")).textContent).toContain(enabled ? "Aivo Learning" : "AIVO");
    expect(screen.queryByRole("status")).toBeNull();
    fireEvent.click(accept);
    expect((await screen.findByRole("status")).textContent).toContain("accepted-1");
    expect(send.mock.calls[0]![1].body).toBe(send.mock.calls[1]![1].body);
  });

  it("does not preview a malformed token or read a session for another role", async () => {
    await mount([token, token]);
    expect(mocks.preview).not.toHaveBeenCalled();
    cleanup();
    mocks.preview.mockResolvedValue({ ok: true, invite: { ...invite, role: "teacher" } });
    await mount();
    expect(screen.getByTestId("invite-unavailable-invalid").textContent).not.toContain(invite.email);
    expect(mocks.user).not.toHaveBeenCalled();
  });

  it.each([[410, null, "expired"], [404, "NOT_IDENTITY_INVITE", "invalid"]] as const)(
    "retains the %i terminal state with only the permitted actions", async (status, code, reason) => {
      mocks.preview.mockResolvedValue({ ok: false, status, code });
      await mount();
      const alert = screen.getByTestId("invite-unavailable-" + reason);
      expect(Boolean(alert.querySelector("button"))).toBe(status === 410);
      expect(alert.querySelector("a")?.getAttribute("href")).toBe(districtSignIn);
      expect(alert.outerHTML).not.toContain(token);
      expect(mocks.user).not.toHaveBeenCalled();
    },
  );
});

it.each(SUPPORTED_LOCALES)("uses the full product name and localized review in %s", async (locale) => {
  mocks.enabled = true;
  mocks.locale = locale;
  const root = await mount();
  expect(root.textContent).toContain("Aivo Learning");
  if (locale !== "en") expect(root.textContent).not.toContain("Create a new account");
  expect(root.querySelector('bdi[dir="ltr"]')?.textContent).toBe(invite.email);
});
