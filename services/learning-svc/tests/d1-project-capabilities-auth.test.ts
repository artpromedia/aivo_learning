/**
 * Round 2 D1 — `GET /api/learning/projects/capabilities` requires an
 * authenticated principal, like every other learning-experience read.
 *
 * The handler now checks the caller itself (callerOf → typed 401
 * `authentication_required`), so the route no longer depends on being
 * mounted behind the global auth hook. Behind the hook (the assembled
 * server), an anonymous request is refused by the hook first, as before;
 * a signed-in person or an internal service caller still reads it.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { dbSuiteSkip } from "../src/routes/__tests__/helpers/db-gate.js";

const URL = "/api/learning/projects/capabilities";
const TENANT = "d1e10000-0000-4000-8000-000000000001";
const SUB = "d1e10000-0000-4000-8000-000000000002";

/** A db whose every read rejects: past the gate the route answers 503. */
function throwingDb(): any {
  const fail = () => Promise.reject(new Error("db down (test)"));
  const handler: ProxyHandler<any> = {
    get(_t, prop) {
      if (prop === "then") return (_res: unknown, rej: (e: unknown) => void) => rej(new Error("db down (test)"));
      if (prop === "execute" || prop === "transaction") return fail;
      return () => proxy;
    },
  };
  const proxy: any = new Proxy({}, handler);
  return proxy;
}

async function appWith(db: unknown, opts: { hook?: boolean; auth?: Record<string, unknown> } = {}) {
  const Fastify = (await import("fastify")).default;
  const { registerAuthHook } = await import("../src/lib/tenant.js");
  const { registerProjectRoutes } = await import("../src/routes/projects.js");
  const app = Fastify({ logger: false });
  if (opts.hook) registerAuthHook(app);
  if (opts.auth) {
    const auth = opts.auth;
    app.addHook("onRequest", async (req) => {
      (req as { auth?: unknown }).auth = auth;
    });
  }
  registerProjectRoutes(app, db);
  await app.ready();
  return app;
}

test("capabilities: anonymous is a typed 401 from the handler itself", async () => {
  const app = await appWith(throwingDb());
  try {
    const res = await app.inject({ method: "GET", url: URL });
    assert.equal(res.statusCode, 401);
    assert.deepEqual(res.json(), {
      error: { code: "authentication_required", message: "sign in to continue", retryable: false },
    });
  } finally {
    await app.close();
  }
});

test("capabilities: any authenticated principal passes the gate", async () => {
  for (const auth of [
    { sub: SUB, role: "PARENT", tenantId: TENANT },
    { sub: SUB, role: "LEARNER", tenantId: TENANT },
    { sub: SUB, role: "TEACHER", tenantId: TENANT },
    { sub: "service", role: "service", tenantId: "" },
  ]) {
    const app = await appWith(throwingDb(), { auth });
    try {
      const res = await app.inject({ method: "GET", url: URL });
      // Past the gate: the throwing store makes it the typed 503.
      assert.equal(res.statusCode, 503, `${auth.role}: ${res.body}`);
      assert.equal(res.json().error.code, "temporarily_unavailable");
    } finally {
      await app.close();
    }
  }
});

test("capabilities behind the global auth hook: anonymous refused, bearer and service token admitted", async () => {
  const { signJWT, initKeys } = await import("@aivo/security");
  await initKeys();
  const { expectedInternalServiceToken } = await import("../src/lib/tenant.js");
  const app = await appWith(throwingDb(), { hook: true });
  try {
    const anon = await app.inject({ method: "GET", url: URL });
    assert.equal(anon.statusCode, 401);
    const token = await signJWT({ sub: SUB, role: "PARENT", tenantId: TENANT } as never);
    const signedIn = await app.inject({ method: "GET", url: URL, headers: { authorization: `Bearer ${token}` } });
    assert.equal(signedIn.statusCode, 503, signedIn.body);
    const service = await app.inject({
      method: "GET",
      url: URL,
      headers: { "x-service-token": expectedInternalServiceToken() },
    });
    assert.equal(service.statusCode, 503, service.body);
  } finally {
    await app.close();
  }
});

test("capabilities with a real store: a signed-in caller reads the catalog", { skip: dbSuiteSkip() }, async () => {
  const { createDb, closeDb } = await import("@aivo/db");
  const db = createDb(process.env.DATABASE_URL!);
  const app = await appWith(db, { auth: { sub: SUB, role: "PARENT", tenantId: TENANT } });
  try {
    const res = await app.inject({ method: "GET", url: URL });
    assert.equal(res.statusCode, 200, res.body);
    assert.ok(Array.isArray(res.json().templates));
    assert.ok(Date.parse(res.json().readAt));
  } finally {
    await app.close();
    await closeDb(db);
  }
});
