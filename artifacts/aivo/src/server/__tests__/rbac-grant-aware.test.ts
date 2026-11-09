/**
 * `rbac.can()` permission semantics (ADMIN-RBAC-002; red-team 2026-09-03
 * P0-02 / design handoff S2). The web BFF decides with the SAME three-way
 * policy as `@aivo/security` `effectivePermissions`:
 *
 *   permissions undefined / null  → role baseline (ROLE_PERMS)
 *   permissions []                → NOTHING (an empty bag is a revocation)
 *   permissions [product perms…]  → EXACTLY that set — a narrowed bag narrows;
 *                                   nothing is unioned back from the role
 *
 * The one deliberate bridge: identity-svc mints every session bag in its own
 * vocabulary (`learner:read`, `class:write`, …) with zero product entries, so
 * a bag that names NO product permission leaves the product facet at the
 * role baseline. `denies` always win. `*` is role authority only.
 */
import { describe, it, expect } from "vitest";
import type { Actor, Permission } from "@/server/core/rbac";
import { can, effectiveProductPermissions } from "@/server/core/rbac";

const sped: Actor = { id: "u-sped", role: "sped_lead", tenantId: "lincoln" };
const principal: Actor = { id: "u-prin", role: "school_admin", tenantId: "lincoln" };
const teacher: Actor = { id: "u-tea", role: "teacher", tenantId: "lincoln" };
const parent: Actor = { id: "u-par", role: "parent", tenantId: "lincoln" };

/** The bag identity-svc mints for a PARENT today (@aivo/security rolePermissions). */
const IDENTITY_PARENT_BAG = ["learner:read", "learner:create", "reports:read", "billing:read"];

describe("can() — no bag → role baseline", () => {
  it("falls back to ROLE_PERMS when no permissions/denies are set", () => {
    expect(can(principal, "iep:read")).toBe(true);
    expect(can(principal, "billing:manage")).toBe(true);
    expect(can(sped, "iep:write")).toBe(true);
    expect(can(sped, "billing:manage")).toBe(false);
    expect(can(teacher, "iep:write")).toBe(true);
    expect(can(teacher, "billing:manage")).toBe(false);
  });

  it("treats an explicit null bag exactly like an absent one", () => {
    expect(can({ ...teacher, permissions: null as unknown as undefined }, "iep:write")).toBe(true);
  });
});

describe("can() — explicit EMPTY bag grants nothing (P0-02)", () => {
  it("[] authorizes nothing, for every role including admins", () => {
    expect(can({ ...sped, permissions: [] }, "iep:read")).toBe(false);
    expect(can({ ...teacher, permissions: [] }, "iep:write")).toBe(false);
    expect(can({ ...teacher, permissions: [] }, "learn:participate")).toBe(false);
    expect(can({ ...principal, permissions: [] }, "iep:read")).toBe(false);
    expect(can({ ...principal, permissions: [] }, "billing:manage")).toBe(false);
    expect(effectiveProductPermissions({ ...principal, permissions: [] })).toEqual([]);
  });
});

describe("can() — an explicit product bag is EXACT (no union with the role)", () => {
  it("a narrowed bag narrows: listing only iep:read strips the admin's other permissions", () => {
    const readish: Actor = { ...principal, permissions: ["iep:read"] };
    expect(can(readish, "iep:read")).toBe(true);
    expect(can(readish, "billing:manage")).toBe(false);
    expect(can(readish, "iep:write")).toBe(false);
    expect(effectiveProductPermissions(readish)).toEqual(["iep:read"]);
  });

  it("a bag naming a permission the role lacks grants it, and drops everything not listed", () => {
    const teacherPlus: Actor = { ...teacher, permissions: ["billing:manage"] };
    expect(can(teacherPlus, "billing:manage")).toBe(true);
    expect(can(teacherPlus, "iep:write")).toBe(false);
  });

  it("no privilege escalation: a bag can never exceed what it names", () => {
    const narrowed: Actor = { ...teacher, permissions: ["progress:read"] };
    expect(can(narrowed, "progress:read")).toBe(true);
    for (const p of ["iep:read", "iep:write", "brain:write", "learn:participate", "audit:write", "billing:manage", "trust:manage"] as Permission[]) {
      expect(can(narrowed, p), p).toBe(false);
    }
  });

  it("an unknown product-looking identifier in the bag grants only itself", () => {
    const odd: Actor = { ...teacher, permissions: ["iep:read", "totally:unknown"] };
    expect(can(odd, "iep:read")).toBe(true);
    expect(can(odd, "iep:write")).toBe(false);
    expect(can(odd, "totally:unknown" as Permission)).toBe(true);
  });
});

