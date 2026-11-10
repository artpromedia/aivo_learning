import { test } from "node:test";
import assert from "node:assert/strict";
import {
  Permission,
  Role,
  allPermissions,
  allRoles,
  hasPermission,
  highRiskOperation,
  isPermission,
  isRole,
  permissionsForRole,
  permissionsForRoles,
  rolePermissions,
} from "../src/index.js";

test("roles exports every server-side role including ENGINEERING", () => {
  assert.ok(allRoles.includes(Role.ENGINEERING));
  assert.equal(isRole("ENGINEERING"), true);
  assert.equal(isRole("NOT_A_ROLE"), false);
});

test("permission matrix keeps platform admin wildcard access", () => {
  assert.deepEqual(rolePermissions[Role.PLATFORM_ADMIN], [Permission.All]);
  assert.equal(hasPermission(Role.PLATFORM_ADMIN, Permission.StaffProvision), true);
});

test("district and school admins receive delegated admin permissions only", () => {
  const district = permissionsForRole(Role.DISTRICT_ADMIN);
  assert.ok(district.includes(Permission.LearnerRead));
  assert.ok(district.includes(Permission.SchoolCreate));
  assert.ok(district.includes(Permission.TeacherCreate));
  assert.ok(!district.includes(Permission.StaffProvision));

  const school = permissionsForRole(Role.SCHOOL_ADMIN);
  assert.ok(school.includes(Permission.LearnerRead));
  assert.ok(school.includes(Permission.LearnerCreate));
  assert.ok(!school.includes(Permission.SchoolCreate));
});

test("permissionsForRoles dedupes and collapses wildcard", () => {
  assert.deepEqual(permissionsForRoles([Role.SUPPORT, Role.SUPPORT]), permissionsForRole(Role.SUPPORT));
  assert.deepEqual(permissionsForRoles([Role.SUPPORT, Role.PLATFORM_ADMIN]), [Permission.All]);
});

test("isPermission validates delegated-grant permission strings against the registry", () => {
  assert.equal(isPermission(Permission.StaffRead), true);
  assert.equal(isPermission("school:write"), true);
  assert.equal(isPermission("not:a-permission"), false);
  assert.equal(isPermission(""), false);
  assert.equal(isPermission(null), false);
  assert.equal(isPermission(undefined), false);
  // The wildcard is a token-bag concept, never a grantable capability.
  assert.equal(isPermission("*"), false);
  assert.equal(isPermission("*", { allowWildcard: true }), true);
  // Registry stays the single source of truth.
  assert.ok(allPermissions.includes(Permission.RoleGrant));
  for (const p of allPermissions) {
    if (p === Permission.All) continue;
    assert.equal(isPermission(p), true, `registry permission ${p} must validate`);
  }
});

test("whole_learner_policy:approve is a registry permission granted per user and held by NO role bundle", () => {
  assert.equal(Permission.WholeLearnerPolicyApprove, "whole_learner_policy:approve");
  assert.ok(allPermissions.includes(Permission.WholeLearnerPolicyApprove));
  // Grantable through delegated admin grants (isPermission validates grant rows).
  assert.equal(isPermission("whole_learner_policy:approve"), true);
  // The second person of the two-person rule is never implied by a role —
  // not DISTRICT_ADMIN (who proposes), not SECURITY's compliance:manage,
  // not any platform seat; only the PLATFORM_ADMIN wildcard reaches it.
  for (const role of allRoles) {
    const held = rolePermissions[role].includes(Permission.WholeLearnerPolicyApprove);
    assert.equal(held, false, `${role} must not bundle whole_learner_policy:approve`);
    assert.equal(
      hasPermission(role, Permission.WholeLearnerPolicyApprove),
      role === Role.PLATFORM_ADMIN,
      `${role} holds whole_learner_policy:approve only through the wildcard`,
    );
  }
});

test("learner:profile_review is held by PLATFORM_ADMIN only and is a step-up-gated operation", () => {
  assert.equal(Permission.LearnerProfileReview, "learner:profile_review");
  assert.ok(allPermissions.includes(Permission.LearnerProfileReview));
  for (const role of allRoles) {
    assert.equal(
      rolePermissions[role].includes(Permission.LearnerProfileReview),
      false,
      `${role} must not bundle learner:profile_review`,
    );
    assert.equal(
      hasPermission(role, Permission.LearnerProfileReview),
      role === Role.PLATFORM_ADMIN,
      `${role} holds learner:profile_review only through the wildcard`,
    );
  }
  const op = highRiskOperation("learner.profile_review");
  assert.ok(op, "learner.profile_review registered in HIGH_RISK_OPERATIONS");
  assert.equal(op?.permission, Permission.LearnerProfileReview);
  // assessment-svc's stepUpRefused verifies exactly this scope.
  assert.equal(op?.scope, "config:update");
});

test("internal staff are least-privilege and do not inherit staff provisioning", () => {
  const support = permissionsForRole(Role.SUPPORT);
  assert.ok(support.includes(Permission.SupportRead));
  assert.equal(hasPermission(support, Permission.StaffProvision), false);

  const engineering = permissionsForRole(Role.ENGINEERING);
  assert.ok(engineering.includes(Permission.SecurityRead));
  assert.equal(hasPermission(engineering, Permission.StaffProvision), false);
});
