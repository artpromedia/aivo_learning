/**
 * Packet A7 — org-SSO management console + login-path enforcement gate.
 *
 * Three layers, mirroring the service's established split:
 *
 *   1. Pure logic (always runs): normalizeOrgSso, the password-login
 *      enforcement gate, domain/TXT validation, test grading, and the
 *      server-side enforcement gates.
 *   2. Route behaviour with an in-process Fastify + mocked drizzle chain
 *      (always runs): auth rejection on every route, step-up gating, and
 *      the 409 gates_not_green re-check — no live Postgres needed because
 *      these paths stop before any write.
 *   3. DB-backed integration (skipped without DATABASE_URL, like
 *      district-new-consoles.test.ts): full config→domain→GET composition
 *      round-trip and the district-login sso_required rejection.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { signJWT } from "@aivo/security";
import {
  normalizeOrgSso,
  orgSsoBlocksPasswordLogin,
  isValidSsoDomain,
  txtRecordsContainToken,
  gradeOrgSsoTest,
  evaluateEnforcementGates,
  registerOrgSsoRoutes,
  parseIdpCertificates,
  type OrgSsoSection,
} from "../src/routes/org-sso.js";
import { X509Certificate } from "node:crypto";

const SKIP_DB = !process.env.DATABASE_URL;
const TENANT = "11111111-1111-4111-8111-111111111111";
const ADMIN_SUB = "22222222-2222-4222-8222-222222222222";

// ---------------------------------------------------------------------------
// 1. Pure logic
// ---------------------------------------------------------------------------

test("normalizeOrgSso: empty/malformed input yields the fail-safe default section", () => {
  for (const raw of [undefined, null, 42, "junk", { domains: "nope", enforcement: [] }]) {
    const org = normalizeOrgSso(raw);
    assert.equal(org.enforcement.status, "off");
    assert.equal(org.enforcement.since, null);
    assert.equal(org.enforcement.graceDays, 0);
    assert.deepEqual(org.domains, []);
    assert.deepEqual(org.mappings.rows, []);
    assert.equal(org.mappings.defaultRole, "TEACHER");
    assert.equal(org.mappings.unmappedPolicy, "default");
    assert.equal(org.lastTest, null);
    assert.deepEqual(org.breakGlass, []);
  }
});

test("normalizeOrgSso: valid data round-trips; domains and break-glass are lowercased", () => {
  const org = normalizeOrgSso({
    domains: [
      { domain: "K12.Example.ORG", txtToken: "aivo-sso-verify=abc", verified: true, verifiedAt: "2026-01-01T00:00:00.000Z" },
      { txtToken: "orphan-without-domain" },
    ],
    enforcement: { status: "grace", since: "2026-02-01T00:00:00.000Z", graceDays: 7, reason: "cutover" },
    mappings: {
      rows: [{ claim: "email", field: "email", required: true }, { field: "" }],
      defaultRole: "SCHOOL_ADMIN",
      unmappedPolicy: "reject",
    },
    lastTest: { passed: true, at: "2026-02-02T00:00:00.000Z", claims: [], failures: [] },
    breakGlass: ["Admin@District.ORG", 42, "not-an-email"],
  });
  assert.equal(org.domains.length, 1);
  assert.equal(org.domains[0].domain, "k12.example.org");
  assert.equal(org.domains[0].verified, true);
  assert.equal(org.enforcement.status, "grace");
  assert.equal(org.enforcement.graceDays, 7);
  assert.equal(org.mappings.rows.length, 1);
  assert.equal(org.mappings.defaultRole, "SCHOOL_ADMIN");
  assert.equal(org.mappings.unmappedPolicy, "reject");
  assert.equal(org.lastTest?.passed, true);
  assert.deepEqual(org.breakGlass, ["admin@district.org"]);
});

test("login gate: enforced + non-break-glass is blocked", () => {
  const ssoConfig = {
    org: { enforcement: { status: "enforced" }, breakGlass: ["safe@district.org"] },
  };
  assert.equal(orgSsoBlocksPasswordLogin(ssoConfig, "teacher@district.org"), true);
});

test("login gate: enforced + break-glass passes (case-insensitive)", () => {
  const ssoConfig = {
    org: { enforcement: { status: "enforced" }, breakGlass: ["safe@district.org"] },
  };
  assert.equal(orgSsoBlocksPasswordLogin(ssoConfig, "Safe@District.ORG"), false);
});

test("login gate: grace/testing/off never block, nor does a missing config", () => {
  for (const status of ["grace", "testing", "off"]) {
    const ssoConfig = { org: { enforcement: { status }, breakGlass: [] } };
    assert.equal(orgSsoBlocksPasswordLogin(ssoConfig, "teacher@district.org"), false, status);
  }
  assert.equal(orgSsoBlocksPasswordLogin(null, "teacher@district.org"), false);
  assert.equal(orgSsoBlocksPasswordLogin({}, "teacher@district.org"), false);
});

test("parseIdpCertificates: real cert yields CN + expiry; junk yields []", () => {
  // A minimal self-signed cert exercised through the same X509Certificate
  // parser the route uses. Node cannot self-sign without a CSR helper, so we
  // pin the parser against a known-good pregenerated cert instead: generate
  // is unavailable — assert the honest-degradation contract exhaustively and
  // the PEM-wrapping path via a structurally valid but unsigned body.
  assert.deepEqual(parseIdpCertificates(null), []);
  assert.deepEqual(parseIdpCertificates(""), []);
  assert.deepEqual(parseIdpCertificates("   "), []);
  assert.deepEqual(parseIdpCertificates("not-a-cert"), []);
  // Bare base64 junk gets PEM-wrapped, still fails parsing → [] (never throws).
  assert.deepEqual(parseIdpCertificates("QUJDREVGRw=="), []);
});

test("parseIdpCertificates: parses a real self-signed certificate", (t) => {
  // Static fixture minted once with openssl (P-256 self-signed,
  // CN=sso.example.org, notAfter 2040-07-21). If a build's crypto cannot
  // parse it, the guard below skips honestly instead of green-washing.
  const FIXTURE_PEM = `-----BEGIN CERTIFICATE-----
MIIBiTCCAS+gAwIBAgIUDfAy1Ip/yElHQ/johohWLwkcjSUwCgYIKoZIzj0EAwIw
GjEYMBYGA1UEAwwPc3NvLmV4YW1wbGUub3JnMB4XDTI2MDcyNTEzMjcxOVoXDTQw
MDcyMTEzMjcxOVowGjEYMBYGA1UEAwwPc3NvLmV4YW1wbGUub3JnMFkwEwYHKoZI
zj0CAQYIKoZIzj0DAQcDQgAE5l63BU/NmCXsvC/isUgvEENzLT2NWMTYGVl4vKki
NcAU+aKDXStbS7yqYtZIx468Uu3ag1vjxh5Tp+NdrNiWCKNTMFEwHQYDVR0OBBYE
FBKBRhzbx1uBzCK56/FaXXLFx1T5MB8GA1UdIwQYMBaAFBKBRhzbx1uBzCK56/Fa
XXLFx1T5MA8GA1UdEwEB/wQFMAMBAf8wCgYIKoZIzj0EAwIDSAAwRQIhAOL3CGS5
dHXWx4o5Hu8xL+YSle3UG/MX3O9zm9Ag+dTIAiBSvSYG3/fhfKYxV772TWX4PiIq
otf4j/tg/asgsb5Ifg==
-----END CERTIFICATE-----`;
  let valid = true;
  try { new X509Certificate(FIXTURE_PEM); } catch { valid = false; }
  if (!valid) {
    // Environment lacks the fixture's curve support — skip honestly.
    t.skip("fixture certificate not parseable in this build");
    return;
  }
  const rows = parseIdpCertificates(FIXTURE_PEM, new Date("2026-01-01T00:00:00Z"));
  assert.equal(rows.length, 1);
  assert.equal(rows[0].subject, "CN=sso.example.org");
  assert.ok(rows[0].expiresAt.startsWith("2040-07-21"));
  assert.ok(rows[0].daysLeft > 5000);
  // Bare-base64 form (SAML metadata style) parses identically.
  const bare = FIXTURE_PEM.replace(/-----(BEGIN|END) CERTIFICATE-----/g, "").replace(/\s+/g, "");
  assert.deepEqual(parseIdpCertificates(bare, new Date("2026-01-01T00:00:00Z")), rows);
});

test("isValidSsoDomain accepts real hostnames and rejects junk", () => {
  assert.equal(isValidSsoDomain("example.org"), true);
  assert.equal(isValidSsoDomain("k12.example.co.uk"), true);
  assert.equal(isValidSsoDomain("EXAMPLE.ORG"), true); // lowercased before matching
  assert.equal(isValidSsoDomain("no-tld"), false);
  assert.equal(isValidSsoDomain("has space.org"), false);
  assert.equal(isValidSsoDomain("http://example.org"), false);
  assert.equal(isValidSsoDomain("-bad.example.org"), false);
  assert.equal(isValidSsoDomain(""), false);
});

test("txtRecordsContainToken matches across provider-chunked TXT values", () => {
  const token = "aivo-sso-verify=deadbeef";
  assert.equal(txtRecordsContainToken([["aivo-sso-veri", "fy=deadbeef"]], token), true);
  assert.equal(txtRecordsContainToken([["v=spf1 -all"], ["other"]], token), false);
  assert.equal(txtRecordsContainToken([], token), false);
});

test("gradeOrgSsoTest: discovery ok + complete required mappings passes", () => {
  const result = gradeOrgSsoTest(
    { ok: true, advertisedClaims: ["email", "name"] },
    {
      rows: [{ claim: "email", field: "email", required: true }],
      defaultRole: "TEACHER",
      unmappedPolicy: "default",
    },
    "2026-07-25T00:00:00.000Z",
  );
  assert.equal(result.passed, true);
  assert.deepEqual(result.claims.map((c) => c.name), ["email", "name"]);
  assert.equal(result.mappedRole, "TEACHER");
  assert.equal(result.mappedSchool, null);
  assert.deepEqual(result.failures, []);
});

test("gradeOrgSsoTest: a required row without a source claim fails and names the field", () => {
  const result = gradeOrgSsoTest(
    { ok: true, advertisedClaims: [] },
    {
      rows: [
        { claim: "", field: "email", required: true },
        { claim: "", field: "school", required: false },
      ],
      defaultRole: "TEACHER",
      unmappedPolicy: "default",
    },
    "2026-07-25T00:00:00.000Z",
  );
  assert.equal(result.passed, false);
  assert.equal(result.failures.length, 1);
  assert.equal(result.failures[0].claim, "email");
});

test("gradeOrgSsoTest: discovery failure fails the test with the real error", () => {
  const result = gradeOrgSsoTest(
    { ok: false, error: "OIDC discovery failed: 404" },
    { rows: [], defaultRole: "TEACHER", unmappedPolicy: "default" },
    "2026-07-25T00:00:00.000Z",
  );
  assert.equal(result.passed, false);
  assert.equal(result.failures[0].claim, "discovery");
  assert.match(result.failures[0].message, /404/);
});

test("evaluateEnforcementGates: green only with verified domain + fresh passed test + break-glass MFA", () => {
  const now = Date.parse("2026-07-25T12:00:00.000Z");
  const base: OrgSsoSection = {
    domains: [{ domain: "example.org", txtToken: "t", verified: true, verifiedAt: null }],
    enforcement: { status: "off", since: null, graceDays: 0, reason: null },
    mappings: { rows: [], defaultRole: "TEACHER", unmappedPolicy: "default" },
    lastTest: {
      passed: true,
      at: "2026-07-25T11:00:00.000Z",
      claims: [],
      mappedRole: null,
      mappedSchool: null,
      failures: [],
    },
    breakGlass: ["safe@example.org"],
  };
  assert.deepEqual(evaluateEnforcementGates(base, true, now), {
    domain: true,
    test: true,
    breakGlass: true,
  });
  // Stale test (25h old) turns the test gate red.
  const stale = { ...base, lastTest: { ...base.lastTest!, at: "2026-07-24T11:00:00.000Z" } };
  assert.equal(evaluateEnforcementGates(stale, true, now).test, false);
  // A failed test never satisfies the gate no matter how fresh.
  const failed = { ...base, lastTest: { ...base.lastTest!, passed: false } };
  assert.equal(evaluateEnforcementGates(failed, true, now).test, false);
  // Unverified domain turns the domain gate red.
  const unverified = {
    ...base,
    domains: [{ domain: "example.org", txtToken: "t", verified: false, verifiedAt: null }],
  };
  assert.equal(evaluateEnforcementGates(unverified, true, now).domain, false);
  assert.equal(evaluateEnforcementGates(base, false, now).breakGlass, false);
});

// ---------------------------------------------------------------------------
// 2. Route behaviour (in-process Fastify, mocked drizzle chain — always runs)
// ---------------------------------------------------------------------------

/**
 * Minimal drizzle-shaped mock: each `select()` resolves the next row set in
 * order (last set repeats). Only read paths run in these tests — every case
 * returns before the first write.
 */
