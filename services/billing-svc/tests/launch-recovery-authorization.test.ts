import { test } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import Fastify from "fastify";
import { initKeys, signJWT } from "@aivo/security";
import { registerAdminSubscriptionRoutes } from "../src/routes/admin-subscriptions.js";

test("recovery refuses ordinary roles, caller step-up booleans, and a disabled verification policy", async () => {
  await initKeys();
  const app = Fastify();
  // Authorization must fail before any database or provider mutation.
  registerAdminSubscriptionRoutes(app, new Proxy({}, { get: () => { throw new Error("unauthorized database access"); } }));
  const url = `/api/billing/admin/tenants/${randomUUID()}/subscriptions/${randomUUID()}/revoke`;
  const payload = { reason: "Confirmed customer request", expectedVersion: "a".repeat(32), stepUpVerified: true };
  const parent = await signJWT({ sub: randomUUID(), tenantId: randomUUID(), role: "PARENT" });
  const operator = await signJWT({ sub: randomUUID(), tenantId: randomUUID(), role: "PLATFORM_ADMIN", sid: "test-session" });
  const originalFetch = globalThis.fetch;
  try {
    const headers = { authorization: `Bearer ${parent}`, "idempotency-key": randomUUID() };
    assert.equal((await app.inject({ method: "POST", url, headers, payload })).statusCode, 403);
    for (const result of [{ valid: false }, { valid: true, skipped: true }, { valid: true }]) {
      globalThis.fetch = (async () => new Response(JSON.stringify(result), { headers: { "content-type": "application/json" } })) as any;
      const response = await app.inject({ method: "POST", url, headers: { ...headers, authorization: `Bearer ${operator}`, "x-step-up-token": "untrusted-test-value" }, payload });
      assert.equal(response.statusCode, 401, response.body);
      assert.equal(response.json().code, "step_up_required");
    }
  } finally { globalThis.fetch = originalFetch; await app.close(); }
});
