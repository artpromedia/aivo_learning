/**
 * BE-01 — District learner instant login must verify that Clever, ClassLink
 * or Google authenticated the student for THIS district before a roster
 * match can mint a learner session.
 *
 * All identities, tenants and keys below are synthetic.
 */
import { describe, it, beforeEach, before, after } from "node:test";
import assert from "node:assert/strict";
import Fastify from "fastify";
import cookie from "@fastify/cookie";
import * as jose from "jose";
import { districtSettings, learners, sessions, users } from "@aivo/db";
import {
  _resetInstantSsoReplayCacheForTests,
  resolveInstantProviderConfig,
  verifyLearnerProviderIdentity,
  type InstantProvider,
} from "../src/services/learner-instant-sso-verify.js";
import { resolveRosteredLearnerForSso } from "../src/services/learner-sso.js";
import { _setInstantSsoJwksForTests, registerLearnerSsoRoutes } from "../src/routes/learner-sso.js";

const TENANT = "33333333-3333-4333-8333-333333333333";
const OTHER_TENANT = "44444444-4444-4444-8444-444444444444";

const CLEVER_ISS = "https://idp.synthetic-clever.test";
const CLASSLINK_ISS = "https://idp.synthetic-classlink.test";

const SSO_CONFIG = {
  learnerInstant: {
    google: { enabled: true, clientId: "google-client-district-a", hostedDomains: ["district-a.test"] },
    clever: {
      enabled: true,
      clientId: "clever-client-district-a",
      issuer: CLEVER_ISS,
      jwksUri: "https://idp.synthetic-clever.test/jwks",
      districtClaim: "district",
      districtValues: ["clever-district-a"],
    },
    classlink: {
      enabled: true,
      clientId: "classlink-client-district-a",
      issuer: CLASSLINK_ISS,
      jwksUri: "https://idp.synthetic-classlink.test/jwks",
      districtClaim: "tenant.id",
      districtValues: ["cl-tenant-a"],
    },
  },
};

let privateKey: CryptoKey;
let jwks: jose.JWTVerifyGetKey;
let attackerKey: CryptoKey;

before(async () => {
  const pair = await jose.generateKeyPair("RS256");
  privateKey = pair.privateKey as CryptoKey;
  const jwk = await jose.exportJWK(pair.publicKey);
  jwk.kid = "synthetic-kid";
  jwk.alg = "RS256";
  jwks = jose.createLocalJWKSet({ keys: [jwk] });
  attackerKey = (await jose.generateKeyPair("RS256")).privateKey as CryptoKey;
});

const NOW = Math.floor(Date.now() / 1000);

async function token(
  claims: Record<string, unknown>,
  opts: { iss: string; aud: string; iat?: number; exp?: number; key?: CryptoKey },
) {
  return new jose.SignJWT(claims)
    .setProtectedHeader({ alg: "RS256", kid: "synthetic-kid" })
    .setIssuer(opts.iss)
    .setAudience(opts.aud)
    .setIssuedAt(opts.iat ?? NOW - 10)
    .setExpirationTime(opts.exp ?? NOW + 600)
    .sign(opts.key ?? privateKey);
}

function cfg(provider: InstantProvider) {
  const r = resolveInstantProviderConfig(SSO_CONFIG, provider);
  assert.equal(r.ok, true);
  return (r as any).config;
}

const VALID: Record<InstantProvider, () => Promise<string>> = {
  google: () =>
    token(
      { sub: "g-sub-1", email: "Student.One@district-a.test", email_verified: true, hd: "district-a.test" },
      { iss: "https://accounts.google.com", aud: "google-client-district-a" },
    ),
  clever: () =>
    token({ sub: "clever-user-1", district: "clever-district-a" }, { iss: CLEVER_ISS, aud: "clever-client-district-a" }),
  classlink: () =>
    token(
      { sub: "cl-user-1", email: "s1@district-a.test", email_verified: true, tenant: { id: "cl-tenant-a" } },
      { iss: CLASSLINK_ISS, aud: "classlink-client-district-a" },
    ),
};