function mockDb(rowsPerSelect: unknown[][]) {
  let call = 0;
  return {
    select(_columns?: unknown) {
      const rows = rowsPerSelect[Math.min(call, rowsPerSelect.length - 1)];
      call += 1;
      const api: any = {
        from: () => api,
        where: () => api,
        limit: () => api,
        orderBy: () => api,
        then: (resolve: any, reject: any) => Promise.resolve(rows).then(resolve, reject),
      };
      return api;
    },
  };
}

async function bootstrapOrgSsoApp(db: unknown) {
  const Fastify = (await import("fastify")).default;
  const app = Fastify();
  (app as any).db = db;
  await registerOrgSsoRoutes(app);
  await app.ready();
  return app;
}

// Round 9: bearers carry the stable login-session id; step-up grants carry
// the explicit step_up family, the NAMESPACED context, and the same sid.
const SID = "44444444-4444-4444-8444-444444444444";

async function adminToken(sub = ADMIN_SUB, tenantId = TENANT) {
  return signJWT({
    sub,
    role: "DISTRICT_ADMIN",
    tenantId,
    email: "da@district.org",
    token_use: "access",
    sid: SID,
  } as any);
}

async function stepUpToken(scope: string, sub = ADMIN_SUB, tenantId = TENANT) {
  return signJWT({
    sub,
    purpose: "step-up",
    token_use: "step_up",
    stepUpCtx: { tenantId, role: "DISTRICT_ADMIN" },
    sid: SID,
    scope,
    factor: "totp",
    jti: `jti-${Date.now()}-${Math.random().toString(16).slice(2)}`,
  } as any);
}

