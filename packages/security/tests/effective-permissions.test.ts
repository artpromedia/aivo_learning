import test from "node:test";
import assert from "node:assert/strict";
import {
  Permission,
  effectivePermissions,
  hasEffectivePermission,
  permissionsForRole,
} from "../src/permissions.js";
import { Role } from "../src/roles.js";

/**
 * The canonical effective-permission policy (admin remediation, Phase 1).
 * Every authorization layer — identity token creation, platform session,
 * BFF minting, backend decoding — resolves through effectivePermissions,
 * and these tests pin the three semantics that had drifted:
 *   absent bag  → role baseline
 *   empty bag   → NOTHING (not the baseline)
 *   present bag → exactly that set
 * plus the wildcard rule: `*` is role authority, never grant authority.
 */

test("absent bag falls back to the static role baseline", () => {
  assert.deepEqual(
    effectivePermissions(Role.FINANCE, null),
    permissionsForRole(Role.FINANCE).map(String),
  );
  assert.deepEqual(
    effectivePermissions(Role.FINANCE, undefined),
    permissionsForRole(Role.FINANCE).map(String),
  );
});

test("an explicitly EMPTY bag authorizes nothing — it never regains the baseline", () => {
  assert.deepEqual(effectivePermissions(Role.FINANCE, []), []);
  assert.equal(hasEffectivePermission(Role.FINANCE, [], Permission.BillingManage), false);
  // Even the super role: an empty bag on a PLATFORM_ADMIN token means a
  // deliberate full narrowing, and it holds.
  assert.equal(hasEffectivePermission(Role.PLATFORM_ADMIN, [], Permission.TenantRead), false);
});

test("a present bag is exact — no union with the role default", () => {
  const narrowed = effectivePermissions(Role.FINANCE, [Permission.BillingRead]);
  assert.deepEqual(narrowed, [Permission.BillingRead]);
  assert.equal(hasEffectivePermission(Role.FINANCE, [Permission.BillingRead], Permission.BillingRead), true);
  assert.equal(hasEffectivePermission(Role.FINANCE, [Permission.BillingRead], Permission.BillingManage), false);
});

test("wildcard reaches an actor only through the role baseline", () => {
  // PLATFORM_ADMIN's baseline IS the wildcard, so an explicit bag carrying it
  // is redundant but honoured.
  assert.equal(hasEffectivePermission(Role.PLATFORM_ADMIN, [Permission.All], Permission.SecurityWrite), true);
  // For every other role a `*` in the bag is a smuggling attempt (delegation
  // must not mint it) — stripped, leaving named permissions intact.
  const smuggled = effectivePermissions(Role.SUPPORT, [Permission.All, Permission.SupportRead]);
  assert.deepEqual(smuggled, [Permission.SupportRead]);
  assert.equal(hasEffectivePermission(Role.SUPPORT, [Permission.All], Permission.TenantWrite), false);
  assert.equal(hasEffectivePermission(Role.DISTRICT_ADMIN, ["*"], Permission.SecurityWrite), false);
});

test("an unknown role with no bag has no permissions", () => {
  assert.deepEqual(effectivePermissions("NOT_A_ROLE", null), []);
  assert.equal(hasEffectivePermission(null, null, Permission.PlatformRead), false);
});
