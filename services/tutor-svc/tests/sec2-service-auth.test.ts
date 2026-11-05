/**
 * SEC-2: service-to-service identity and tenant in tutor-svc.
 *
 *   - a signed service token (x-aivo-service-token) authenticates the caller,
 *     and the tenant is its verified claim: a disagreeing x-tenant-id is
 *     refused, even when the legacy secret rides along;
 *   - the legacy shared secret still works in accept mode, but its
 *     caller-stated tenant is logged as `service_tenant_header_unverified`,
 *     and in enforce mode it is refused;
 *   - a request carrying a user bearer never has its tenant replaced by
 *     x-tenant-id, in the global hook or in the curriculum routes.
 */
process.env.NODE_ENV = "test";
process.env.INTERNAL_SERVICE_TOKEN = "tutor-sec2-legacy-secret";

import { describe, it, before, after, afterEach } from "node:test";
import assert from "node:assert/strict";
import { Writable } from "node:stream";
import Fastify, { type FastifyInstance, type FastifyRequest } from "fastify";
import { generateServiceKeyPair, signServiceToken, signJWT } from "@aivo/security";

const LEGACY = "tutor-sec2-legacy-secret";
const T1 = "11111111-1111-4111-8111-111111111111";
const T2 = "22222222-2222-4222-8222-222222222222";
const USER = "33333333-3333-4333-8333-333333333333";
const learning = generateServiceKeyPair();
const other = generateServiceKeyPair();
process.env.SERVICE_PUBLIC_KEYS_JSON = JSON.stringify({ "learning-svc": learning.publicKeyPem });

let app: FastifyInstance;
let extractCurriculumAuth: (req: FastifyRequest) => Promise<Record<string, unknown> | null>;
const logLines: Array<Record<string, unknown>> = [];

function signed(tenantId?: string, key = learning.privateKeyPem, caller = "learning-svc"): string {
  return signServiceToken({ caller, audience: "tutor-svc", tenantId, privateKeyPem: key });
}

before(async () => {
  const { registerAuthHook } = await import("../src/lib/tenant.js");
  ({ extractAuth: extractCurriculumAuth } = (await import("../src/routes/curriculum.js")) as any);
  const stream = new Writable({
    write(chunk, _enc, cb) {
      for (const line of String(chunk).split("\n").filter(Boolean)) logLines.push(JSON.parse(line));
      cb();
    },
  });
  app = Fastify({ logger: { level: "warn", stream } });
  registerAuthHook(app);
  app.get("/api/tutors/sec2-probe", async (req) => ({
    auth: req.auth,
    curriculum: await extractCurriculumAuth(req),
  }));
  // Routes under the old "/docs" and "/json" prefix bypass.
  app.get("/docs/sec2-probe", async () => ({ ok: true }));
  app.get("/json-sec2-probe", async () => ({ ok: true }));
  await app.ready();
});

after(async () => {
  await app.close();
});

afterEach(() => {
  delete process.env.AIVO_SERVICE_AUTH_MODE;
  logLines.length = 0;
});

const probe = (headers: Record<string, string>) => app.inject({ method: "GET", url: "/api/tutors/sec2-probe", headers });

describe("tutor-svc signed service tokens", () => {
  it("authenticates a signed caller and takes the tenant from the verified claim", async () => {
    const res = await probe({ "x-aivo-service-token": signed(T1), "x-internal-service": "learning-svc" });
    assert.equal(res.statusCode, 200, res.body);
    const { auth } = res.json();
    assert.equal(auth.role, "service");
    assert.equal(auth.serviceName, "learning-svc");
    assert.equal(auth.tenantId, T1);
    assert.equal(auth.tenantVerified, true);
  });

  it("refuses an x-tenant-id that disagrees with the signed tenant, even with the legacy secret alongside", async () => {
    const res = await probe({
      "x-aivo-service-token": signed(T1),
      "x-service-token": LEGACY,
      "x-internal-service": "learning-svc",
      "x-tenant-id": T2,
    });
    assert.equal(res.statusCode, 401, res.body);
  });

  it("ignores a matching x-tenant-id: the tenant is still the verified claim", async () => {
    const res = await probe({
      "x-aivo-service-token": signed(T1),
      "x-service-token": LEGACY,
      "x-internal-service": "learning-svc",
      "x-tenant-id": T1,
    });
    assert.equal(res.statusCode, 200, res.body);
    assert.equal(res.json().auth.tenantVerified, true);
    assert.equal(res.json().auth.tenantId, T1);
  });

  it("refuses a token signed with another service's key that claims to be learning-svc", async () => {
    const res = await probe({ "x-aivo-service-token": signed(T1, other.privateKeyPem), "x-service-token": LEGACY });
    assert.equal(res.statusCode, 401, res.body);
  });
});

