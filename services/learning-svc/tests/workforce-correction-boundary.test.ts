import test from "node:test";
import assert from "node:assert/strict";
import type { FastifyRequest } from "fastify";
import { resolveCorrectionOperator } from "../src/routes/corrections.js";

const operator = (auth: Record<string, unknown>) =>
  resolveCorrectionOperator({ headers: {}, auth } as unknown as FastifyRequest);

test("raw correction records require a platform admin, an assigned customer administrator or an authenticated job", () => {
  // Owner decision (F1): platform admins recall and correct platform-authored content across tenants.
  assert.deepEqual(operator({ sub: "fixture-platform", role: "PLATFORM_ADMIN", tenantId: "district-a" }), {
    actorId: "fixture-platform", actorRole: "PLATFORM_ADMIN", tenantScope: null, authority: "platform_admin",
  });
  // No other role gets that authority from a permission it carries.
  for (const role of ["MARKETING", "FINANCE", "SUPPORT", "PARENT", "TEACHER"]) {
    assert.equal(operator({ sub: "fixture-adult", role, tenantId: "district-a", permissions: ["*", "content:manage"] }), null, role);
  }
  for (const role of ["PLATFORM_ADMIN", "SCHOOL_ADMIN", "DISTRICT_ADMIN"]) {
    const auth = { sub: "fixture-admin", role, tenantId: "district-a", permissions: ["content:manage"] };
    for (const altered of [{ ...auth, impersonatedBy: "fixture-staff" }, { ...auth, imp: true }])
      assert.equal(operator(altered), null, `${role} impersonated`);
  }
  for (const role of ["SCHOOL_ADMIN", "DISTRICT_ADMIN"]) {
    const auth = { sub: "fixture-admin", role, tenantId: "district-a", permissions: ["content:manage"] };
    assert.deepEqual(operator(auth), { actorId: auth.sub, actorRole: role, tenantScope: auth.tenantId, authority: "tenant_admin" });
    assert.equal(operator({ ...auth, tenantId: "" }), null);
  }
});
