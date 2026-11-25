import test from "node:test";
import assert from "node:assert/strict";
import type { FastifyRequest } from "fastify";
import { resolveCorrectionOperator } from "../src/routes/corrections.js";

test("raw correction records require an assigned customer administrator or an authenticated job", () => {
  for (const role of ["MARKETING","PLATFORM_ADMIN","FINANCE","SUPPORT","PARENT","TEACHER"]) {
    const request = { headers: {}, auth: { sub:"fixture-adult", role, tenantId:"district-a", permissions:["*","content:manage"] } };
    assert.equal(resolveCorrectionOperator(request as unknown as FastifyRequest), null, role);
  }
  for (const role of ["SCHOOL_ADMIN","DISTRICT_ADMIN"]) {
    const auth = {sub:"fixture-admin", role, tenantId:"district-a", permissions:["content:manage"]};
    assert.deepEqual(resolveCorrectionOperator({headers:{}, auth} as unknown as FastifyRequest), {
      actorId: auth.sub, actorRole: role, tenantScope: auth.tenantId, authority: "tenant_admin",
    });
    for (const altered of [{ ...auth, tenantId:"" }, { ...auth, impersonatedBy:"fixture-staff" }, { ...auth, imp:true }])
      assert.equal(resolveCorrectionOperator({headers:{}, auth:altered} as unknown as FastifyRequest), null);
  }
});
