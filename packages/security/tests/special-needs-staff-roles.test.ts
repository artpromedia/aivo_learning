/**
 * INTERVENER and SCHOOL_NURSE (owner decision 2026-12-06, DB enum 0497).
 * Both are least-privilege school staff roles: they bundle no permission and
 * are neither platform nor enterprise admin roles, so holding one opens no
 * learner record or console by itself.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ENTERPRISE_ADMIN_ROLES,
  PLATFORM_ADMIN_ROLES,
  Permission,
  Role,
  allPermissions,
  allRoles,
  hasPermission,
  isEnterpriseAdminRole,
  isPlatformRole,
  isRole,
  permissionsForRole,
  rolePermissions,
} from "../src/index.js";

const STAFF = [Role.INTERVENER, Role.SCHOOL_NURSE] as const;

test("the two roles exist under their database names", () => {
  assert.equal(Role.INTERVENER, "INTERVENER");
  assert.equal(Role.SCHOOL_NURSE, "SCHOOL_NURSE");
  for (const role of STAFF) {
    assert.ok(allRoles.includes(role));
    assert.equal(isRole(role), true);
  }
});

test("neither role bundles any permission, learner:read included", () => {
  for (const role of STAFF) {
    assert.deepEqual([...rolePermissions[role]], [], `${role} bundles nothing`);
    assert.deepEqual([...permissionsForRole(role)], [], `${role} resolves to nothing`);
    for (const permission of allPermissions) {
      assert.equal(hasPermission(role, permission), false, `${role} must not hold ${permission}`);
    }
  }
  assert.equal(hasPermission(Role.SCHOOL_NURSE, Permission.LearnerRead), false);
  assert.equal(hasPermission(Role.INTERVENER, Permission.LearnerRead), false);
});

test("neither role reaches the platform or enterprise admin consoles", () => {
  for (const role of STAFF) {
    assert.equal(isPlatformRole(role), false);
    assert.equal(isEnterpriseAdminRole(role), false);
    assert.equal((PLATFORM_ADMIN_ROLES as readonly string[]).includes(role), false);
    assert.equal((ENTERPRISE_ADMIN_ROLES as readonly string[]).includes(role), false);
  }
});
