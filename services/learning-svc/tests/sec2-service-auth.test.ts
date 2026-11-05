/**
 * SEC-2: service-to-service identity and tenant in learning-svc.
 *
 *   - a signed service token (x-aivo-service-token) authenticates the caller
 *     and its verified tenant claim is the delegated tenant the learner gate
 *     checks; a disagreeing x-tenant-id is refused at the hook;
 *   - the legacy shared secret keeps working in accept mode, with its stated
 *     tenant logged as `service_tenant_header_unverified`, and is refused in
 *     enforce mode;
 *   - a user bearer's tenant is the JWT claim, never x-tenant-id.
 */
process.env.NODE_ENV = "test";
process.env.INTERNAL_SERVICE_TOKEN = "learning-sec2-legacy-secret";

import { describe, it, before, after, afterEach } from "node:test";
import assert from "node:assert/strict";
import { Writable } from "node:stream";
import Fastify, { type FastifyInstance } from "fastify";
import { generateServiceKeyPair, signServiceToken, signJWT } from "@aivo/security";

const LEGACY = "learning-sec2-legacy-secret";
const T1 = "11111111-1111-4111-8111-111111111111";
const T2 = "22222222-2222-4222-8222-222222222222";
const LEARNER = "44444444-4444-4444-8444-444444444444";
const USER = "33333333-3333-4333-8333-333333333333";
const tutor = generateServiceKeyPair();
process.env.SERVICE_PUBLIC_KEYS_JSON = JSON.stringify({ "tutor-svc": tutor.publicKeyPem });

/** The learner row lives in T1; the service gate reads only its tenant. */
const fakeDb = {
  select: () => ({ from: () => ({ where: async () => [{ tenantId: T1 }] }) }),
};

let app: FastifyInstance;
const logLines: Array<Record<string, unknown>> = [];

function signed(tenantId?: string): string {
  return signServiceToken({ caller: "tutor-svc", audience: "learning-svc", tenantId, privateKeyPem: tutor.privateKeyPem });
}

before(async () => {
  const { registerAuthHook, checkLearnerAccess, resolveTenantId } = await import("../src/lib/tenant.js");
  const { callerOf } = await import("../src/lib/learning-experience.js");
  const stream = new Writable({
    write(chunk, _enc, cb) {
      for (const line of String(chunk).split("\n").filter(Boolean)) logLines.push(JSON.parse(line));
      cb();
    },
  });
  app = Fastify({ logger: { level: "warn", stream } });
  registerAuthHook(app);
  app.get<{ Params: { learnerId: string } }>("/api/learning/sec2-probe/:learnerId", async (req) => ({
    auth: req.auth,
    caller: callerOf(req),
    tenant: await resolveTenantId(req, fakeDb),
    access: await checkLearnerAccess(req, fakeDb, req.params.learnerId),
  }));
  await app.ready();
});

after(async () => {
  await app.close();
});

afterEach(() => {
  delete process.env.AIVO_SERVICE_AUTH_MODE;
  logLines.length = 0;
});

const probe = (headers: Record<string, string>) =>
  app.inject({ method: "GET", url: `/api/learning/sec2-probe/${LEARNER}`, headers });

describe("learning-svc signed service tokens", () => {
  it("a signed caller acts in its verified tenant", async () => {
    const res = await probe({ "x-aivo-service-token": signed(T1) });
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json();
    assert.equal(body.auth.tenantVerified, true);
    assert.equal(body.auth.serviceName, "tutor-svc");
    assert.equal(body.caller.tenantId, T1);
    assert.equal(body.caller.serviceName, "tutor-svc");
    assert.equal(body.access.ok, true);
    assert.equal(body.access.access.relationship, "service");
  });

  it("a signed tenant claim outside the learner's tenant is denied", async () => {
    const res = await probe({ "x-aivo-service-token": signed(T2) });
    assert.equal(res.statusCode, 200, res.body);
    assert.deepEqual(res.json().access, { ok: false, status: 404 });
  });

  it("an x-tenant-id that disagrees with the signed tenant is refused, even with the legacy secret", async () => {
    const res = await probe({
      "x-aivo-service-token": signed(T2),
      "x-service-token": LEGACY,
      "x-internal-service": "tutor-svc",
      "x-tenant-id": T1,
    });
    assert.equal(res.statusCode, 401, res.body);
  });
});