describe("BE-01 provider configuration fails closed", () => {
  it("refuses disabled, unconfigured and district-unbound providers", () => {
    assert.equal(resolveInstantProviderConfig({}, "google").ok, false);
    assert.equal(resolveInstantProviderConfig(null, "clever").ok, false);
    assert.equal(
      resolveInstantProviderConfig({ learnerInstant: { google: { enabled: false, clientId: "x", hostedDomains: ["a"] } } }, "google").ok,
      false,
    );
    // Google without hosted-domain binding.
    const g = resolveInstantProviderConfig({ learnerInstant: { google: { enabled: true, clientId: "x" } } }, "google");
    assert.deepEqual(g, { ok: false, code: "provider_not_configured", reason: "district_binding_missing" });
    // Clever without explicit issuer/JWKS.
    const c = resolveInstantProviderConfig(
      { learnerInstant: { clever: { enabled: true, clientId: "x", districtClaim: "district", districtValues: ["d"] } } },
      "clever",
    );
    assert.deepEqual(c, { ok: false, code: "provider_not_configured", reason: "issuer_or_jwks_missing" });
    // ClassLink without district claim.
    const cl = resolveInstantProviderConfig(
      { learnerInstant: { classlink: { enabled: true, clientId: "x", issuer: "i", jwksUri: "https://j.test" } } },
      "classlink",
    );
    assert.deepEqual(cl, { ok: false, code: "provider_not_configured", reason: "district_binding_missing" });
  });
});

describe("BE-01 provider identity verification", () => {
  beforeEach(() => _resetInstantSsoReplayCacheForTests());

  for (const provider of ["google", "clever", "classlink"] as InstantProvider[]) {
    it(`${provider}: admits a valid district-bound token and returns only verified claims`, async () => {
      const r = await verifyLearnerProviderIdentity(await VALID[provider](), cfg(provider), { jwks, nowSec: NOW });
      assert.equal(r.ok, true, JSON.stringify(r));
      if (r.ok) {
        assert.ok(r.identity.subject.length > 0);
        assert.equal(r.identity.provider, provider);
      }
    });

    it(`${provider}: refuses a missing proof`, async () => {
      for (const missing of [undefined, null, "", "not-a-jwt"]) {
        const r = await verifyLearnerProviderIdentity(missing, cfg(provider), { jwks, nowSec: NOW });
        assert.deepEqual(r.ok ? "ok" : r.code, "identity_proof_required");
      }
    });

    it(`${provider}: refuses a token signed by another key`, async () => {
      const valid = await VALID[provider]();
      const header = jose.decodeProtectedHeader(valid);
      const claims = jose.decodeJwt(valid);
      const forged = await new jose.SignJWT(claims as jose.JWTPayload).setProtectedHeader(header as any).sign(attackerKey);
      const r = await verifyLearnerProviderIdentity(forged, cfg(provider), { jwks, nowSec: NOW });
      assert.equal(r.ok ? "ok" : r.code, "identity_proof_invalid");
    });

    it(`${provider}: refuses replay of an accepted token`, async () => {
      const t = await VALID[provider]();
      assert.equal((await verifyLearnerProviderIdentity(t, cfg(provider), { jwks, nowSec: NOW })).ok, true);
      const again = await verifyLearnerProviderIdentity(t, cfg(provider), { jwks, nowSec: NOW });
      assert.equal(again.ok ? "ok" : again.code, "identity_proof_replayed");
    });
  }

  it("refuses a token issued to another district's client (audience)", async () => {
    const t = await token(
      { sub: "g-sub-1", email: "x@district-a.test", email_verified: true, hd: "district-a.test" },
      { iss: "https://accounts.google.com", aud: "google-client-district-b" },
    );
    const r = await verifyLearnerProviderIdentity(t, cfg("google"), { jwks, nowSec: NOW });
    assert.equal(r.ok ? "ok" : r.code, "identity_proof_invalid");
  });

  it("refuses a Google account from another Workspace domain (wrong district)", async () => {
    const t = await token(
      { sub: "g-sub-2", email: "x@district-b.test", email_verified: true, hd: "district-b.test" },
      { iss: "https://accounts.google.com", aud: "google-client-district-a" },
    );
    const r = await verifyLearnerProviderIdentity(t, cfg("google"), { jwks, nowSec: NOW });
    assert.equal(r.ok ? "ok" : r.code, "district_mismatch");
    // Consumer account without hd claim.
    const consumer = await token(
      { sub: "g-sub-3", email: "x@gmail.test", email_verified: true },
      { iss: "https://accounts.google.com", aud: "google-client-district-a" },
    );
    const r2 = await verifyLearnerProviderIdentity(consumer, cfg("google"), { jwks, nowSec: NOW });
    assert.equal(r2.ok ? "ok" : r2.code, "district_mismatch");
  });

  it("refuses a Clever / ClassLink token for another district", async () => {
    const clever = await token({ sub: "c-2", district: "clever-district-b" }, { iss: CLEVER_ISS, aud: "clever-client-district-a" });
    const r = await verifyLearnerProviderIdentity(clever, cfg("clever"), { jwks, nowSec: NOW });
    assert.equal(r.ok ? "ok" : r.code, "district_mismatch");
    const cl = await token({ sub: "cl-2", tenant: { id: "cl-tenant-b" } }, { iss: CLASSLINK_ISS, aud: "classlink-client-district-a" });
    const r2 = await verifyLearnerProviderIdentity(cl, cfg("classlink"), { jwks, nowSec: NOW });
    assert.equal(r2.ok ? "ok" : r2.code, "district_mismatch");
  });

  it("refuses wrong issuer, expired and stale tokens", async () => {
    const wrongIss = await token({ sub: "c-1", district: "clever-district-a" }, { iss: CLASSLINK_ISS, aud: "clever-client-district-a" });
    const expired = await token({ sub: "c-1", district: "clever-district-a" }, {
      iss: CLEVER_ISS,
      aud: "clever-client-district-a",
      iat: NOW - 4000,
      exp: NOW - 100,
    });
    const stale = await token({ sub: "c-1", district: "clever-district-a" }, {
      iss: CLEVER_ISS,
      aud: "clever-client-district-a",
      iat: NOW - 3600,
      exp: NOW + 3600,
    });
    for (const t of [wrongIss, expired, stale]) {
      const r = await verifyLearnerProviderIdentity(t, cfg("clever"), { jwks, nowSec: NOW });
      assert.equal(r.ok ? "ok" : r.code, "identity_proof_invalid");
    }
  });

  it("does not use an email the provider has not marked verified", async () => {
    const t = await token(
      { sub: "g-sub-9", email: "victim@district-a.test", email_verified: false, hd: "district-a.test" },
      { iss: "https://accounts.google.com", aud: "google-client-district-a" },
    );
    const r = await verifyLearnerProviderIdentity(t, cfg("google"), { jwks, nowSec: NOW });
    assert.equal(r.ok, true);
    if (r.ok) assert.equal(r.identity.email, null);
  });
});