describe("tutor-svc legacy service secret (rollout)", () => {
  it("accept mode: still accepted, the stated tenant is logged as unverified", async () => {
    const res = await probe({ "x-service-token": LEGACY, "x-internal-service": "web-bff", "x-tenant-id": T2 });
    assert.equal(res.statusCode, 200, res.body);
    assert.equal(res.json().auth.tenantId, T2);
    assert.equal(res.json().auth.tenantVerified, false);
    const warn = logLines.find((l) => l.event === "service_tenant_header_unverified");
    assert.ok(warn, "expected a service_tenant_header_unverified warning");
    assert.equal(warn.tenantId, T2);
    assert.equal(warn.service, "web-bff");
  });

  it("key distribution: a caller whose key is not published here yet is decided by the legacy secret (accept only)", async () => {
    const published = process.env.SERVICE_PUBLIC_KEYS_JSON;
    process.env.SERVICE_PUBLIC_KEYS_JSON = ""; // the empty placeholder the rollout ships
    try {
      const headers = {
        "x-aivo-service-token": signed(T1),
        "x-service-token": LEGACY,
        "x-internal-service": "learning-svc",
        "x-tenant-id": T1,
      };
      const res = await probe(headers);
      assert.equal(res.statusCode, 200, res.body);
      assert.equal(res.json().auth.tenantVerified, false, "an unverifiable token vouches for nothing");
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
    const legacy = await probe({ "x-service-token": LEGACY, "x-internal-service": "web-bff", "x-tenant-id": T2 });
    assert.equal(legacy.statusCode, 401, legacy.body);
    const ok = await probe({ "x-aivo-service-token": signed(T1) });
    assert.equal(ok.statusCode, 200, ok.body);
  });
});

describe("tutor-svc auth wall", () => {
  it("has no /docs or /json prefix bypass", async () => {
    for (const url of ["/docs/sec2-probe", "/json-sec2-probe"]) {
      const res = await app.inject({ method: "GET", url });
      assert.equal(res.statusCode, 401, `${url}: ${res.body}`);
    }
    const bearer = await signJWT({ sub: USER, role: "PARENT", tenantId: T1 });
    const authed = await app.inject({ method: "GET", url: "/docs/sec2-probe", headers: { authorization: `Bearer ${bearer}` } });
    assert.equal(authed.statusCode, 200, authed.body);
  });

  it("refuses a bearer minted for another audience (hook and curriculum routes)", async () => {
    const foreign = await signJWT({ sub: USER, role: "PARENT", tenantId: T1, aud: ["aivo:web", "aivo:family-svc"] });
    assert.equal((await probe({ authorization: `Bearer ${foreign}` })).statusCode, 401);
    const own = await signJWT({ sub: USER, role: "PARENT", tenantId: T1, aud: ["aivo:web", "aivo:tutor-svc"] });
    const res = await probe({ authorization: `Bearer ${own}` });
    assert.equal(res.statusCode, 200, res.body);
    assert.equal(res.json().curriculum.sub, USER, "the curriculum routes accept the tutor-svc audience");
  });
});

describe("tutor-svc user bearer tenant", () => {
  it("a user bearer's tenant is never overridden by x-tenant-id (hook and curriculum routes)", async () => {
    const bearer = await signJWT({ sub: USER, role: "PARENT", tenantId: T1 });
    const res = await probe({
      authorization: `Bearer ${bearer}`,
      "x-service-token": LEGACY,
      "x-internal-service": "web-bff",
      "x-tenant-id": T2,
    });
    assert.equal(res.statusCode, 200, res.body);
    const { auth, curriculum } = res.json();
    assert.equal(auth.sub, USER);
    assert.equal(auth.tenantId, T1);
    assert.equal(curriculum.sub, USER, "the curriculum routes must not swap a user for a service principal");
    assert.equal(curriculum.tenantId, T1);
  });
});