describe("can() — identity-svc vocabulary bags leave the product facet at baseline", () => {
  it("a PARENT bearing identity-svc's own bag still passes the product gates the role holds", () => {
    const realParent: Actor = { ...parent, permissions: IDENTITY_PARENT_BAG };
    expect(can(realParent, "progress:read")).toBe(true);
    expect(can(realParent, "iep:read")).toBe(true);
    expect(can(realParent, "billing:manage")).toBe(true);
    expect(can(realParent, "iep:write")).toBe(false);
  });

  it("opaque identity identifiers are honoured only by explicit presence", () => {
    const withOpaqueGrant: Actor = { ...teacher, permissions: ["staff:read", "role:grant"] };
    expect(can(withOpaqueGrant, "staff:read" as Permission)).toBe(true);
    expect(can(withOpaqueGrant, "role:grant" as Permission)).toBe(true);
    expect(can(withOpaqueGrant, "iep:write")).toBe(true); // product facet at baseline
    expect(can(withOpaqueGrant, "billing:manage")).toBe(false);
    expect(can(teacher, "staff:read" as Permission)).toBe(false); // never implied by the role
  });

  it("once a bag names ANY product permission it is authoritative for the whole facet", () => {
    const mixed: Actor = { ...teacher, permissions: ["staff:read", "iep:read"] };
    expect(can(mixed, "iep:read")).toBe(true);
    expect(can(mixed, "iep:write")).toBe(false);
    expect(can(mixed, "staff:read" as Permission)).toBe(true);
  });
});

describe("can() — wildcard is role authority, never grant authority", () => {
  it("a sped_lead bag carrying ONLY '*' is a stripped, empty bag — it grants nothing (canonical effectivePermissions)", () => {
    const smuggled: Actor = { ...sped, permissions: ["*"] };
    expect(can(smuggled, "billing:manage")).toBe(false);
    expect(can(smuggled, "trust:manage")).toBe(false);
    expect(can(smuggled, "iep:read")).toBe(false);
    expect(effectiveProductPermissions(smuggled)).toEqual([]);
  });

  it("a non-admin bag with '*' plus named product permissions keeps exactly the named ones", () => {
    const smuggledPlus: Actor = { ...sped, permissions: ["*", "iep:read"] };
    expect(can(smuggledPlus, "iep:read")).toBe(true);
    expect(can(smuggledPlus, "iep:write")).toBe(false);
    expect(can(smuggledPlus, "billing:manage")).toBe(false);
  });

  it("for an admin role whose baseline IS the full set, the bag's wildcard is honoured", () => {
    const admin: Actor = { ...principal, permissions: ["*"] };
    expect(can(admin, "billing:manage")).toBe(true);
    expect(can(admin, "trust:manage")).toBe(true);
  });
});

describe("can() — denies always win", () => {
  it("denies override the role default", () => {
    const bannedFromBilling: Actor = { ...principal, denies: ["billing:manage"] };
    expect(can(bannedFromBilling, "billing:manage")).toBe(false);
    expect(can(bannedFromBilling, "iep:read")).toBe(true);
  });

  it("denies override an explicit bag", () => {
    const grantedThenDenied: Actor = { ...sped, permissions: ["iep:write", "billing:manage"], denies: ["billing:manage"] };
    expect(can(grantedThenDenied, "iep:write")).toBe(true);
    expect(can(grantedThenDenied, "billing:manage")).toBe(false);
  });

  it("denies override the wildcard", () => {
    const wildcardedButDenied: Actor = { ...principal, permissions: ["*"], denies: ["trust:manage"] };
    expect(can(wildcardedButDenied, "iep:read")).toBe(true);
    expect(can(wildcardedButDenied, "trust:manage")).toBe(false);
  });
});
