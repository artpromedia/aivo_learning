// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { User } from "@/lib/contracts/types";
import { SettingsView } from "@/components/parent/views/SettingsView";
import AccountSecurityPage from "../page";

const session = vi.hoisted(() => ({ provider: "clerk", role: "parent" }));
vi.mock("@/lib/auth/session", () => ({ getSession: async () => session }));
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
  useTranslations: (scope: string) => (key: string) => `${scope}.${key}`,
}));
vi.mock("next-intl/server", () => ({
  getTranslations: async (scope: string) => (key: string) => `${scope}.${key}`,
}));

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

  it.each([
    { role: "parent", home: "/parent/home" },
    { role: "teacher", home: "/teacher", setup: "password" },
    { role: "district_admin", home: "/admin" },
    { role: "platform_admin", home: "/platform-handoff" },
  ])("links the standalone page back to the $role home", async ({ role, setup, home }) => {
    session.role = role;
    render(await AccountSecurityPage({ searchParams: Promise.resolve({ setup }) }));
    const back = screen.getByRole("link", { name: "common.actions.backToDashboard" });
    expect(back.getAttribute("href")).toBe(home);
  });
});
