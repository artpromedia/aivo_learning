/**
 * D18 T13 (SD-9): requireConsole must render an in-place HTTP 403 denied state
 * via Next.js `forbidden()` instead of silently redirecting to `/platform`.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PlatformRole } from "@/lib/rbac/roles";

const navMocks = vi.hoisted(() => ({
  redirect: vi.fn((url: string) => {
    throw new Error(`NEXT_REDIRECT:${url}`);
  }),
  forbidden: vi.fn(() => {
    throw new Error("NEXT_HTTP_ERROR_FALLBACK;403");
  }),
}));

const sessionMocks = vi.hoisted(() => ({
  requirePlatform: vi.fn(),
  readOptionalPlatform: vi.fn(),
}));

vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({
  redirect: navMocks.redirect,
  forbidden: navMocks.forbidden,
}));
vi.mock("@/lib/auth/session", () => ({
  requirePlatform: sessionMocks.requirePlatform,
  readOptionalPlatform: sessionMocks.readOptionalPlatform,
}));

import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { requireConsole } from "@/lib/auth/console";
import { navKeyForPlatformPath } from "@/lib/auth/route-nav-key";

const DENIED_CASE_BY_ROLE: Array<{
  role: PlatformRole;
  wireRole: string;
  forbiddenNavKey: string;
  permissions?: string[];
}> = [
  { role: "devops", wireRole: "DEVOPS", forbiddenNavKey: "coupons" },
  { role: "finance", wireRole: "FINANCE", forbiddenNavKey: "leads" },
  { role: "sales", wireRole: "SALES", forbiddenNavKey: "security" },
  { role: "marketing", wireRole: "MARKETING", forbiddenNavKey: "emails" },
  { role: "security", wireRole: "SECURITY", forbiddenNavKey: "coupons" },
  { role: "support", wireRole: "SUPPORT", forbiddenNavKey: "coupons" },
  { role: "engineering", wireRole: "ENGINEERING", forbiddenNavKey: "support" },
  { role: "care", wireRole: "CUSTOMER_CARE", forbiddenNavKey: "impersonation" },
  // Super with an explicitly narrowed session permission bag must also get 403 in place.
  { role: "super", wireRole: "PLATFORM_ADMIN", forbiddenNavKey: "security", permissions: [] },
];

beforeEach(() => {
  navMocks.redirect.mockClear();
  navMocks.forbidden.mockClear();
  sessionMocks.requirePlatform.mockReset();
  sessionMocks.readOptionalPlatform.mockReset();
});

describe("D18 T13 (SD-9) — requireConsole renders 403 in place for every role", () => {
  it.each(DENIED_CASE_BY_ROLE)(
    "calls forbidden() with no redirect when $role opens forbidden console '$forbiddenNavKey'",
    async ({ wireRole, forbiddenNavKey, permissions }) => {
      sessionMocks.requirePlatform.mockResolvedValue({
        user: {
          id: `op-${wireRole.toLowerCase()}`,
          role: wireRole,
          email: `${wireRole.toLowerCase()}@aivo.internal`,
          name: `${wireRole} Operator`,
          tenantId: null,
          mfa: true,
          assuranceLevel: "aal2",
        },
        actor: {
          userId: `op-${wireRole.toLowerCase()}`,
          role: wireRole,
          permissions: permissions ?? null,
        },
        session: {
          userId: `op-${wireRole.toLowerCase()}`,
          role: wireRole,
          mfa: true,
          stepUpUntil: 0,
        },
      });

      await expect(requireConsole(forbiddenNavKey)).rejects.toThrow("NEXT_HTTP_ERROR_FALLBACK;403");
      expect(navMocks.forbidden).toHaveBeenCalledTimes(1);
      expect(navMocks.redirect).not.toHaveBeenCalled();
    },
  );
});

describe("D18 T13 — navKeyForPlatformPath agrees with every /platform page", () => {
  function collectPages(dir: string): string[] {
    const out: string[] = [];
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const full = join(dir, entry.name);
      if (entry.isDirectory()) out.push(...collectPages(full));
      else if (entry.isFile() && entry.name === "page.tsx") out.push(full);
    }
    return out;
  }

  it("maps longest prefixes accurately and leaves /platform/denied unmapped", () => {
    expect(navKeyForPlatformPath("/platform")).toBe("overview");
    expect(navKeyForPlatformPath("/platform/coupons")).toBe("coupons");
    expect(navKeyForPlatformPath("/platform/coupons/campaigns")).toBe("campaigns");
    expect(navKeyForPlatformPath("/platform/content/sufficiency/scope_1")).toBe("content-sufficiency");
    expect(navKeyForPlatformPath("/platform/intel/sources")).toBe("intel-sources");
    expect(navKeyForPlatformPath("/platform/settings")).toBe("settings");
    expect(navKeyForPlatformPath("/platform/denied")).toBeNull();
    expect(navKeyForPlatformPath("/platform/not-a-real-console")).toBeNull();
  });

  it("matches the navKey passed to requireConsole() on every /platform/**/page.tsx", () => {
    const platformDir = resolve(__dirname, "../../../app/platform");
    const pages = collectPages(platformDir);
    const mismatches: string[] = [];
    let checked = 0;
    for (const file of pages) {
      const src = readFileSync(file, "utf8");
      const match = src.match(/requireConsole\(\s*["']([^"']+)["']\s*\)/);
      if (!match) continue;
      checked++;
      const expectedKey = match[1];
      const rel = relative(platformDir, file).replace(/\\/g, "/");
      const routePath =
        rel === "page.tsx"
          ? "/platform"
          : `/platform/${rel
              .replace(/\/page\.tsx$/, "")
              .replace(/\[[^\]]+\]/g, "sample-id")}`;
      const actualKey = navKeyForPlatformPath(routePath);
      if (actualKey !== expectedKey) {
        mismatches.push(`${routePath}: expected ${expectedKey}, got ${String(actualKey)}`);
      }
    }
    expect(checked).toBeGreaterThan(40);
    expect(mismatches).toEqual([]);
  });
});
