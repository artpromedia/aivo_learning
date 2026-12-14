import test from "node:test";
import assert from "node:assert/strict";
import type { FastifyRequest } from "fastify";
import { Permission } from "@aivo/security";
import { controlActor, signCursor, verifyCursor } from "../src/lib/control-plane.js";

const request = (claims: object) => ({ user: { role: "PLATFORM_ADMIN", sub: "op-1", ...claims } }) as unknown as FastifyRequest;

test("the owner keeps explicit narrowing and rejects invalid actor and tenant claims", () => {
  const actor = controlActor(request({ permissions: [], tenantId: "tenant" }));
  assert.equal(actor.has(Permission.PlatformRead), false);
  assert.equal(actor.tenantId, "tenant");
  for (const invalid of [{ imp: true }, { impersonatedBy: "op-2" }, { act: {} },
    { permissions: "platform:read" }, { tenantId: "" }, { role: "DISTRICT_ADMIN" }]) {
    assert.throws(() => controlActor(request(invalid)));
  }
});

test("cursors fail closed on tampering, environment changes, key rotation and missing configuration", () => {
  const key = process.env.CONTROL_PLANE_CURSOR_KEY;
  const env = process.env.AIVO_DEPLOYMENT_ENV;
  try {
    process.env.CONTROL_PLANE_CURSOR_KEY = "a".repeat(32);
    process.env.AIVO_DEPLOYMENT_ENV = "staging";
    const payload = { binding: "test-actor", page: 2 };
    const token = signCursor(payload);
    assert.deepEqual(verifyCursor(token), payload);
    for (const invalid of ["", token + "x", token + ".x", "x" + token, "a".repeat(2049)]) {
      assert.equal(verifyCursor(invalid), null);
    }
    process.env.AIVO_DEPLOYMENT_ENV = "sandbox";
    assert.equal(verifyCursor(token), null);
    process.env.AIVO_DEPLOYMENT_ENV = "staging";
    process.env.CONTROL_PLANE_CURSOR_KEY = "b".repeat(32);
    assert.equal(verifyCursor(token), null);
    delete process.env.CONTROL_PLANE_CURSOR_KEY;
    assert.throws(() => signCursor(payload));
    assert.throws(() => verifyCursor(token));
  } finally {
    if (key == null) delete process.env.CONTROL_PLANE_CURSOR_KEY;
    else process.env.CONTROL_PLANE_CURSOR_KEY = key;
    if (env == null) delete process.env.AIVO_DEPLOYMENT_ENV;
    else process.env.AIVO_DEPLOYMENT_ENV = env;
  }
});
