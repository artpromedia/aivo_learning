/**
 * D15 Phase 0 · S1 (ED-1, ED-2):
 * Every role identity-svc can provision (read directly from identity-svc's own
 * DISTRICT_PROVISIONABLE_ROLES list, never a copy) must sign in and land on
 * either:
 *   - a home layout that admits that role, OR
 *   - the translated workspace-not-set-up page (RoleDenied), which names the
 *     area, explains in catalogue words that the workspace is not set up for
 *     their role, offers sign out and a help contact, and NEVER links back
 *     into the area that refused them.
 * None may hit a loop or a thrown English error.
 */
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import enMessages from "../../../../messages/en.json";
import {
  DISTRICT_PROVISIONABLE_ROLES,
  PAUSED_PROVISIONABLE_ROLES,
} from "../../../../../../services/identity-svc/src/lib/provisionable-roles";
import type { Role, User } from "@/lib/contracts/types";

const redirectMock = vi.fn((url: string) => {
  const err = new Error(`NEXT_REDIRECT:${url}`) as Error & { url?: string };
  err.url = url;
  throw err;
});

vi.mock("next/navigation", () => ({
  redirect: (url: string) => redirectMock(url),
}));

const cookieStore = new Map<string, string>();
/** Set by a test that needs the cookie write to fail; reset after each test. */
let cookieWriteFails = false;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (cookieStore.has(name) ? { name, value: cookieStore.get(name)! } : undefined),
    set: (name: string, value: string) => {
      if (cookieWriteFails) throw new Error("cookie store unavailable");
      cookieStore.set(name, value);
    },
    delete: (name: string) => {
      cookieStore.delete(name);
    },
  }),
  headers: async () => new Headers(),
}));

function lookupMessage(key: string, params?: Record<string, string | number>): string {
  const parts = key.split(".");
  let cur: unknown = enMessages;
  for (const p of parts) {
    if (cur && typeof cur === "object" && p in (cur as Record<string, unknown>)) {
      cur = (cur as Record<string, unknown>)[p];
    } else {
      throw new Error(`Missing catalogue key: ${key}`);
    }
  }
  if (typeof cur !== "string") {
    throw new Error(`Catalogue key is not a string: ${key}`);
  }
  if (!params) return cur;
  return cur.replace(/\{(\w+)\}/g, (_m, name) => String(params[name] ?? `{${name}}`));
}

vi.mock("next-intl/server", () => ({
  getTranslations: async (namespace?: string) => (key: string, params?: Record<string, string | number>) =>
    lookupMessage(namespace ? `${namespace}.${key}` : key, params),
}));

vi.mock("@/components/auth/SignOutForm", () => ({
  SignOutForm: ({ children, className }: { children: React.ReactNode; className?: string }) =>
    React.createElement("form", { action: "/api/auth/signout", className }, children),
}));

const writeSessionMock = vi.fn<(...args: unknown[]) => Promise<void>>(async () => {});
vi.mock("@/lib/auth/session", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth/session")>();
  return {
    ...actual,
    writeSession: (...args: Parameters<typeof actual.writeSession>) => writeSessionMock(...args),
  };
});

import { loginWithIdentity, mapIdentityRoleStrict } from "@/lib/auth/identity";
import { roleHome } from "@/lib/auth/roles";
import { signInWithRole } from "@/lib/auth/actions";
import { RoleDenied } from "@/components/shell/RoleDenied";

/**
 * Current layout admission rules (updated under D15 Choice 7 / 7.1:
 * case_manager + counselor land on /staff/me/caseload; /therapist stays
 * therapist-only; paraprofessional stays read-only on /teacher/students).
 */
const LAYOUT_ADMITS: Record<string, readonly Role[]> = {
  "/teacher": ["teacher"],
  "/teacher/students": ["teacher", "paraprofessional"],
  "/therapist": ["therapist"],
  "/staff/me/caseload": ["teacher", "therapist", "case_manager", "counselor"],
  "/caregiver": ["caregiver"],
  "/parent/home": ["parent"],
  "/admin": ["district_admin", "school_admin", "sped_lead"],
  "/admin/sponsor": ["sponsor_admin", "district_admin"],
  "/facilitator": ["community_facilitator"],
  "/learner": ["learner"],
};

