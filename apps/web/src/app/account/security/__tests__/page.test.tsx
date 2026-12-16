// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { User } from "@/lib/contracts/types";
import { SettingsView } from "@/components/parent/views/SettingsView";
import AccountSecurityPage from "../page";

const session = vi.hoisted(() => ({ provider: "clerk", role: "parent", enabled: false, signedIn: true }));
vi.mock("@/lib/auth/session", () => ({ getSession: async () => session.signedIn ? session : null }));
vi.mock("next/navigation", () => ({ redirect: (href: string) => { throw Error(href); } }));
vi.mock("@/lib/one-product/area-flags", () => ({ oneProductAccessEnabled: () => session.enabled }));
vi.mock("@/lib/auth/provider-mode", () => ({ clerkWebEnabled: () => true }));
vi.mock("@/lib/auth/access-entry", () => ({ accessEntryEnabled: () => true }));
vi.mock("@/server/auth/device-learner-profiles", () => ({
  readCookieIds: async () => [],
  readPreviousPairingCandidates: async () => [],
}));
vi.mock("@/components/parent/ParentLearnerContext", () => ({
  useParentLearners: () => ({ activeLearner: null }),
}));
vi.mock("@/components/i18n/LanguageSwitcher", () => ({ LanguageSwitcher: () => null }));
vi.mock("@clerk/nextjs", () => ({
  useUser: () => ({ isLoaded: false }),
  useAuth: () => ({}),
  useReverification: (fn: unknown) => fn,
}));
vi.mock("@/lib/auth/actions", () => ({ signOutAction: vi.fn() }));
vi.mock("next-intl", () => ({
  useLocale: () => "en",
  useTranslations: (scope: string) => (key: string) => `${scope}.${key}`,
}));
vi.mock("next-intl/server", () => ({
  getTranslations: async (scope: string) => (key: string) => `${scope}.${key}`,
}));

beforeEach(() => {
  Object.assign(session, { provider: "clerk", role: "parent", enabled: false, signedIn: true });
});
afterEach(cleanup);

describe("Account security frames", () => {
  it("scopes the Clerk panel's access styles without restyling the parent tabs", () => {
    render(
      <SettingsView
        user={{ id: "parent-1" } as User}
        tenantId="family"
        initialTab="security"
        clerkAccount
        accessV2
      />,
    );
    expect(screen.getByRole("status").closest(".aivo-access")).not.toBeNull();
    expect(screen.getByRole("button", { name: "parent.settings.tabs.security" }).closest(".aivo-access")).toBeNull();
  });
});

describe.each([false, true])("Account security with the access frame %s", (enabled) => {
  beforeEach(() => { session.enabled = enabled; });

  it.each([
    { role: "parent", signedIn: false, provider: "clerk", destination: "/signin?returnTo=%2Faccount%2Fsecurity" },
    { role: "learner", signedIn: true, provider: "clerk", destination: "/learner" },
    { role: "parent", signedIn: true, provider: "legacy", destination: "/parent/settings" },
  ])("keeps the existing redirect to $destination", async ({ role, signedIn, provider, destination }) => {
    Object.assign(session, { role, signedIn, provider });
    await expect(AccountSecurityPage({ searchParams: Promise.resolve({}) })).rejects.toThrow(destination);
  });

  it.each([
    { role: "parent", home: "/parent/home" },
    { role: "teacher", home: "/teacher", setup: "password" },
    { role: "caregiver", home: "/caregiver" },
    { role: "therapist", home: "/therapist" },
    { role: "case_manager", home: "/staff/me/caseload" },
    { role: "counselor", home: "/staff/me/caseload" },
    { role: "paraprofessional", home: "/teacher/students" },
    { role: "community_facilitator", home: "/facilitator" },
    { role: "sponsor_admin", home: "/admin/sponsor" },
    { role: "school_admin", home: "/admin" },
    { role: "sped_lead", home: "/admin" },
    { role: "district_admin", home: "/admin" },
    { role: "platform_admin", home: "/platform-handoff" },
  ])("links the standalone page back to the $role home", async ({ role, setup, home }) => {
    session.role = role;
    render(await AccountSecurityPage({ searchParams: Promise.resolve({ setup }) }));
    const back = screen.getByRole("link", { name: "common.actions.backToDashboard" });
    expect(back.getAttribute("href")).toBe(home);
    const main = screen.getByRole("main");
    expect(Boolean(main.querySelector('[data-access-step="security"]'))).toBe(enabled);
    expect(Boolean(main.closest("[data-aivo-workspace]"))).toBe(enabled);
    expect(main.contains(screen.getByRole("status"))).toBe(true);
    expect(Boolean(document.querySelector('a[href="#main-content"]'))).toBe(enabled);
    if (enabled) expect(main.querySelector("#main-content")?.getAttribute("tabindex")).toBe("-1");
  });
});