describe("BE-01 roster resolution", () => {
  function rosterDb(rowsByCall: any[][]) {
    let idx = 0;
    return {
      select() {
        return { from: () => ({ where: () => ({ limit: () => Promise.resolve(rowsByCall[idx++] ?? []) }) }) };
      },
    };
  }

  it("refuses when the verified email and subject resolve to different learners", async () => {
    const db = rosterDb([
      [
        { id: "u-email", tenantId: TENANT, role: "LEARNER", isActive: true },
        { id: "u-sub", tenantId: TENANT, role: "LEARNER", isActive: true },
      ],
    ]);
    const r = await resolveRosteredLearnerForSso(db, { tenantId: TENANT, email: "a@district-a.test", externalId: "sub", provider: "google" });
    assert.equal(r.matched ? "matched" : r.code, "learner_identity_ambiguous");
  });

  it("refuses an inactive enrollment (released learner profile)", async () => {
    const db = rosterDb([[{ id: "u-1", tenantId: TENANT, role: "LEARNER", isActive: true }], []]);
    const r = await resolveRosteredLearnerForSso(db, { tenantId: TENANT, externalId: "clever-user-1", provider: "clever" });
    assert.equal(r.matched ? "matched" : r.code, "learner_not_rostered");
  });
});

/* ----------------------------- Route contract ----------------------------- */

interface RouteState {
  settingsByTenant: Record<string, unknown>;
  userRows: any[];
  learnerRows: any[];
  sessionInserts: any[];
}