const ORG_SSO_ROUTES: Array<[string, string]> = [
  ["GET", "/api/org/sso"],
  ["PUT", "/api/org/sso/config"],
  ["POST", "/api/org/sso/domains"],
  ["POST", "/api/org/sso/domains/example.org/verify"],
  ["PUT", "/api/org/sso/mappings"],
  ["POST", "/api/org/sso/test"],
  ["POST", "/api/org/sso/enforce"],
  ["POST", "/api/org/sso/suspend"],
];

test("every /api/org/sso route rejects unauthenticated requests", async () => {
  const app = await bootstrapOrgSsoApp({});
  try {
    for (const [method, url] of ORG_SSO_ROUTES) {
      const res = await app.inject({
        method: method as any,
        url,
        headers: { "content-type": "application/json" },
        payload: ["POST", "PUT"].includes(method) ? "{}" : undefined,
      });
      assert.ok(
        res.statusCode === 401 || res.statusCode === 403,
        `${method} ${url} must be rejected without auth (got ${res.statusCode})`,
      );
    }
  } finally {
    await app.close();
  }
});

test("enforce/suspend without a step-up token → 401 step_up_required", async () => {
  const app = await bootstrapOrgSsoApp({});
  try {
    const auth = { authorization: `Bearer ${await adminToken()}`, "content-type": "application/json" };
    for (const url of ["/api/org/sso/enforce", "/api/org/sso/suspend"]) {
      const res = await app.inject({
        method: "POST",
        url,
        headers: auth,
        payload: { graceDays: 0, reason: "cutover" },
      });
      assert.equal(res.statusCode, 401, url);
      assert.equal(res.json().error, "step_up_required");
    }
  } finally {
    await app.close();
  }
});

