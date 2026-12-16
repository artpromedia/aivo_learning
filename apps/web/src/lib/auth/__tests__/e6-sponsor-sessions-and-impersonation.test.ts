/**
 * Close-out E6 (D14 B2.1):
 * Proves that a sponsor with an already-issued cookie (or an operator arriving
 * via audited impersonation / workspace switch) actually loads:
 *   - /admin/sponsor (SponsorConsolePage)
 *   - /admin/sponsor/facilitators (SponsorFacilitatorsPage)
 *   - Sponsor navigation (flat items, desktop groups, and phone tabs)
 *   - RBAC permissions (billing:manage, audit:read/write; never iep:write)
 * and that impersonating NONPROFIT_ADMIN / FOUNDATION_ADMIN writes
 * session.role === "sponsor_admin" (never falling back to "parent").
 */
import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type { SessionData } from "../session";

function makeJwt(payload: Record<string, unknown>): string {
  const header = Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString("base64url");
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${header}.${body}.sig`;
}

let activeSession: SessionData | null = null;
const writtenSessions: SessionData[] = [];

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: () => undefined,
    set: () => {},
    delete: () => {},
  }),
  headers: async () => new Headers(),
}));

vi.mock("@/lib/auth/session", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth/session")>();
  return {
    ...actual,
    getSession: async () => (activeSession ? actual.normalizeLegacySponsorSession(activeSession) : null),
    getCurrentUser: async () => {
      const s = activeSession ? actual.normalizeLegacySponsorSession(activeSession) : null;
      if (!s) return null;
      return {
        id: s.userId,
        name: s.name ?? "Sponsor Admin",
        email: "sponsor@foundation.example",
        role: s.role,
        initials: "SA",
        tenantId: s.tenantId ?? "tenant-sponsor-1",
        locale: "en",
      };
    },
    requireRole: async (allowed: readonly string[]) => {
      const s = activeSession ? actual.normalizeLegacySponsorSession(activeSession) : null;
      const user = s
        ? {
            id: s.userId,
            name: s.name ?? "Sponsor Admin",
            email: "sponsor@foundation.example",
            role: s.role,
            initials: "SA",
            tenantId: s.tenantId ?? "tenant-sponsor-1",
            locale: "en",
          }
        : null;
      return { user, allowed: !!user && allowed.includes(user.role) };
    },
    writeSession: async (s: SessionData) => {
      writtenSessions.push(s);
      activeSession = s;
    },
  };
});

vi.mock("@/components/admin/SponsorConsole", () => ({
  SponsorConsole: () => React.createElement("div", { "data-testid": "sponsor-console" }, "Sponsor Console"),
}));

vi.mock("@/components/admin/SponsorFacilitatorsConsole", () => ({
  SponsorFacilitatorsConsole: () =>
    React.createElement("div", { "data-testid": "sponsor-facilitators-console" }, "Sponsor Facilitators"),
}));

vi.mock("@/components/shell/RoleDenied", () => ({
  RoleDenied: () => React.createElement("div", { "data-testid": "role-denied" }, "Denied"),
}));

vi.mock("@/server/core/audit", () => ({
  appendAudit: vi.fn(async () => {}),
}));

vi.mock("@/server/db/client", () => ({
  getDb: vi.fn(async () => ({})),
}));

import SponsorConsolePage from "@/app/admin/sponsor/page";
import SponsorFacilitatorsPage from "@/app/admin/sponsor/facilitators/page";
import { navItemsForRole, adminNavGroups, adminPhoneLayout } from "@/components/shell/nav-config";
import { can, isAdmin } from "@/server/core/rbac";

describe("E6: sponsor sessions, navigation, RBAC, and operator impersonation", () => {
  const origIdentityUrl = process.env.IDENTITY_SVC_URL;
  const origFetch = globalThis.fetch;

  beforeEach(() => {
    activeSession = null;
    writtenSessions.length = 0;
    process.env.IDENTITY_SVC_URL = "http://identity-svc.test";
  });

  afterEach(() => {
    process.env.IDENTITY_SVC_URL = origIdentityUrl;
    globalThis.fetch = origFetch;
  });

  it("loads /admin/sponsor and /admin/sponsor/facilitators for an already-issued legacy sponsor cookie", async () => {
    activeSession = {
      userId: "u-nonprofit-1",
      role: "district_admin",
      tenantId: "tenant-sponsor-1",
      accessToken: makeJwt({ sub: "u-nonprofit-1", role: "NONPROFIT_ADMIN", tenantId: "tenant-sponsor-1" }),
    };

    const consoleHtml = renderToStaticMarkup(await SponsorConsolePage());
    expect(consoleHtml).toContain("Loading sponsor dashboard");
    expect(consoleHtml).not.toContain('data-testid="role-denied"');

    const facHtml = renderToStaticMarkup(await SponsorFacilitatorsPage());
    expect(facHtml).toContain('data-testid="sponsor-facilitators-console"');
    expect(facHtml).not.toContain('data-testid="role-denied"');
  });

  it("keeps sponsor console, facilitators, and settings in sponsor_admin flat nav, desktop groups, and phone tabs", () => {
    const flat = navItemsForRole("admin", "sponsor_admin").map((i) => i.href);
    expect(flat).toContain("/admin/sponsor");
    expect(flat).toContain("/admin/sponsor/facilitators");
    expect(flat).toContain("/admin/settings");
    expect(flat).not.toContain("/admin/district/schools");

    const groupHrefs = adminNavGroups("sponsor_admin").flatMap((g) => g.items.map((i) => i.href));
    expect(groupHrefs).toEqual(expect.arrayContaining(["/admin/sponsor", "/admin/sponsor/facilitators", "/admin/settings"]));

    const phone = adminPhoneLayout("sponsor_admin");
    expect(phone.tabs.map((t) => t.href)).toEqual(["/admin/sponsor", "/admin/sponsor/facilitators", "/admin/settings"]);
  });

  it("grants sponsor_admin billing & audit permissions in ROLE_PERMS without IEP/district write permissions", () => {
    const actor = { id: "u-sponsor-1", role: "sponsor_admin" as const, tenantId: "tenant-sponsor-1" };
    expect(isAdmin("sponsor_admin")).toBe(true);
    expect(can(actor, "billing:manage")).toBe(true);
    expect(can(actor, "audit:read")).toBe(true);
    expect(can(actor, "iep:write")).toBe(false);
  });

  it("impersonating a NONPROFIT_ADMIN writes session.role='sponsor_admin' and admits the operator to both sponsor pages", async () => {
    activeSession = {
      userId: "u-op-1",
      role: "platform_admin",
      tenantId: "tenant-platform",
      accessToken: makeJwt({ sub: "u-op-1", role: "PLATFORM_ADMIN", tenantId: "tenant-platform" }),
    };

    const impToken = makeJwt({
      sub: "u-nonprofit-1",
      role: "NONPROFIT_ADMIN",
      tenantId: "tenant-sponsor-1",
    });

    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ token: impToken, session: { id: "imp-1" } }), {
        status: 201,
        headers: { "content-type": "application/json" },
      }),
    );

    const { POST } = await import("@/app/api/auth/impersonate/route");
    const res = await POST(
      new Request("http://localhost/api/auth/impersonate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          stepUpToken: "step-up-ok",
          subjectUserId: "u-nonprofit-1",
          reason: "SUP-000123",
        }),
      }),
    );
    expect(res.status).toBe(200);
    expect(writtenSessions).toHaveLength(1);
    expect(writtenSessions[0]!.role).toBe("sponsor_admin");
    expect(writtenSessions[0]!.impersonator?.role).toBe("platform_admin");

    // Impersonated operator can now load both sponsor pages.
    const consoleHtml = renderToStaticMarkup(await SponsorConsolePage());
    expect(consoleHtml).toContain("Loading sponsor dashboard");
    expect(consoleHtml).not.toContain('data-testid="role-denied"');
    const facHtml = renderToStaticMarkup(await SponsorFacilitatorsPage());
    expect(facHtml).toContain('data-testid="sponsor-facilitators-console"');
    expect(facHtml).not.toContain('data-testid="role-denied"');
  });

  it("switch-workspace to a FOUNDATION_ADMIN membership writes session.role='sponsor_admin'", async () => {
    activeSession = {
      userId: "u-multi-1",
      role: "district_admin",
      tenantId: "tenant-dist-1",
      accessToken: makeJwt({ sub: "u-multi-1", role: "DISTRICT_ADMIN", tenantId: "tenant-dist-1" }),
    };

    const switchedToken = makeJwt({
      sub: "u-multi-1",
      role: "FOUNDATION_ADMIN",
      tenantId: "tenant-found-1",
    });

    globalThis.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ token: switchedToken, tenantId: "tenant-found-1", role: "FOUNDATION_ADMIN" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );

    const { POST } = await import("@/app/api/auth/switch-workspace/route");
    const res = await POST(
      new Request("http://localhost/api/auth/switch-workspace", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ tenantId: "tenant-found-1" }),
      }),
    );
    expect(res.status).toBe(200);
    expect(writtenSessions).toHaveLength(1);
    expect(writtenSessions[0]!.role).toBe("sponsor_admin");
  });
});
