import { describe, it, expect, vi, beforeEach } from "vitest";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

const mockRedirect = vi.fn((url: string) => {
  throw Object.assign(new Error(`NEXT_REDIRECT:${url}`), { digest: `NEXT_REDIRECT;${url}` });
});
let mockPathname: string | null = null;
let mockSearch: string | null = null;
let mockCookieVal: string | undefined;

vi.mock("next/navigation", () => ({
  redirect: (url: string) => mockRedirect(url),
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

vi.mock("next/headers", () => ({
  headers: async () =>
    new Headers({
      ...(mockPathname ? { "x-aivo-pathname": mockPathname } : {}),
      ...(mockSearch !== null ? { "x-aivo-search": mockSearch } : {}),
    }),
  cookies: async () => ({
    get: () => (mockCookieVal ? { value: mockCookieVal } : undefined),
    set: vi.fn(),
    delete: vi.fn(),
  }),
}));

vi.mock("next-intl/server", () => ({
  getTranslations: async () => (key: string) => key,
}));

vi.mock("next-intl", () => ({
  useTranslations: () => (key: string) => key,
}));

vi.mock("@/lib/auth/access-entry", () => ({
  accessEntryEnabled: () => true,
}));

vi.mock("@/lib/auth/provider-mode", () => ({
  authProviderMode: () => "dual",
  clerkWebEnabled: () => true,
  serverAuthCapabilities: () => ({}),
}));

vi.mock("@/components/auth/AuthShell", () => ({
  AuthShell: ({ children }: { children: React.ReactNode }) => React.createElement("div", null, children),
  AuthAside: () => null,
}));

vi.mock("@/components/auth/InnerAuthShell", () => ({
  InnerAuthShell: ({ children }: { children: React.ReactNode }) =>
    React.createElement("div", { "data-shell": "inner-auth" }, children),
}));

vi.mock("@/components/auth/ForgotForm", () => ({
  ForgotForm: () => React.createElement("div", { "data-testid": "identity-forgot-form" }, "forgot-form"),
}));

vi.mock("@/components/auth/ResetPasswordView", () => ({
  ResetPasswordView: ({ token }: { token: string | null }) =>
    React.createElement("div", { "data-testid": "identity-reset-view", "data-token": token ?? "" }),
}));

vi.mock("@/components/auth/clerk/AuthScreenShell", () => ({
  AuthScreenShell: ({ children }: { children: React.ReactNode }) => React.createElement("div", null, children),
}));

vi.mock("@/components/auth/clerk/AccessEntry", () => ({
  AccessEntry: ({ sessionExpired }: { sessionExpired?: boolean }) =>
    React.createElement("div", {
      "data-testid": "access-entry",
      "data-session-expired": String(Boolean(sessionExpired)),
    }),
}));

vi.mock("@/server/auth/device-learner-profiles", () => ({
  readCookieIds: async () => ["learner-1"],
  resolveDeviceProfiles: async () => ({ profiles: [{ id: "learner-1", name: "Leo" }] }),
}));

vi.mock("@/server/db/client", () => ({
  getDb: async () => ({}),
}));

import {
  sanitizeReturnTo,
  buildExpiredSigninUrl,
  requireRole,
} from "@/lib/auth/session";
import ForgotPasswordPage from "@/app/(auth)/forgot-password/page";
import ResetPasswordPage from "@/app/(auth)/reset-password/page";
import SigninPage from "@/app/(auth)/signin/page";
import { DistrictSigninForm } from "@/components/auth/DistrictSigninForm";

describe("D15 Area 2 (Access): AU-21 session-ended returnTo & AU-3 per-credential recovery", () => {
  beforeEach(() => {
    mockRedirect.mockClear();
    mockPathname = null;
    mockSearch = null;
    mockCookieVal = undefined;
  });

  it("AU-21 / 7.2: sanitizeReturnTo allows same-site paths with search/hash and rejects open redirects, backslashes, control/whitespace, and auth loops", () => {
    expect(sanitizeReturnTo("/teacher/students")).toBe("/teacher/students");
    expect(sanitizeReturnTo("/therapist/clients/l-1/iep")).toBe("/therapist/clients/l-1/iep");
    expect(sanitizeReturnTo("/parent/home?tab=1#x")).toBe("/parent/home?tab=1#x");
    // Open-redirect vectors (7.2)
    expect(sanitizeReturnTo("/\\evil.example")).toBeNull();
    expect(sanitizeReturnTo("/%5Cevil.example")).toBeNull();
    expect(sanitizeReturnTo("/%5cevil.example")).toBeNull();
    expect(sanitizeReturnTo("/\tevil.example")).toBeNull();
    expect(sanitizeReturnTo("/\nevil.example")).toBeNull();
    expect(sanitizeReturnTo("//evil.example")).toBeNull();
    expect(sanitizeReturnTo("//evil.example/phish")).toBeNull();
    expect(sanitizeReturnTo("https://evil.example")).toBeNull();
    expect(sanitizeReturnTo("https://evil.example/phish")).toBeNull();
    // Auth loops
    expect(sanitizeReturnTo("/signin")).toBeNull();
    expect(sanitizeReturnTo("/signin/district")).toBeNull();
    expect(sanitizeReturnTo("/signout")).toBeNull();
    expect(sanitizeReturnTo("/api/auth/session")).toBeNull();
  });

  it("AU-21: requireRole redirects expired/unauthenticated users with reason=expired and safe returnTo", async () => {
    mockPathname = "/teacher/students";
    await expect(requireRole(["teacher"])).rejects.toThrow("NEXT_REDIRECT:");
    expect(mockRedirect).toHaveBeenCalledWith(
      "/signin?reason=expired&returnTo=%2Fteacher%2Fstudents",
    );
  });

  it("AU-21: an expired session keeps the page's query string, so the contributors step keeps its learner", async () => {
    mockPathname = "/onboarding/contributors";
    mockSearch = "?learnerId=L-1&name=Maya";
    await expect(requireRole(["parent"])).rejects.toThrow("NEXT_REDIRECT:");
    expect(mockRedirect).toHaveBeenCalledWith(
      "/signin?reason=expired&returnTo=%2Fonboarding%2Fcontributors%3FlearnerId%3DL-1%26name%3DMaya",
    );
    // An empty or malformed search adds nothing, and the path stays as it was.
    for (const search of ["", "learnerId=L-1"]) {
      mockRedirect.mockClear();
      mockSearch = search;
      await expect(requireRole(["parent"])).rejects.toThrow("NEXT_REDIRECT:");
      expect(mockRedirect).toHaveBeenCalledWith("/signin?reason=expired&returnTo=%2Fonboarding%2Fcontributors");
    }
  });

  it("AU-21: buildExpiredSigninUrl omits unsafe returnTo while preserving reason=expired", () => {
    expect(buildExpiredSigninUrl("//evil.example")).toBe("/signin?reason=expired");
    expect(buildExpiredSigninUrl(null)).toBe("/signin?reason=expired");
  });

  it("AU-21: /signin?reason=expired stays on AccessEntry (never learner picker) with sessionExpired=true", async () => {
    const el = await SigninPage({
      searchParams: Promise.resolve({ reason: "expired", returnTo: "/teacher/students" }),
    });
    const html = renderToStaticMarkup(el as React.ReactElement);
    expect(mockRedirect).not.toHaveBeenCalled();
    expect(html).toContain('data-testid="access-entry"');
    expect(html).toContain('data-session-expired="true"');
  });

  it("AU-3: /forgot-password redirects bare Clerk requests to V2 recovery, but serves identity-svc ForgotForm for ?credential=identity", async () => {
    await expect(
      ForgotPasswordPage({ searchParams: Promise.resolve({}) }),
    ).rejects.toThrow("NEXT_REDIRECT:/signin?adult=1&recovery=1");

    mockRedirect.mockClear();
    const el = await ForgotPasswordPage({
      searchParams: Promise.resolve({ credential: "identity" }),
    });
    const html = renderToStaticMarkup(el as React.ReactElement);
    expect(mockRedirect).not.toHaveBeenCalled();
    expect(html).toContain('data-testid="identity-forgot-form"');
  });

  it("AU-3: /reset-password preserves identity-svc reset tokens in dual mode and redirects bare hits to V2 recovery", async () => {
    await expect(
      ResetPasswordPage({ searchParams: Promise.resolve({}) }),
    ).rejects.toThrow("NEXT_REDIRECT:/signin?adult=1&recovery=1");

    mockRedirect.mockClear();
    const el = await ResetPasswordPage({
      searchParams: Promise.resolve({ token: "id-reset-tok-123" }),
    });
    const html = renderToStaticMarkup(el as React.ReactElement);
    expect(mockRedirect).not.toHaveBeenCalled();
    expect(html).toContain('data-testid="identity-reset-view"');
    expect(html).toContain('data-token="id-reset-tok-123"');
  });

  it("AU-3: DistrictSigninForm points Forgot password to the identity-svc recovery path", () => {
    const html = renderToStaticMarkup(React.createElement(DistrictSigninForm));
    expect(html).toContain('href="/forgot-password?credential=identity"');
  });
});