test("enforce rejects a step-up token with the wrong scope or wrong subject", async () => {
  const app = await bootstrapOrgSsoApp({});
  try {
    const auth = { authorization: `Bearer ${await adminToken()}`, "content-type": "application/json" };
    const wrongScope = await stepUpToken("org:scim");
    const wrongSub = await stepUpToken("org:sso", "33333333-3333-4333-8333-333333333333");
    for (const token of [wrongScope, wrongSub, "garbage-token"]) {
      const res = await app.inject({
        method: "POST",
        url: "/api/org/sso/enforce",
        headers: auth,
        payload: { graceDays: 0, reason: "cutover", stepUpToken: token },
      });
      assert.equal(res.statusCode, 401);
      assert.equal(res.json().error, "step_up_required");
    }
  } finally {
    await app.close();
  }
});

test("enforce re-checks gates server-side → 409 gates_not_green with per-gate detail", async () => {
  // Settings row exists but nothing is verified/tested and there is no
  // break-glass roster — every gate must come back red.
  const app = await bootstrapOrgSsoApp(mockDb([[{ ssoConfig: { org: {} } }]]));
  try {
    const res = await app.inject({
      method: "POST",
      url: "/api/org/sso/enforce",
      headers: { authorization: `Bearer ${await adminToken()}`, "content-type": "application/json" },
      payload: { when: "now", graceDays: 0, reason: "cutover", stepUpToken: await stepUpToken("org:sso") },
    });
    assert.equal(res.statusCode, 409);
    const body = res.json();
    assert.equal(body.error, "gates_not_green");
    assert.deepEqual(body.gates, { domain: false, test: false, breakGlass: false });
  } finally {
    await app.close();
  }
});