function routeDb(state: RouteState) {
  return {
    select(_fields?: unknown) {
      const q: any = {
        _table: null as unknown,
        _tenant: null as string | null,
        from(t: unknown) {
          q._table = t;
          return q;
        },
        where() {
          return q;
        },
        limit() {
          if (q._table === districtSettings) {
            // Test seam: the route always queries the request tenant.
            const cfgRow = state.settingsByTenant[currentTenant];
            return Promise.resolve(cfgRow ? [{ ssoConfig: cfgRow }] : []);
          }
          if (q._table === users) return Promise.resolve(state.userRows);
          if (q._table === learners) return Promise.resolve(state.learnerRows);
          return Promise.resolve([]);
        },
      };
      return q;
    },
    update() {
      return { set: () => ({ where: async () => undefined }) };
    },
    insert(table: unknown) {
      return {
        values: async (v: any) => {
          if (table === sessions) state.sessionInserts.push(v);
          return undefined;
        },
      };
    },
    async transaction(fn: any) {
      const tx = {
        execute: async () => ({ rows: [] }),
        insert: () => ({ values: () => ({ returning: async () => [{}] }) }),
      };
      return fn(tx);
    },
  };
}

let currentTenant = TENANT;

async function buildApp(state: RouteState) {
  const app = Fastify();
  await app.register(cookie);
  app.decorate("db", routeDb(state));
  await registerLearnerSsoRoutes(app);
  await app.ready();
  return app;
}

describe("BE-01 instant-login route", () => {
  const savedEnv = { ...process.env };
  before(() => {
    process.env.JWT_SECRET = process.env.JWT_SECRET || "synthetic-test-jwt-secret-at-least-32-characters";
    _setInstantSsoJwksForTests(jwks);
  });
  after(() => {
    _setInstantSsoJwksForTests(undefined);
    process.env = savedEnv;
  });
  beforeEach(() => {
    _resetInstantSsoReplayCacheForTests();
    currentTenant = TENANT;
  });

  function state(): RouteState {
    return {
      settingsByTenant: { [TENANT]: SSO_CONFIG },
      userRows: [{ id: "u-1", tenantId: TENANT, role: "LEARNER", isActive: true, name: "Synthetic Student" }],
      learnerRows: [{ id: "l-1", userId: "u-1", tenantId: TENANT, name: "Synthetic Student", gradeLevel: 4 }],
      sessionInserts: [],
    };
  }

  it("never mints a session from body email/externalId without a provider token", async () => {
    const s = state();
    const app = await buildApp(s);
    const res = await app.inject({
      method: "POST",
      url: "/api/sso/instant/clever/login",
      payload: { tenantId: TENANT, email: "student@district-a.test", externalId: "clever-user-1" },
    });
    assert.equal(res.statusCode, 400);
    assert.equal(res.json().error, "identity_proof_required");
    assert.equal(s.sessionInserts.length, 0);
    await app.close();
  });

  it("refuses a district whose provider is not configured", async () => {
    const s = state();
    currentTenant = OTHER_TENANT;
    const app = await buildApp(s);
    const res = await app.inject({
      method: "POST",
      url: "/api/sso/instant/google/login",
      payload: { tenantId: OTHER_TENANT, idToken: await VALID.google() },
    });
    assert.equal(res.statusCode, 403);
    assert.equal(res.json().error, "provider_not_configured");
    assert.equal(s.sessionInserts.length, 0);
    await app.close();
  });

  it("refuses an inactive roster account even with a valid token", async () => {
    const s = state();
    s.userRows = [{ id: "u-1", tenantId: TENANT, role: "LEARNER", isActive: false }];
    const app = await buildApp(s);
    const res = await app.inject({
      method: "POST",
      url: "/api/sso/instant/clever/login",
      payload: { tenantId: TENANT, idToken: await VALID.clever() },
    });
    assert.equal(res.statusCode, 403);
    assert.equal(res.json().error, "learner_deactivated");
    assert.equal(s.sessionInserts.length, 0);
    await app.close();
  });

  for (const provider of ["google", "clever", "classlink"] as InstantProvider[]) {
    it(`${provider}: admits the correct synthetic student with a verified token`, async () => {
      const s = state();
      const app = await buildApp(s);
      const res = await app.inject({
        method: "POST",
        url: `/api/sso/instant/${provider}/login`,
        payload: { tenantId: TENANT, idToken: await VALID[provider](), email: "ignored@elsewhere.test" },
      });
      assert.equal(res.statusCode, 200, res.body);
      const body = res.json();
      assert.equal(body.learner.id, "l-1");
      assert.equal(body.learner.role, "LEARNER");
      assert.equal(s.sessionInserts.length, 1);
      await app.close();
    });
  }
});
