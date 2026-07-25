/**
 * Grant-aware rbac.can() (ADMIN-RBAC-002 / section 2.5 of the admin-review
 * plan). The legacy actor (role-only) keeps the static-role behaviour; an
 * actor that carries session-supplied `permissions` gets those grants ADDED on
 * top of the role default, and `denies` always win.
 *
 * Why additive (not replacement): identity-svc emits a different permission
 * vocabulary (`learner:read`, `staff:read`, …) than the gates this app uses
 * (`progress:read`, `brain:write`, …), and getActor() (server/core/http.ts)
 * only attaches `permissions` when it is a NON-empty list. So a session list
 * never *narrows* the role — it augments it — and an empty list is normalised
 * to "no claim" (role default applies). `denies` is the explicit strip lever.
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

describe("can() — grant-aware path (session permissions ADD to the role)", () => {
  it("adds a session-granted permission on top of the role default", () => {
    // A teacher whose session carries an extra grant gains it WITHOUT losing
    // the role's own permissions (additive, not replacement).
    const teacherPlus: Actor = { ...teacher, permissions: ["billing:manage"] };
    expect(can(teacherPlus, "billing:manage")).toBe(true); // the added grant
    expect(can(teacherPlus, "iep:write")).toBe(true); // role default preserved
  });

  it("a non-empty session list never STRIPS role defaults", () => {
    // Listing only "iep:read" must not remove the school_admin's other
    // permissions — the list augments, it doesn't narrow.
    const readish: Actor = { ...principal, permissions: ["iep:read"] };
    expect(can(readish, "iep:read")).toBe(true);
    expect(can(readish, "billing:manage")).toBe(true); // still held by role
  });

  it("an empty/absent session list falls back to the role default", () => {
    // getActor() normalises an empty list to "no claim", and can() treats `[]`
    // as "no grants added" → the role default still applies. Revocation is done
    // via `denies` (below) or by changing the role, not by an empty list.
    expect(can({ ...sped }, "iep:read")).toBe(true);
    expect(can({ ...sped, permissions: [] }, "iep:read")).toBe(true);
  });

  it("wildcard '*' is role authority, never grant authority (canonical policy, Phase 1)", () => {
    // A `*` in the session bag counts only for roles whose own baseline is
    // ALL. This test used to assert the opposite — a sped_lead whose bag
    // carried "*" gained billing:manage and trust:manage, meaning any
    // mis-minted or forged bag escalated a school-scoped role to everything.
    const smuggled: Actor = { ...sped, permissions: ["*"] };
    expect(can(smuggled, "billing:manage")).toBe(false);
    expect(can(smuggled, "trust:manage")).toBe(false);
    expect(can(smuggled, "iep:read")).toBe(true); // role default unaffected

    // For an admin role whose baseline IS the full set, the bag's wildcard is
    // redundant but honoured.
    const admin: Actor = { ...principal, permissions: ["*"] };
    expect(can(admin, "billing:manage")).toBe(true);
    expect(can(admin, "trust:manage")).toBe(true);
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

  it("an explicit deny revokes a single permission while the rest of the role stands", () => {
    // This is the production way to "revoke" one capability from an admin
    // without changing their role — the use case an empty list can't serve.
    const principalMinusBilling: Actor = { ...principal, denies: ["billing:manage"] };
    expect(can(principalMinusBilling, "billing:manage")).toBe(false);
    expect(can(principalMinusBilling, "iep:read")).toBe(true);
    expect(can(principalMinusBilling, "iep:write")).toBe(true);
  });
});

describe("can() — opaque-string permissions interop", () => {
  it("accepts string identifiers that aren't in the local Permission union", () => {
    // The JWT can carry permissions from the @aivo/security Permission enum
    // (e.g. "staff:read") that the local apps/web Permission union doesn't
    // include yet. The grant-aware path is opaque-string by design so adding
    // a new permission to identity-svc doesn't require an apps/web release.
    // Use a teacher (who lacks billing:manage by role) so the negative case is
    // a genuine "not granted", not a role default.
    const withOpaqueGrant: Actor = {
      ...teacher,
      permissions: ["staff:read", "role:grant"],
    };
    // Opaque grants the local union doesn't list are honoured via assertion.
    expect(can(withOpaqueGrant, "staff:read" as Permission)).toBe(true);
    expect(can(withOpaqueGrant, "role:grant" as Permission)).toBe(true);
    // Role default still applies (teacher keeps iep:write)…
    expect(can(withOpaqueGrant, "iep:write")).toBe(true);
    // …but a capability neither granted nor in the role is denied.
    expect(can(withOpaqueGrant, "billing:manage")).toBe(false);
  });
});