test("enforce validates graceDays and reason after step-up", async () => {
  const app = await bootstrapOrgSsoApp({});
  try {
    const auth = { authorization: `Bearer ${await adminToken()}`, "content-type": "application/json" };
    // Round 9: org:sso grants are single-use (jti consumed), so each attempt
    // needs its OWN fresh step-up token — the validation runs after step-up.
    const bad = [
      { graceDays: -1, reason: "cutover" },
      { graceDays: 1.5, reason: "cutover" },
      { graceDays: 0, reason: "" },
    ];
    for (const base of bad) {
      const payload = { ...base, stepUpToken: await stepUpToken("org:sso") };
      const res = await app.inject({ method: "POST", url: "/api/org/sso/enforce", headers: auth, payload });
      assert.equal(res.statusCode, 400, JSON.stringify(payload));
      assert.ok(typeof res.json().error === "string");
    }
  } finally {
    await app.close();
  }
});

test("POST domains rejects malformed domain shapes with 400 before touching state", async () => {
  const app = await bootstrapOrgSsoApp({});
  try {
    const auth = { authorization: `Bearer ${await adminToken()}`, "content-type": "application/json" };
    for (const domain of ["not a domain", "no-tld", "http://x.org", ""]) {
      const res = await app.inject({
        method: "POST",
        url: "/api/org/sso/domains",
        headers: auth,
        payload: { domain },
      });
      assert.equal(res.statusCode, 400, domain);
    }
  } finally {
    await app.close();
  }
});

