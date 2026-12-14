import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import enMessages from "../../../../messages/en.json";

function lookupMessage(key: string, values?: Record<string, unknown>): string {
  const parts = key.split(".");
  let cur: unknown = enMessages;
  for (const p of parts) {
    if (cur && typeof cur === "object" && p in (cur as Record<string, unknown>)) {
      cur = (cur as Record<string, unknown>)[p];
    } else {
      return key;
    }
  }
  let out = typeof cur === "string" ? cur : key;
  if (values) {
    for (const [k, v] of Object.entries(values)) {
      out = out.replaceAll(`{${k}}`, String(v));
    }
  }
  return out;
}

class RedirectSignal extends Error {
  constructor(public readonly url: string) {
    super(`NEXT_REDIRECT:${url}`);
  }
}

vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new RedirectSignal(url);
  },
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/signin/district",
  useSearchParams: () => new URLSearchParams(),
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: () => undefined,
    set: vi.fn(),
    delete: vi.fn(),
  }),
  headers: async () => new Headers(),
}));

vi.mock("next-intl", () => ({
  useTranslations: (ns?: string) => (key: string, values?: Record<string, unknown>) =>
    lookupMessage(ns ? `${ns}.${key}` : key, values),
  useLocale: () => "en",
}));

vi.mock("next-intl/server", () => ({
  getTranslations: async (ns?: string) => (key: string, values?: Record<string, unknown>) =>
    lookupMessage(ns ? `${ns}.${key}` : key, values),
}));

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) =>
    React.createElement("a", { href, ...rest }, children),
}));

vi.mock("@/lib/auth/access-entry", () => ({
  accessEntryEnabled: () => true,
}));

vi.mock("@/lib/auth/provider-mode", () => ({
  clerkWebEnabled: () => true,
  serverAuthCapabilities: () => ({}),
}));

vi.mock("@/server/auth/device-learner-profiles", () => ({
  readCookieIds: async () => ["learner-1"],
  resolveDeviceProfiles: async () => ({ profiles: [{ id: "learner-1", name: "Ada" }] }),
}));

vi.mock("@/server/db/client", () => ({
  getDb: async () => ({}),
}));

vi.mock("@/lib/auth/session", () => ({
  getCurrentUser: async () => null,
  getSession: async () => null,
  writeSession: vi.fn(async () => {}),
}));

vi.mock("@/components/auth/clerk/AccessEntry", () => ({
  AccessEntry: () => React.createElement("div", { "data-testid": "access-entry" }, "AccessEntry"),
}));

vi.mock("@/components/auth/clerk/AuthScreenShell", () => ({
  AuthScreenShell: ({ children }: { children: React.ReactNode }) =>
    React.createElement("div", { "data-testid": "auth-screen-shell" }, children),
}));

vi.mock("@/components/auth/clerk/SecurityCenter", () => ({
  SecurityCenter: ({ guardian }: { guardian?: boolean }) =>
    React.createElement(
      "div",
      { "data-testid": "clerk-security-center", "data-guardian": String(Boolean(guardian)) },
      "ClerkSecurityCenter",
    ),
}));

vi.mock("@/components/parent/ParentLearnerContext", () => ({
  useParentLearners: () => ({
    learners: [],
    activeLearner: null,
    activeLearnerId: null,
    setActiveLearnerId: vi.fn(),
    reload: vi.fn(),
    status: "success",
  }),
}));

vi.mock("@/components/primitives/Toast", () => ({
  useToast: () => ({ toast: vi.fn() }),
}));

vi.mock("@/components/account/ConnectedAccountsPanel", () => ({
  ConnectedAccountsPanel: () => React.createElement("div", null, "ConnectedAccountsPanel"),
}));

import { signInWithRole } from "@/lib/auth/actions";
import { DistrictSigninForm } from "@/components/auth/DistrictSigninForm";
import SigninPage from "@/app/(auth)/signin/page";
import { SettingsView } from "@/components/parent/views/SettingsView";

describe("D15 Phase 0 S7 — district sign-in error preservation (AU-2)", () => {
  const prevIdentityUrl = process.env.IDENTITY_SVC_URL;

  beforeEach(() => {
    process.env.IDENTITY_SVC_URL = "http://identity.test";
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => new Response(JSON.stringify({ error: "Invalid credentials" }), { status: 401 })),
    );
  });

  afterEach(() => {
    process.env.IDENTITY_SVC_URL = prevIdentityUrl;
    vi.unstubAllGlobals();
  });

  it("redirects a failed district sign-in back to /signin/district with error preserved", async () => {
    const fd = new FormData();
    fd.set("role", "district_admin");
    fd.set("door", "district");
    fd.set("email", "admin@district.edu");
    fd.set("password", "wrong-password");

    let redirectUrl = "";
    try {
      await signInWithRole(undefined, fd);
    } catch (e) {
      if (e instanceof RedirectSignal) redirectUrl = e.url;
      else throw e;
    }

    expect(redirectUrl).toMatch(/^\/signin\/district\?/);
    expect(redirectUrl).toContain("error=login_failed");
    expect(redirectUrl).toContain("role=district_admin");
  });

  it("DistrictSigninForm includes hidden door='district' and renders the translated error alert", () => {
    const html = renderToStaticMarkup(
      React.createElement(DistrictSigninForm, { errorCode: "login_failed" } as Record<string, unknown>),
    );
    expect(html).toContain('name="door"');
    expect(html).toContain('value="district"');
    expect(html).toContain('role="alert"');
    expect(html.replaceAll("&#x27;", "'")).toContain(lookupMessage("auth.signin.errors.login_failed"));
  });

  it("/signin with error or role never redirects to /signin/learner even when learner cookies exist", async () => {
    const resWithError = await SigninPage({
      searchParams: Promise.resolve({ error: "login_failed", role: "district_admin" }),
    });
    const html = renderToStaticMarkup(resWithError);
    expect(html).toContain("AccessEntry");
  });
});

describe("D15 Phase 0 S7 — parent Security tab uses Clerk security panel for Clerk accounts (AU-9)", () => {
  const parentUser = {
    id: "u-parent-1",
    role: "parent" as const,
    name: "Pat Guardian",
    email: "pat@example.com",
    tenantId: "family",
  };

  it("renders Clerk SecurityCenter on the Security tab for Clerk accounts instead of legacy password controls", () => {
    const html = renderToStaticMarkup(
      React.createElement(SettingsView, {
        user: parentUser,
        tenantId: "family",
        initialTab: "security",
        clerkAccount: true,
        accessV2: true,
      } as React.ComponentProps<typeof SettingsView>),
    );
    expect(html).toContain('data-testid="clerk-security-center"');
    expect(html).not.toContain(lookupMessage("parent.settings.security.passwordTitle"));
  });

  it("keeps the legacy SecurityTab for non-Clerk accounts", () => {
    const html = renderToStaticMarkup(
      React.createElement(SettingsView, {
        user: parentUser,
        tenantId: "family",
        initialTab: "security",
        clerkAccount: false,
      } as React.ComponentProps<typeof SettingsView>),
    );
    expect(html).not.toContain('data-testid="clerk-security-center"');
    expect(html).toContain(lookupMessage("parent.settings.security.passwordTitle"));
  });
});
