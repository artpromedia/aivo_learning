/**
 * Refusal codes on the platform-admin subscription routes
 * (routes/admin-subscriptions.ts), the class 0e78bb83d and b4231e16d fixed
 * elsewhere: every 400, 403, 404, 409, 500 and 503 refusal carries a stable
 * `code` next to the unchanged `error` text, so callers branch on the code.
 *
 * No database: a scripted fake answers the few queries each refusal needs,
 * and fetch is stubbed for the step-up verifier.
 */
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import Fastify, { type FastifyInstance } from "fastify";
import { initKeys, signJWT } from "@aivo/security";
import { registerAdminSubscriptionRoutes } from "../src/routes/admin-subscriptions.js";

type Script = {
  /** Rows the subscription lookup returns (recovery read and revoke). */
  subscriptionRows?: Record<string, unknown>[];
  /** Rows the tenant lookup returns (create). */
  tenantRows?: Record<string, unknown>[];
  /** Make the transaction throw a non-RecoveryError (create 500, revoke 503). */
  transactionThrows?: boolean;
};

function fakeDb(script: Script) {
  const chain = (rows: unknown[]): any => {
    const c: any = { from: () => c, where: () => c, limit: () => Promise.resolve(rows) };
    return c;
  };
  const db: any = {
    execute: async () => script.subscriptionRows ?? [],
    select: () => chain(script.tenantRows ?? []),
    transaction: async (fn: (tx: any) => Promise<unknown>) => {
      if (script.transactionThrows) throw new Error("synthetic transaction failure");
      return fn(db);
    },
  };
  return db;
}

const originalFetch = globalThis.fetch;
let operator: string;
let parent: string;
before(async () => {
  await initKeys();
  operator = await signJWT({ sub: randomUUID(), tenantId: null, role: "PLATFORM_ADMIN", sid: "s-1" } as any);
  parent = await signJWT({ sub: randomUUID(), tenantId: randomUUID(), role: "PARENT" } as any);
  // The step-up verifier accepts an enforced grant.
  globalThis.fetch = (async () =>
    new Response(JSON.stringify({ valid: true, jti: "j-1", scope: "config:update" }), {
      headers: { "content-type": "application/json" },
    })) as any;
});
after(() => {
  globalThis.fetch = originalFetch;
});

async function appWith(script: Script): Promise<FastifyInstance> {
  const app = Fastify({ logger: false });
  registerAdminSubscriptionRoutes(app, fakeDb(script));
  await app.ready();
  return app;
}

function assertCoded(res: { statusCode: number; body: string; json: () => any }, status: number, error: string, code = error) {
  assert.equal(res.statusCode, status, res.body);
  const body = res.json();
  assert.equal(body.error, error, "error text is unchanged");
  assert.equal(body.code, code, `code on ${status} ${error}`);
}

const T = randomUUID();
const S = randomUUID();
const recoveryUrl = `/api/billing/admin/tenants/${T}/subscriptions/${S}/recovery`;
const revokeUrl = `/api/billing/admin/tenants/${T}/subscriptions/${S}/revoke`;
const revokeBody = { reason: "Confirmed customer request", expectedVersion: "a".repeat(32) };

test("GET recovery: 403, 400 and 404 carry codes", async () => {
  const app = await appWith({ subscriptionRows: [] });
  try {
    assertCoded(await app.inject({ method: "GET", url: recoveryUrl, headers: { authorization: `Bearer ${parent}` } }), 403, "forbidden");
    assertCoded(
      await app.inject({ method: "GET", url: `/api/billing/admin/tenants/x/subscriptions/${S}/recovery`, headers: { authorization: `Bearer ${operator}` } }),
      400,
      "invalid_id",
    );
    assertCoded(await app.inject({ method: "GET", url: recoveryUrl, headers: { authorization: `Bearer ${operator}` } }), 404, "subscription_not_found");
  } finally {
    await app.close();
  }
});

test("GET recovery: the 200 body is served whole through the new response schema", async () => {
  const row = { id: S, tenant_id: T, status: "ACTIVE", stripe_status: "active", provider: "stripe", version: "b".repeat(32) };
  const app = await appWith({ subscriptionRows: [row] });
  try {
    const res = await app.inject({ method: "GET", url: recoveryUrl, headers: { authorization: `Bearer ${operator}` } });
    assert.equal(res.statusCode, 200, res.body);
    assert.deepEqual(res.json(), { subscriptionId: S, tenantId: T, status: "active", provider: "stripe", version: "b".repeat(32), refundPerformed: false });
  } finally {
    await app.close();
  }
});

test("POST revoke: 403, 400, 404, 409 and 503 carry codes", async () => {
  const headers = { authorization: `Bearer ${operator}`, "idempotency-key": randomUUID(), "x-step-up-token": "t" };
  let app = await appWith({ subscriptionRows: [] });
  try {
    assertCoded(
      await app.inject({ method: "POST", url: revokeUrl, headers: { ...headers, authorization: `Bearer ${parent}` }, payload: revokeBody }),
      403,
      "forbidden",
    );
    assertCoded(await app.inject({ method: "POST", url: revokeUrl, headers, payload: { reason: "" } }), 400, "invalid_recovery_request");
    assertCoded(await app.inject({ method: "POST", url: revokeUrl, headers, payload: revokeBody }), 404, "subscription_not_found");
  } finally {
    await app.close();
  }
  app = await appWith({ subscriptionRows: [{ id: S, tenant_id: T, version: "c".repeat(32), metadata: {} }] });
  try {
    assertCoded(await app.inject({ method: "POST", url: revokeUrl, headers, payload: revokeBody }), 409, "subscription_version_conflict");
  } finally {
    await app.close();
  }
  app = await appWith({ transactionThrows: true });
  try {
    const res = await app.inject({ method: "POST", url: revokeUrl, headers, payload: revokeBody });
    assertCoded(res, 503, "recovery_unconfirmed");
    assert.equal(res.json().retryable, true);
  } finally {
    await app.close();
  }
});

test("POST create: 403, 400, 404 and 500 carry codes", async () => {
  const url = "/api/billing/admin/subscriptions/create";
  const headers = { authorization: `Bearer ${operator}`, "x-step-up-token": "t" };
  let app = await appWith({ tenantRows: [] });
  try {
    assertCoded(
      await app.inject({ method: "POST", url, headers: { ...headers, authorization: `Bearer ${parent}` }, payload: { tenantId: T, plan: "enterprise" } }),
      403,
      "Only platform admins may provision subscriptions",
      "platform_admin_required",
    );
    assertCoded(await app.inject({ method: "POST", url, headers, payload: { tenantId: "  ", plan: "enterprise" } }), 400, "missing_fields");
    // invalid_duration and invalid_seat_limit are backstops: the body schema
    // (integer, 1..3650 / >= 1) refuses those inputs first with Fastify's own
    // coded 400 (FST_ERR_VALIDATION).
    const invalid = await app.inject({ method: "POST", url, headers, payload: { tenantId: T, plan: "enterprise", durationDays: 0.5 } });
    assert.equal(invalid.statusCode, 400);
    assert.equal(typeof invalid.json().code, "string");
    assertCoded(await app.inject({ method: "POST", url, headers, payload: { tenantId: T, plan: "enterprise" } }), 404, "tenant_not_found");
  } finally {
    await app.close();
  }
  app = await appWith({ tenantRows: [{ id: T }], transactionThrows: true });
  try {
    assertCoded(await app.inject({ method: "POST", url, headers, payload: { tenantId: T, plan: "enterprise" } }), 500, "provisioning_failed");
  } finally {
    await app.close();
  }
});