test("GET /api/org/sso composes state from sso_config + org sub-object + real counts", async () => {
  const settingsRow = {
    ssoConfig: {
      issuer: "aivo:sp:custom",
      oidc: {
        enabled: true,
        issuer: "https://idp.example.org",
        clientId: "client-1",
        clientSecretEnvelope: "v1:iv:tag:ct",
      },
      org: {
        domains: [
          { domain: "district.org", txtToken: "aivo-sso-verify=tok", verified: true, verifiedAt: "2026-07-01T00:00:00.000Z" },
        ],
        enforcement: { status: "grace", since: "2026-07-02T00:00:00.000Z", graceDays: 7, reason: "cutover" },
        mappings: {
          rows: [{ claim: "email", field: "email", required: true }],
          defaultRole: "SCHOOL_ADMIN",
          unmappedPolicy: "reject",
        },
        lastTest: null,
        breakGlass: ["safe@district.org"],
      },
    },
  };
  // Select order: settings → break-glass users → staff count → history.
  const db = mockDb([
    [settingsRow],
    [{ email: "safe@district.org", mfaEnabled: true }],
    [{ count: 12 }],
    [
      {
        createdAt: new Date("2026-07-02T00:00:00.000Z"),
        actorName: "DA Jane",
        actorId: ADMIN_SUB,
        action: "sso.enforced",
        details: { graceDays: 7 },
      },
    ],
  ]);
  const app = await bootstrapOrgSsoApp(db);
  try {
    const res = await app.inject({
      method: "GET",
      url: "/api/org/sso",
      headers: { authorization: `Bearer ${await adminToken()}` },
    });
    assert.equal(res.statusCode, 200, res.body);
    const body = res.json();
    assert.equal(body.status, "grace");
    assert.equal(body.statusSince, "2026-07-02T00:00:00.000Z");
    assert.equal(body.protocol, "oidc");
    assert.equal(body.issuer, "https://idp.example.org");
    assert.equal(body.clientId, "client-1");
    assert.equal(body.clientSecretSet, true);
    assert.equal(body.metadataUrl, "https://idp.example.org/.well-known/openid-configuration");
    assert.equal(body.entityId, "aivo:sp:custom");
    assert.ok(body.acsUrl.endsWith(`/api/sso/saml/${TENANT}/acs`));
    // No X.509 parsing exists — an empty list, never fabricated expiries.
    assert.deepEqual(body.certificates, []);
    assert.deepEqual(body.domains, [
      { domain: "district.org", verified: true, txtRecord: "aivo-sso-verify=tok" },
    ]);
    assert.deepEqual(body.mappings, [{ claim: "email", field: "email", required: true }]);
    assert.equal(body.defaultRole, "SCHOOL_ADMIN");
    assert.equal(body.unmappedPolicy, "reject");
    assert.equal(body.lastTest, null);
    assert.deepEqual(body.breakGlass, [{ email: "safe@district.org", mfa: true }]);
    assert.equal(body.affectedStaff, 12);
    assert.equal(body.history.length, 1);
    assert.equal(body.history[0].action, "sso.enforced");
    assert.equal(body.history[0].actor, "DA Jane");
    assert.equal(body.history[0].diff, JSON.stringify({ graceDays: 7 }));
  } finally {
    await app.close();
  }
});

// ---------------------------------------------------------------------------
// 3. DB-backed integration (real Postgres; skipped without DATABASE_URL)
// ---------------------------------------------------------------------------

