/**
 * family-svc's global rate limit counts VERIFIED principals, not the web pod.
 *
 * Every product call arrives through the web BFF, so every request's socket
 * address is a web pod (staging runs one). With the plugin's default key the
 * whole user base behind that pod shared one 120/min bucket per replica, and
 * Mobile E2E #588/#595 lost their therapist caseload reads to it. These tests
 * reproduce that topology with Fastify's inject (every request from the same
 * socket address, like the BFF) and pin the fix in src/lib/rate-limit.ts:
 *
 *   1. the old default key: two different signed-in users exhaust ONE bucket;
 *   2. the verified-principal key: users and tenants are isolated;
 *   3. spoofing: nothing that merely CLAIMS an identity (forged, expired or
 *      non-access token, x-aivo-user, x-fixture-auth, x-forwarded-for) gets
 *      a bucket of its own: it is counted by socket address, together;
 *   4. the 429 still carries the limiter contract the fixture controller's
 *      retry policy relies on (Retry-After, x-ratelimit-remaining 0, the
 *      plugin's own body).
 *
 * No database: the limiter runs in onRequest, before any handler.
 */
import { test, before } from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import Fastify from "fastify";
import rateLimit from "@fastify/rate-limit";
import { initKeys, signJWT } from "@aivo/security";
import { familyRateLimitOptions, RATE_LIMIT_MAX } from "../src/lib/rate-limit.js";

const TENANT_A = randomUUID();
const TENANT_B = randomUUID();
const USER_A = randomUUID();
const USER_B = randomUUID();
let tokenA = "";
let tokenB = "";
let tokenASameSubOtherTenant = "";

before(async () => {
  await initKeys();
  tokenA = await signJWT({ sub: USER_A, tenantId: TENANT_A, role: "THERAPIST" }, "10m");
  tokenB = await signJWT({ sub: USER_B, tenantId: TENANT_A, role: "PARENT" }, "10m");
  tokenASameSubOtherTenant = await signJWT({ sub: USER_A, tenantId: TENANT_B, role: "THERAPIST" }, "10m");
});

async function appWith(options: Parameters<typeof rateLimit>[1]) {
  const app = Fastify({ logger: false });
  await app.register(rateLimit, options);
  app.get("/api/family/therapist/caseload", async () => []);
  await app.ready();
  return app;
}

const bearer = (t: string) => ({ authorization: `Bearer ${t}` });
async function burn(app: Awaited<ReturnType<typeof appWith>>, headers: Record<string, string>, n: number) {
  const statuses: number[] = [];
  for (let i = 0; i < n; i++) {
    statuses.push((await app.inject({ method: "GET", url: "/api/family/therapist/caseload", headers })).statusCode);
  }
  return statuses;
}

test("the OLD default key reproduces #595's topology: two signed-in users behind one web pod share one bucket", async () => {
  const app = await appWith({ max: RATE_LIMIT_MAX, timeWindow: "1 minute" });
  try {
    const a = await burn(app, bearer(tokenA), RATE_LIMIT_MAX);
    assert.ok(a.every((s) => s === 200));
    const b = await app.inject({ method: "GET", url: "/api/family/therapist/caseload", headers: bearer(tokenB) });
    assert.equal(b.statusCode, 429, "user B is refused because user A used the pod's budget");
  } finally {
    await app.close();
  }
});

test("the verified-principal key isolates users behind the same socket address", async () => {
  const app = await appWith(familyRateLimitOptions());
  try {
    const a = await burn(app, bearer(tokenA), RATE_LIMIT_MAX + 1);
    assert.equal(a.filter((s) => s === 200).length, RATE_LIMIT_MAX);
    assert.equal(a.at(-1), 429, "a principal still has its own 120/min ceiling");
    const b = await app.inject({ method: "GET", url: "/api/family/therapist/caseload", headers: bearer(tokenB) });
    assert.equal(b.statusCode, 200, "user B keeps a full budget");
    const aOtherTenant = await app.inject({ method: "GET", url: "/api/family/therapist/caseload", headers: bearer(tokenASameSubOtherTenant) });
    assert.equal(aOtherTenant.statusCode, 200, "the same user id in another tenant is another bucket");
    const anon = await app.inject({ method: "GET", url: "/api/family/therapist/caseload" });
    assert.equal(anon.statusCode, 200, "unauthenticated traffic is counted separately, by socket address");
  } finally {
    await app.close();
  }
});

