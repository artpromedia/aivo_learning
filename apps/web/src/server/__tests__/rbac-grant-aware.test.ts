/**
 * Grant-aware rbac.can() (ADMIN-RBAC-002 / section 2.5 of the admin-review
 * plan). The legacy actor (role-only) keeps the static-role behaviour; an
 * actor that carries session-supplied `permissions` / `denies` lets the
 * session override the static map. Deny-wins, wildcard "*" grants
 * everything but denies still beat it.
 */
import { describe, it, expect } from "vitest";
import type { Actor, Permission } from "@/server/core/rbac";
import { can } from "@/server/core/rbac";

const sped: Actor = { id: "u-sped", role: "sped_lead", tenantId: "lincoln" };
const principal: Actor = { id: "u-prin", role: "school_admin", tenantId: "lincoln" };
const teacher: Actor = { id: "u-tea", role: "teacher", tenantId: "lincoln" };

describe("can() — legacy role-default path (no session permissions)", () => {
  it("falls back to ROLE_PERMS when no permissions/denies are set", () => {
    // Principal has ALL admin permissions in the legacy map.
    expect(can(principal, "iep:read")).toBe(true);
    expect(can(principal, "billing:manage")).toBe(true);
    // SPED lead has the constrained school-scoped set.
    expect(can(sped, "iep:write")).toBe(true);
    expect(can(sped, "billing:manage")).toBe(false);
    // Teacher is unchanged.
    expect(can(teacher, "iep:write")).toBe(true);
    expect(can(teacher, "billing:manage")).toBe(false);
  });
});

describe("can() — grant-aware path (session permissions override the role)", () => {
  it("uses session permissions instead of the role default when set", () => {
    // A custom school admin with a *narrowed* permission set (e.g. read-only).
    const readOnlyPrincipal: Actor = {
      ...principal,
      permissions: ["iep:read", "progress:read"],
    };
    expect(can(readOnlyPrincipal, "iep:read")).toBe(true);
    expect(can(readOnlyPrincipal, "iep:write")).toBe(false);
    expect(can(readOnlyPrincipal, "billing:manage")).toBe(false);
  });

  it("treats a session-supplied empty list as a real (legacy) fallback, not a denial", () => {
    // `permissions` undefined → falls back to role default.
    const noClaim: Actor = { ...sped };
    expect(can(noClaim, "iep:read")).toBe(true);
  });

  it("treats an explicitly empty session list as denying everything", () => {
    // `permissions: []` is an explicit decision: grant nothing. Distinct from
    // "no claim" — useful when an admin's grants are revoked but their role
    // (e.g. school_admin) hasn't been changed yet.
    const grantsRevoked: Actor = {
      ...principal,
      permissions: [],
    };
    expect(can(grantsRevoked, "iep:read")).toBe(false);
    expect(can(grantsRevoked, "billing:manage")).toBe(false);
  });

  it("wildcard '*' in permissions grants everything (platform_admin parity)", () => {
    const wildcarded: Actor = { ...sped, permissions: ["*"] };
    expect(can(wildcarded, "billing:manage")).toBe(true);
    expect(can(wildcarded, "trust:manage")).toBe(true);
    expect(can(wildcarded, "audit:read")).toBe(true);
  });
});

describe("can() — denies always win", () => {
  it("denies override the role default", () => {
    const bannedFromBilling: Actor = {
      ...principal,
      denies: ["billing:manage"],
    };
    expect(can(bannedFromBilling, "billing:manage")).toBe(false);
    expect(can(bannedFromBilling, "iep:read")).toBe(true);
  });

  it("denies override session-supplied grants", () => {
    const grantedThenDenied: Actor = {
      ...sped,
      permissions: ["iep:write", "billing:manage"],
      denies: ["billing:manage"],
    };
    expect(can(grantedThenDenied, "iep:write")).toBe(true);
    expect(can(grantedThenDenied, "billing:manage")).toBe(false);
  });

  it("denies override the wildcard", () => {
    const wildcardedButDenied: Actor = {
      ...principal,
      permissions: ["*"],
      denies: ["trust:manage"],
    };
    expect(can(wildcardedButDenied, "iep:read")).toBe(true);
    expect(can(wildcardedButDenied, "trust:manage")).toBe(false);
  });
});

describe("can() — opaque-string permissions interop", () => {
  it("accepts string identifiers that aren't in the local Permission union", () => {
    // The JWT can carry permissions from the @aivo/security Permission enum
    // (e.g. "staff:read") that the local apps/web Permission union doesn't
    // include yet. The grant-aware path is opaque-string by design so adding
    // a new permission to identity-svc doesn't require an apps/web release.
    const withOpaqueGrant: Actor = {
      ...principal,
      permissions: ["iep:read", "staff:read", "role:grant"],
    };
    expect(can(withOpaqueGrant, "iep:read")).toBe(true);
    // staff:read is not in the local Permission union but the actor can use
    // it via type assertion at the call site — `can()` is opaque.
    expect(can(withOpaqueGrant, "staff:read" as Permission)).toBe(true);
    expect(can(withOpaqueGrant, "role:grant" as Permission)).toBe(true);
    expect(can(withOpaqueGrant, "billing:manage")).toBe(false);
  });
});