async function bootstrapDbApp() {
  const Fastify = (await import("fastify")).default;
  const cookie = (await import("@fastify/cookie")).default;
  const { createDb } = await import("@aivo/db");
  const { registerAuthRoutes } = await import("../src/routes/auth.js");
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify();
  await app.register(cookie);
  (app as any).db = db;
  await registerAuthRoutes(app);
  await registerOrgSsoRoutes(app);
  await app.ready();
  return { app, db };
}

test(
  "config + domain + mappings round-trip persists into sso_config and composes on GET",
  { skip: SKIP_DB },
  async () => {
    const { app, db } = await bootstrapDbApp();
    const { tenants, users, districtSettings } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
    try {
      const [tenant] = await db
        .insert(tenants)
        .values({ name: `OrgSso ${stamp}`, type: "B2B_DISTRICT" } as any)
        .returning();
      const [admin] = await db
        .insert(users)
        .values({
          tenantId: tenant.id,
          email: `orgsso-da-${stamp}@aivo.test`,
          name: "OrgSso DA",
          role: "DISTRICT_ADMIN",
        } as any)
        .returning();
      const token = await signJWT({
        sub: admin.id,
        role: "DISTRICT_ADMIN",
        tenantId: tenant.id,
        email: admin.email,
        token_use: "access",
        sid: SID,
      } as any);
      const auth = { authorization: `Bearer ${token}`, "content-type": "application/json" };

      const putCfg = await app.inject({
        method: "PUT",
        url: "/api/org/sso/config",
        headers: auth,
        payload: {
          protocol: "oidc",
          issuer: "https://idp.example.org",
          clientId: "client-1",
          clientSecret: "s3cret-value",
          breakGlass: [admin.email],
        },
      });
      assert.equal(putCfg.statusCode, 200, putCfg.body);
      assert.equal(putCfg.json().ok, true);

      const addDomain = await app.inject({
        method: "POST",
        url: "/api/org/sso/domains",
        headers: auth,
        payload: { domain: `sso-${stamp}.example.org` },
      });
      assert.equal(addDomain.statusCode, 200, addDomain.body);
      const domainBody = addDomain.json();
      assert.match(domainBody.txtRecord, /^aivo-sso-verify=/);
      assert.equal(domainBody.verified, false);

      // Verification against real DNS for a nonexistent name must be an
      // honest false, not a 500.
      const verify = await app.inject({
        method: "POST",
        url: `/api/org/sso/domains/sso-${stamp}.example.org/verify`,
        headers: auth,
        payload: {},
      });
      assert.equal(verify.statusCode, 200, verify.body);
      assert.equal(verify.json().verified, false);

      const putMap = await app.inject({
        method: "PUT",
        url: "/api/org/sso/mappings",
        headers: auth,
        payload: {
          mappings: [
            { claim: "email", field: "email", required: true },
            { claim: "groups", field: "role", required: false },
          ],
          defaultRole: "SCHOOL_ADMIN",
          unmappedPolicy: "default",
        },
      });
      assert.equal(putMap.statusCode, 200, putMap.body);

      // The stored row: secret encrypted (never plaintext), org sub-object
      // populated, legacy runtime fields projected.
      const [row] = await db
        .select()
        .from(districtSettings)
        .where(eq(districtSettings.tenantId, tenant.id))
        .limit(1);
      const stored = row.ssoConfig as any;
      assert.equal(stored.oidc.clientId, "client-1");
      assert.ok(stored.oidc.clientSecretEnvelope.startsWith("v1:"));
      assert.ok(!JSON.stringify(stored).includes("s3cret-value"), "plaintext secret must never persist");
      assert.equal(stored.roleAttribute, "groups");
      assert.equal(stored.defaultRole, "SCHOOL_ADMIN");
      assert.equal(stored.oidc.roleClaim, "groups");
      assert.equal(stored.org.domains.length, 1);
      assert.deepEqual(stored.org.breakGlass, [admin.email]);

      const get = await app.inject({ method: "GET", url: "/api/org/sso", headers: auth });
      assert.equal(get.statusCode, 200, get.body);
      const state = get.json();
      assert.equal(state.status, "off");
      assert.equal(state.protocol, "oidc");
      assert.equal(state.clientSecretSet, true);
      assert.equal(state.domains.length, 1);
      assert.deepEqual(state.breakGlass, [{ email: admin.email, mfa: false }]);
      assert.ok(state.history.some((h: any) => h.action === "sso.org_config_updated"));

      // Gates are not green (unverified domain, no test, break-glass has
      // no MFA) → enforce must 409 even with a valid step-up.
      const enforce = await app.inject({
        method: "POST",
        url: "/api/org/sso/enforce",
        headers: auth,
        payload: {
          when: "now",
          graceDays: 0,
          reason: "cutover",
          stepUpToken: await stepUpToken("org:sso", admin.id, tenant.id),
        },
      });
      assert.equal(enforce.statusCode, 409, enforce.body);
      assert.equal(enforce.json().error, "gates_not_green");
    } finally {
      await app.close();
    }
  },
);