test("spoofing: forged, expired or non-access tokens and identity-claiming headers all share the ONE socket-address bucket", async () => {
  const app = await appWith(familyRateLimitOptions());
  try {
    const [h, p] = tokenA.split(".");
    const forged = `${h}.${p}.${"A".repeat(40)}`; // A's claims, a signature that does not verify
    const unsigned = `${Buffer.from(JSON.stringify({ alg: "none" })).toString("base64url")}.${Buffer.from(JSON.stringify({ sub: USER_B, tenantId: TENANT_B })).toString("base64url")}.`;
    const expired = await (signJWT as (p: object, e: unknown) => Promise<string>)(
      { sub: randomUUID(), tenantId: TENANT_A, role: "PARENT" },
      Math.floor(Date.now() / 1000) - 60,
    );
    const stepUp = await signJWT({ sub: randomUUID(), tenantId: TENANT_A, role: "PARENT", purpose: "step-up" }, "10m");
    const spoofs: Array<Record<string, string>> = [
      bearer(forged),
      bearer(unsigned),
      bearer(expired),
      bearer(stepUp),
      { "x-aivo-user": randomUUID() },
      { "x-fixture-auth": "anything" },
      { "x-forwarded-for": "203.0.113.7" },
      { "x-forwarded-for": "198.51.100.9", "x-real-ip": "198.51.100.9", "cf-connecting-ip": "198.51.100.9" },
    ];
    const statuses: number[] = [];
    for (let i = 0; i < RATE_LIMIT_MAX; i++) {
      statuses.push((await app.inject({ method: "GET", url: "/api/family/therapist/caseload", headers: spoofs[i % spoofs.length] })).statusCode);
    }
    assert.ok(statuses.every((s) => s === 200));
    for (const headers of spoofs) {
      const res = await app.inject({ method: "GET", url: "/api/family/therapist/caseload", headers });
      assert.equal(res.statusCode, 429, `${JSON.stringify(Object.keys(headers))} did not get a fresh bucket`);
    }
    const real = await app.inject({ method: "GET", url: "/api/family/therapist/caseload", headers: bearer(tokenA) });
    assert.equal(real.statusCode, 200, "the spoofs never spent a real principal's budget");
  } finally {
    await app.close();
  }
});

test("the 429 keeps the pre-handler limiter contract the fixture controller replays on", async () => {
  const app = await appWith(familyRateLimitOptions());
  try {
    await burn(app, bearer(tokenA), RATE_LIMIT_MAX);
    const res = await app.inject({ method: "GET", url: "/api/family/therapist/caseload", headers: bearer(tokenA) });
    assert.equal(res.statusCode, 429);
    assert.match(String(res.headers["retry-after"]), /^\d+$/);
    assert.ok(Number(res.headers["retry-after"]) <= 60, "at most one window");
    assert.equal(res.headers["x-ratelimit-limit"], String(RATE_LIMIT_MAX));
    assert.equal(res.headers["x-ratelimit-remaining"], "0");
    const body = res.json();
    assert.equal(body.statusCode, 429);
    assert.equal(body.error, "Too Many Requests");
    assert.match(body.message, /^Rate limit exceeded, retry in /);
  } finally {
    await app.close();
  }
});

test("a route with a declared 429 response schema still answers the limiter's full body — the signature the fixture controller replays on", async () => {
  // Fastify serializes the limiter's error through the route's 429 schema. A
  // schema naming only `error` reduced the body to {"error":"Too Many
  // Requests"}, so the controller's pre-handler check could never match on
  // routes like DELETE /api/learners/:id/team/members/:memberId.
  const { rateLimitedResponse } = await import("../src/routes/schemas.js");
  const { isPreHandlerLimiterRejection } = await import("../../../scripts/ops/http-retry-policy.mts");
  const app = Fastify({ logger: false });
  await app.register(rateLimit, familyRateLimitOptions());
  app.delete(
    "/api/learners/:learnerId/team/members/:memberId",
    { schema: { response: { 200: { type: "object", additionalProperties: true }, 429: rateLimitedResponse } } },
    async () => ({ status: "removed" }),
  );
  await app.ready();
  try {
    let res;
    for (let i = 0; i <= RATE_LIMIT_MAX; i++) {
      res = await app.inject({ method: "DELETE", url: `/api/learners/${randomUUID()}/team/members/${randomUUID()}`, headers: bearer(tokenA) });
    }
    assert.equal(res!.statusCode, 429);
    const body = res!.json();
    assert.equal(body.statusCode, 429);
    assert.match(body.message, /^Rate limit exceeded, retry in /);
    const asFetch = new Response(res!.body, { status: 429, headers: res!.headers as Record<string, string> });
    assert.equal(await isPreHandlerLimiterRejection(asFetch), true, "the controller recognises a real pre-handler 429 on a schema'd route");
  } finally {
    await app.close();
  }
});

test("every family route's 429 uses the 429-only schema; errorResponse (which also covers 5xx) still names only `error`", async () => {
  const { readFileSync } = await import("node:fs");
  const { fileURLToPath } = await import("node:url");
  for (const rel of ["../src/routes/schemas.ts", "../src/routes/learner-team.ts", "../src/routes/holiday-plans.ts"]) {
    const src = readFileSync(fileURLToPath(new URL(rel, import.meta.url)), "utf8");
    assert.doesNotMatch(src, /429:\s*errorResponse/, `${rel}: a 429 must not be serialized through errorResponse`);
    const at = src.indexOf("const errorResponse = {");
    const block = src.slice(at, src.indexOf("} as const;", at));
    assert.doesNotMatch(block, /message:/, `${rel}: errorResponse must keep stripping error messages (it covers 5xx too)`);
  }
});

test("a 500 on a route whose schema maps 500 to errorResponse still leaks no internal error message", async () => {
  const { errorResponse } = await import("../src/routes/schemas.js");
  const app = Fastify({ logger: false });
  app.get("/boom", { schema: { response: { 200: { type: "object" }, 500: errorResponse } } }, async () => {
    throw new Error("relation \"secret_internal_table\" does not exist");
  });
  await app.ready();
  try {
    const res = await app.inject({ method: "GET", url: "/boom" });
    assert.equal(res.statusCode, 500);
    assert.ok(!res.body.includes("secret_internal_table"), res.body);
  } finally {
    await app.close();
  }
});