function makeUser(role: Role): User {
  return {
    id: `u-${role}`,
    name: `Test ${role}`,
    email: `${role}@school.example`,
    role,
    initials: "TS",
    tenantId: "tenant-1",
    locale: "en",
  };
}

describe("S1 (ED-1, ED-2): every identity-svc provisionable role lands safely without loops or thrown English errors", () => {
  const originalIdentityUrl = process.env.IDENTITY_SVC_URL;
  const originalSessionSecret = process.env.SESSION_SECRET;
  const originalFetch = globalThis.fetch;

  beforeEach(() => {
    cookieStore.clear();
    redirectMock.mockClear();
    writeSessionMock.mockClear();
    process.env.IDENTITY_SVC_URL = "http://identity-svc.test";
    process.env.SESSION_SECRET = "test-session-secret-32-bytes-minimum!!";
  });

  afterEach(() => {
    process.env.IDENTITY_SVC_URL = originalIdentityUrl;
    process.env.SESSION_SECRET = originalSessionSecret;
    globalThis.fetch = originalFetch;
  });

  it("uses identity-svc's own DISTRICT_PROVISIONABLE_ROLES list (Choice 7b: INTERVENER and SCHOOL_NURSE paused)", () => {
    expect(DISTRICT_PROVISIONABLE_ROLES).toContain("COUNSELOR");
    expect(DISTRICT_PROVISIONABLE_ROLES).toContain("PARAPROFESSIONAL");
    expect(DISTRICT_PROVISIONABLE_ROLES).toContain("CASE_MANAGER");
    expect(DISTRICT_PROVISIONABLE_ROLES).not.toContain("INTERVENER");
    expect(DISTRICT_PROVISIONABLE_ROLES).not.toContain("SCHOOL_NURSE");
    expect(PAUSED_PROVISIONABLE_ROLES).toContain("INTERVENER");
    expect(PAUSED_PROVISIONABLE_ROLES).toContain("SCHOOL_NURSE");
  });

  it.each(DISTRICT_PROVISIONABLE_ROLES)(
    "role %s signs in to a permitted home or the translated not-set-up page, never a loop or thrown error",
    async (rawRole) => {
      globalThis.fetch = vi.fn().mockImplementation(async () =>
        new Response(
          JSON.stringify({
            user: { id: `u-${rawRole}`, name: "Staff Member", role: rawRole, tenantId: "tenant-1" },
            accessToken: "header.e30.sig",
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        ),
      );

      // Step 1: loginWithIdentity must never throw for any provisionable role.
      const loginResult = await loginWithIdentity(
        "http://identity-svc.test",
        `${rawRole.toLowerCase()}@school.example`,
        "Password123!",
        globalThis.fetch,
      );

      const mapped = mapIdentityRoleStrict(rawRole);

      // Step 2: run signInWithRole server action.
      const formData = new FormData();
      formData.set("email", `${rawRole.toLowerCase()}@school.example`);
      formData.set("password", "Password123!");
      formData.set("role", mapped ?? "teacher");

      let redirectUrl = "";
      try {
        await signInWithRole(undefined, formData);
      } catch (e) {
        redirectUrl = (e as { url?: string }).url ?? "";
      }

      if (mapped) {
        expect(loginResult.ok).toBe(true);
        const home = roleHome(mapped);
        expect(redirectUrl).toBe(home);
        const admitted = LAYOUT_ADMITS[home] ?? [];
        if (admitted.includes(mapped)) {
          // Admitted to its home layout.
          expect(admitted).toContain(mapped);
        } else {
          // Refused by its home layout (ED-1: counselor, paraprofessional, case_manager):
          // RoleDenied MUST NOT link back to `home`, MUST name the area, say in catalogue
          // words that the workspace is not set up for their role, and offer sign out + help contact.
          const html = renderToStaticMarkup(await RoleDenied({ user: makeUser(mapped) }));
          expect(html).not.toContain(`href="${home}"`);
          expect(html).toContain(lookupMessage("auth.denied.notSetUpTitle"));
          expect(html).toContain("mailto:support@aivolearning.com");
          expect(html).toContain("/api/auth/signout");
          // Names the area (Teacher or Therapist).
          const expectedArea = home === "/teacher" ? lookupMessage("auth.roles.teacher") : lookupMessage("auth.roles.therapist");
          expect(html).toContain(expectedArea);
        }
      } else {
        // Unmapped provisionable role (ED-2: INTERVENER, SCHOOL_NURSE):
        // Must not throw, must return structured role_not_enabled (not an English prose error),
        // must write NO customer session, and must redirect to /workspace-not-set-up.
        expect(loginResult.ok).toBe(false);
        if (!loginResult.ok && !loginResult.mfaPending) {
          expect(loginResult.status).toBe(403);
          expect(loginResult.error).toBe("role_not_enabled");
        }
        expect(writeSessionMock).not.toHaveBeenCalled();
        expect(redirectUrl).toBe("/signin/workspace-not-set-up");

        // Rendering RoleDenied without a mapped role session produces the same translated not-set-up page.
        const html = renderToStaticMarkup(await RoleDenied({ rawRole }));
        expect(html).not.toContain('href="/teacher"');
        expect(html).not.toContain('href="/therapist"');
        expect(html).toContain(lookupMessage("auth.denied.notSetUpTitle"));
        expect(html).toContain("mailto:support@aivolearning.com");
      }
    },
  );

  // The two JSON sign-in routes answer the same refusal for paused unmapped roles.
  // The web one names the not-set-up page, so it must also leave the notice that
  // page reads; the cookieless one must not name a page its caller cannot open.
  const UNMAPPED = [...DISTRICT_PROVISIONABLE_ROLES, ...PAUSED_PROVISIONABLE_ROLES].filter(
    (r) => mapIdentityRoleStrict(r) === null,
  );

  function identityAnswers(rawRole: string) {
    globalThis.fetch = vi.fn().mockImplementation(async () =>
      new Response(
        JSON.stringify({
          user: { id: `u-${rawRole}`, name: "Staff Member", role: rawRole, tenantId: "tenant-1" },
          accessToken: "header.e30.sig",
        }),
        { status: 200, headers: { "content-type": "application/json" } },
      ),
    );
  }

  function signInRequest(path: string, rawRole: string): Request {
    return new Request(`http://localhost${path}`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "203.0.113.90" },
      body: JSON.stringify({ email: `${rawRole.toLowerCase()}@school.example`, password: "Password123!" }),
    });
  }

  it("has unmapped provisionable roles to test with", () => {
    expect(UNMAPPED).toContain("INTERVENER");
    expect(UNMAPPED).toContain("SCHOOL_NURSE");
  });

  it.each(UNMAPPED)(
    "POST /api/auth/login for %s leaves the notice the not-set-up page needs, and no session",
    async (rawRole) => {
      identityAnswers(rawRole);
      const { POST } = await import("@/app/api/auth/login/route");
      const { ROLE_NOT_SETUP_NOTICE_COOKIE, readRoleNotSetUpNotice } = await import("../role-not-setup-notice");

      const res = await POST(signInRequest("/api/auth/login", rawRole));
      expect(res.status).toBe(403);
      const body = await res.json();
      expect(body.error.code).toBe("ROLE_NOT_ENABLED");
      expect(body.next).toBe("/signin/workspace-not-set-up");

      // What the page reads on the next request: a sealed, fresh notice that
      // names the role. Without it the page redirects to /signin.
      expect(cookieStore.has(ROLE_NOT_SETUP_NOTICE_COOKIE)).toBe(true);
      const notice = await readRoleNotSetUpNotice();
      expect(notice).not.toBeNull();
      expect(notice?.notice).toBe("role_not_enabled");
      expect(notice?.rawRole).toBe(rawRole);
      expect(writeSessionMock).not.toHaveBeenCalled();
    },
  );

  it.each(UNMAPPED)(
    "POST /api/auth/login for %s names no page when the notice could not be written, and keeps the code and message",
    async (rawRole) => {
      identityAnswers(rawRole);
      const { POST } = await import("@/app/api/auth/login/route");
      const { ROLE_NOT_SETUP_NOTICE_COOKIE } = await import("../role-not-setup-notice");

      cookieWriteFails = true;
      let res: Response;
      try {
        res = await POST(signInRequest("/api/auth/login", rawRole));
      } finally {
        cookieWriteFails = false;
      }
      // Without the notice the page behind `next` sends the person straight
      // back to sign-in, so the answer must not point there.
      expect(res.status).toBe(403);
      const body = await res.json();
      expect(body.error.code).toBe("ROLE_NOT_ENABLED");
      expect(typeof body.error.message).toBe("string");
      expect(body.error.message.length).toBeGreaterThan(0);
      expect(body).not.toHaveProperty("next");
      expect(cookieStore.has(ROLE_NOT_SETUP_NOTICE_COOKIE)).toBe(false);
      expect(writeSessionMock).not.toHaveBeenCalled();
    },
  );

  it.each(UNMAPPED)(
    "POST /api/auth/token for %s names no page a cookieless client cannot open, and keeps the code and message",
    async (rawRole) => {
      identityAnswers(rawRole);
      const { POST } = await import("@/app/api/auth/token/route");
      const { ROLE_NOT_SETUP_NOTICE_COOKIE } = await import("../role-not-setup-notice");

      const res = await POST(signInRequest("/api/auth/token", rawRole));
      expect(res.status).toBe(403);
      const body = await res.json();
      expect(body.error.code).toBe("ROLE_NOT_ENABLED");
      expect(typeof body.error.message).toBe("string");
      expect(body.error.message.length).toBeGreaterThan(0);
      expect(body).not.toHaveProperty("next");
      expect(body).not.toHaveProperty("accessToken");
      expect(cookieStore.has(ROLE_NOT_SETUP_NOTICE_COOKIE)).toBe(false);
      expect(writeSessionMock).not.toHaveBeenCalled();
    },
  );

  it("still offers Go to my dashboard when a role whose home admits it visits a different area", async () => {
    const html = renderToStaticMarkup(await RoleDenied({ user: makeUser("teacher") }));
    expect(html).toContain('href="/teacher"');
    expect(html).toContain(lookupMessage("auth.denied.goToDashboard"));
  });

  it("Finding 17: RoleDenied uses no brand-colour focus-visible:ring-primary utilities", async () => {
    const html = renderToStaticMarkup(await RoleDenied({ rawRole: "INTERVENER" }));
    expect(html).not.toContain("ring-primary");
  });

  it("Finding 18: UNMAPPED_PROVISIONABLE_ROLES matches active+paused provisionable roles minus mapIdentityRoleStrict", async () => {
    const { UNMAPPED_PROVISIONABLE_ROLES, isUnmappedProvisionableRole } = await import("../roles");
    const derived = [...DISTRICT_PROVISIONABLE_ROLES, ...PAUSED_PROVISIONABLE_ROLES].filter(
      (r) => mapIdentityRoleStrict(r) === null,
    );
    expect([...UNMAPPED_PROVISIONABLE_ROLES]).toEqual(derived);
    expect(isUnmappedProvisionableRole("INTERVENER")).toBe(true);
    expect(isUnmappedProvisionableRole("SCHOOL_NURSE")).toBe(true);
    expect(isUnmappedProvisionableRole("UNKNOWN_STRANGER")).toBe(false);
  });

  it("Finding 18: clerk-exchange-client maps 403 role_not_enabled to kind role_not_enabled (not account_unavailable or identity_review)", async () => {
    const { runContextExchange } = await import("../clerk-exchange-client");
    const fetchImpl: typeof fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ error: "role_not_enabled", next: "/signin/workspace-not-set-up" }), {
        status: 403,
        headers: { "content-type": "application/json" },
      }),
    );
    const outcome = await runContextExchange({}, { fetchImpl, sleep: async () => {} });
    expect(outcome.ok).toBe(false);
    if (!outcome.ok) {
      expect(outcome.kind).toBe("role_not_enabled");
      expect(outcome.reason).toBe("role_not_enabled");
      expect(outcome.retryable).toBe(false);
    }
  });
});