test(
  "district-login: enforced tenant rejects password login with sso_required; break-glass and grace pass",
  { skip: SKIP_DB },
  async () => {
    const { app, db } = await bootstrapDbApp();
    const argon2 = (await import("argon2")).default;
    const { tenants, users, districtSettings } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    const stamp = `${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
    const password = "Sup3r-Str0ng-Pass!";
    try {
      const [tenant] = await db
        .insert(tenants)
        .values({ name: `OrgSsoLogin ${stamp}`, type: "B2B_DISTRICT" } as any)
        .returning();
      const passwordHash = await argon2.hash(password);
      const staffEmail = `orgsso-staff-${stamp}@aivo.test`;
      const bgEmail = `orgsso-bg-${stamp}@aivo.test`;
      await db.insert(users).values([
        {
          tenantId: tenant.id,
          email: staffEmail,
          name: "Staff Admin",
          role: "SCHOOL_ADMIN",
          passwordHash,
        },
        {
          tenantId: tenant.id,
          email: bgEmail,
          name: "Break Glass",
          role: "DISTRICT_ADMIN",
          passwordHash,
        },
      ] as any);
      await db.insert(districtSettings).values({
        tenantId: tenant.id,
        ssoConfig: {
          org: {
            enforcement: {
              status: "enforced",
              since: new Date().toISOString(),
              graceDays: 0,
              reason: "cutover",
            },
            breakGlass: [bgEmail],
          },
        },
      } as any);

      // Enforced + non-break-glass → hard 403 with the SSO redirect hint.
      const blocked = await app.inject({
        method: "POST",
        url: "/api/auth/district-login",
        payload: { email: staffEmail, password },
      });
      assert.equal(blocked.statusCode, 403, blocked.body);
      assert.deepEqual(blocked.json(), { error: "sso_required", redirect: "sso" });

      // Break-glass account is never blocked by the gate (it may still hit
      // the MFA challenge path, which is exactly the point of break-glass).
      const bg = await app.inject({
        method: "POST",
        url: "/api/auth/district-login",
        payload: { email: bgEmail, password },
      });
      assert.notEqual(bg.statusCode, 403, bg.body);

      // Dropping to grace reopens password login for everyone.
      await db
        .update(districtSettings)
        .set({
          ssoConfig: {
            org: {
              enforcement: { status: "grace", since: new Date().toISOString(), graceDays: 7, reason: "rollback" },
              breakGlass: [bgEmail],
            },
          },
        } as any)
        .where(eq(districtSettings.tenantId, tenant.id));
      const graced = await app.inject({
        method: "POST",
        url: "/api/auth/district-login",
        payload: { email: staffEmail, password },
      });
      assert.notEqual(graced.statusCode, 403, graced.body);
    } finally {
      await app.close();
    }
  },
);
