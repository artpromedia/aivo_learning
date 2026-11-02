/**
 * WS4 (redesign addendum C3/C7): the staff access-revocation step-up is a
 * registered, dedicated scope. identity-svc's initiate route only opens a
 * challenge for a scope in STEP_UP_SCOPES, so an unregistered scope would
 * make the deactivate routes impossible to satisfy.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { Permission, STEP_UP_SCOPES, HIGH_RISK_OPERATIONS, highRiskOperation } from "../src/index.js";

test("access:revoke is a registered step-up scope", () => {
  assert.ok((STEP_UP_SCOPES as readonly string[]).includes("access:revoke"));
});

test("staff.access.revoke maps to the dedicated access:revoke scope with UserManage", () => {
  const op = highRiskOperation("staff.access.revoke");
  assert.ok(op, "staff.access.revoke registered in HIGH_RISK_OPERATIONS");
  assert.equal(op?.scope, "access:revoke");
  assert.equal(op?.permission, Permission.UserManage);
});

test("learner.district.release (round 2 / R) is an access revocation in the same scope", () => {
  const op = highRiskOperation("learner.district.release");
  assert.ok(op, "learner.district.release registered in HIGH_RISK_OPERATIONS");
  assert.equal(op?.scope, "access:revoke");
  assert.equal(op?.permission, Permission.UserManage);
});

test("only access revocations use the access:revoke scope (no cross-replay into other operations)", () => {
  const users = Object.entries(HIGH_RISK_OPERATIONS)
    .filter(([, v]) => v.scope === "access:revoke")
    .map(([k]) => k)
    .sort();
  assert.deepEqual(users, ["learner.district.release", "staff.access.revoke"]);
});