describe("learning-svc legacy service secret (rollout)", () => {
  it("accept mode: accepted, the stated tenant is logged as unverified", async () => {
    const res = await probe({ "x-service-token": LEGACY, "x-internal-service": "tutor-svc", "x-tenant-id": T1 });
    assert.equal(res.statusCode, 200, res.body);
    assert.equal(res.json().access.ok, true);
    const warn = logLines.find((l) => l.event === "service_tenant_header_unverified");
    assert.ok(warn, "expected a service_tenant_header_unverified warning");
    assert.equal(warn.tenantId, T1);
  });

  it("key distribution: a caller whose key is not published here yet is decided by the legacy secret (accept only)", async () => {
    const published = process.env.SERVICE_PUBLIC_KEYS_JSON;
    process.env.SERVICE_PUBLIC_KEYS_JSON = ""; // the empty placeholder the rollout ships
    try {
      const headers = {
        "x-aivo-service-token": signed(T1),
        "x-service-token": LEGACY,
        "x-internal-service": "tutor-svc",
        "x-tenant-id": T1,
      };
      const res = await probe(headers);
      assert.equal(res.statusCode, 200, res.body);
      assert.equal(res.json().access.ok, true);
      assert.notEqual(res.json().auth.tenantVerified, true, "an unverifiable token vouches for nothing");
      assert.ok(logLines.some((l) => l.event === "service_token_unverifiable"), "the gap is logged");
      const { "x-service-token": _legacy, ...signedOnly } = headers;
      assert.equal((await probe(signedOnly)).statusCode, 401, "no legacy secret: refused");
      process.env.AIVO_SERVICE_AUTH_MODE = "enforce";
      assert.equal((await probe(headers)).statusCode, 401, "enforce never falls back");
    } finally {
      process.env.SERVICE_PUBLIC_KEYS_JSON = published;
    }
  });

  it("enforce mode: the legacy secret is refused, a signed token still works", async () => {
    process.env.AIVO_SERVICE_AUTH_MODE = "enforce";
    const legacy = await probe({ "x-service-token": LEGACY, "x-internal-service": "tutor-svc", "x-tenant-id": T1 });
    assert.equal(legacy.statusCode, 401, legacy.body);
    const ok = await probe({ "x-aivo-service-token": signed(T1) });
    assert.equal(ok.statusCode, 200, ok.body);
    assert.equal(ok.json().access.ok, true);
  });
});

describe("learning-svc bearer audience", () => {
  it("refuses a bearer minted for another audience and accepts its own", async () => {
    const foreign = await signJWT({ sub: USER, role: "PARENT", tenantId: T2, aud: ["aivo:web", "aivo:tutor-svc"] });
    assert.equal((await probe({ authorization: `Bearer ${foreign}` })).statusCode, 401);
    const own = await signJWT({ sub: USER, role: "PARENT", tenantId: T2, aud: ["aivo:web", "aivo:learning-svc"] });
    const res = await probe({ authorization: `Bearer ${own}` });
    assert.equal(res.statusCode, 200, res.body);
    assert.equal(res.json().auth.sub, USER);
  });
});

describe("learning-svc user bearer tenant", () => {
  it("ignores a spoofed x-tenant-id (and a service credential) when a user bearer is present", async () => {
    const bearer = await signJWT({ sub: USER, role: "PARENT", tenantId: T2 });
    const res = await probe({
      authorization: `Bearer ${bearer}`,
      "x-aivo-service-token": signed(T1),
      "x-service-token": LEGACY,
      "x-internal-service": "tutor-svc",
      "x-tenant-id": T1,
    });
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json();
    assert.equal(body.auth.sub, USER);
    assert.equal(body.caller.isService, false);
    assert.equal(body.caller.tenantId, T2);
    assert.equal(body.tenant, T2);
  });
});
