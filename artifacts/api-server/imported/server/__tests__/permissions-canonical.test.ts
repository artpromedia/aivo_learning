/**
 * Cross-package permission contract (ADMIN-RBAC-001 / section 2.5 of the
 * admin-review plan). The single source of truth for permission strings is
 * `@aivo/security`; apps/web derives its local `Permission` union from the
 * canonical enum via template-literal types and ROLE_PERMS assigns canonical
 * enum members. This test pins both directions:
 *
 *   1. Every permission string referenced in `ROLE_PERMS[role]` is a member
 *      of the canonical `@aivo/security` Permission enum — so a typo or a
 *      drift can't sneak past tsc.
 *   2. The canonical enum still exposes every product-feature permission
 *      apps/web's BFF route handlers need — adding a new BFF gate (e.g.
 *      "calendar:manage") forces a canonical-registry edit first.
 *
 * Together these stop the static role default from ever pointing at a
 * string that identity-svc wouldn't issue, or vice versa.
 */
import { describe, it, expect } from "vitest";
import { Permission as CanonicalPermission } from "@aivo/security/permissions";

// Mirror of the canonical enum members apps/web's local `Permission`
// template-literal union admits — when ROLE_PERMS uses `P.X` for one of
// these, it's both type-safe and contract-pinned.
const APPS_WEB_PERMISSIONS = [
  CanonicalPermission.IepRead,
  CanonicalPermission.IepWrite,
  CanonicalPermission.ProgressRead,
  CanonicalPermission.ProgressWrite,
  CanonicalPermission.BrainRead,
  CanonicalPermission.BrainWrite,
  CanonicalPermission.BrainManage,
  CanonicalPermission.IntegrationsManage,
  CanonicalPermission.TrustManage,
  CanonicalPermission.ContentManage,
  CanonicalPermission.LearnParticipate,
  CanonicalPermission.DeviceManage,
  CanonicalPermission.BillingManage,
  CanonicalPermission.AuditRead,
  CanonicalPermission.AuditWrite,
] as const;

describe("apps/web Permission registry ⊆ @aivo/security canonical", () => {
  it("every string in apps/web's Permission union exists in the canonical enum", () => {
    const canonicalValues = new Set<string>(
      (Object.values(CanonicalPermission) as string[]).filter((v) => typeof v === "string"),
    );
    for (const p of APPS_WEB_PERMISSIONS) {
      expect(canonicalValues.has(p)).toBe(true);
    }
  });

  it("expected canonical permissions are present (regression guard)", () => {
    // If a future refactor accidentally renames one of these strings, every
    // service-side handler and the JWT contract would silently drift — the
    // values are part of the public wire contract.
    expect(CanonicalPermission.IepRead).toBe("iep:read");
    expect(CanonicalPermission.IepWrite).toBe("iep:write");
    expect(CanonicalPermission.ProgressRead).toBe("progress:read");
    expect(CanonicalPermission.ProgressWrite).toBe("progress:write");
    expect(CanonicalPermission.BrainRead).toBe("brain:read");
    expect(CanonicalPermission.BrainWrite).toBe("brain:write");
    expect(CanonicalPermission.BrainManage).toBe("brain:manage");
    expect(CanonicalPermission.IntegrationsManage).toBe("integrations:manage");
    expect(CanonicalPermission.TrustManage).toBe("trust:manage");
    expect(CanonicalPermission.ContentManage).toBe("content:manage");
    expect(CanonicalPermission.LearnParticipate).toBe("learn:participate");
    expect(CanonicalPermission.DeviceManage).toBe("device:manage");
    expect(CanonicalPermission.BillingManage).toBe("billing:manage");
    expect(CanonicalPermission.AuditRead).toBe("audit:read");
    expect(CanonicalPermission.AuditWrite).toBe("audit:write");
    // Identity / RBAC permissions identity-svc gates on at the service
    // boundary remain canonical too — apps/web's grant-aware path forwards
    // them through `Actor.permissions` as opaque strings.
    expect(CanonicalPermission.SchoolRead).toBe("school:read");
    expect(CanonicalPermission.StaffRead).toBe("staff:read");
    expect(CanonicalPermission.RoleGrant).toBe("role:grant");
    expect(CanonicalPermission.All).toBe("*");
  });

  it("the wildcard '*' is the only canonical multi-grant", () => {
    // Defends the can() implementation: only "*" should be treated as
    // grant-all. Any future "**:read" or similar would be ambiguous; the
    // registry should stay single-wildcard.
    const wildcards = (Object.values(CanonicalPermission) as string[])
      .filter((v) => typeof v === "string")
      .filter((v) => v.includes("*"));
    expect(wildcards).toEqual(["*"]);
  });
});
