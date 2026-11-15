/**
 * Federated sign-in refusals are logged (P1 review, "SSO refusals").
 *
 * SAML ACS (routes/sso.ts) and the OIDC callback (routes/oidc-rp.ts) refused
 * a deactivated account, an account holding a stored platform role and a
 * suspended tenant with no log line at all. Both now take the decision in
 * lib/sso-account-decision.ts and log each refusal with the hashed address
 * (emailLogHash), the user id and a reason code through identityRouteLog.
 *
 * 1. The decision function, in memory (each rail's precedence).
 * 2. A runtime harness, on real Postgres: the SAML ACS is driven with a
 *    response signed by a test IdP key (xml-crypto, the library
 *    @node-saml/node-saml verifies with; the IdP "certificate" is the
 *    public key PEM, which node-saml accepts), and the OIDC callback with a
 *    local IdP (discovery, token endpoint, JWKS) whose id_token is signed
 *    with a jose key. Each refusal branch is reached through the real
 *    signature checks, and an active account still signs in. DB-backed
 *    cases skip without DATABASE_URL.
 *
 * On the previous code the log assertions fail: no line was written.
 */
import { test, after } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { createServer, type Server } from "node:http";
import { generateKeyPairSync, randomUUID } from "node:crypto";
import * as jose from "jose";
import { emailLogHash } from "@aivo/security";
import { identityRouteLog } from "../src/lib/route-log.js";
import { decideSsoAccountAccess } from "../src/lib/sso-account-decision.js";

const SKIP_DB = !process.env.DATABASE_URL;
process.env.IDENTITY_PUBLIC_URL = "http://identity.test";

// ── log capture ──────────────────────────────────────────────────────────────
// No top-level await in this file: node:test runs root-level after() hooks
// once the tests declared so far finish, so an await before the last test()
// would run them early (and restore the real logger mid-file).
const originalLogger = identityRouteLog.logger;
const lines: Array<{ data: any; msg: string }> = [];
const push = (a: unknown, b?: unknown) => {
  if (typeof a === "string") lines.push({ msg: a, data: b ?? {} });
  else lines.push({ data: a ?? {}, msg: typeof b === "string" ? b : "" });
};
const capture = { info: push, warn: push, error: push, debug: push } as any;
identityRouteLog.logger = capture;
after(() => {
  identityRouteLog.logger = originalLogger;
});
const refusals = () => lines.filter((l) => l.data?.event === "sso_signin_refused");

// ── 1. the decision function ─────────────────────────────────────────────────

/** A drizzle-shaped db whose only query is the tenant status read. */
function fakeDb(status: string | null) {
  const chain: any = {
    select: () => chain,
    from: () => chain,
    where: () => chain,
    limit: async () => (status === null ? [] : [{ status }]),
  };
  return chain;
}

test("decideSsoAccountAccess: each refusal has its reason code, in the order deactivated, platform role, tenant", async () => {
  const tenantId = randomUUID();
  const base = { id: randomUUID(), tenantId, role: "TEACHER" };
  const deactivated = await decideSsoAccountAccess(fakeDb("suspended"), {
    user: { ...base, role: "PLATFORM_ADMIN", deactivatedAt: new Date() },
    role: "TEACHER",
    tenantId,
  });
  assert.equal(deactivated.allowed === false && deactivated.reason, "account_deactivated");
  const platform = await decideSsoAccountAccess(fakeDb("suspended"), {
    user: { ...base, role: "PLATFORM_ADMIN" },
    role: "TEACHER",
    tenantId,
  });
  assert.ok(!platform.allowed && platform.reason === "platform_role_stored" && platform.status === 403);
  assert.equal((platform as any).body.error, "platform_surface_required");
  const suspended = await decideSsoAccountAccess(fakeDb("suspended"), { user: null, role: "TEACHER", tenantId });
  assert.ok(!suspended.allowed && suspended.reason === "tenant_suspended" && suspended.tenantStatus === "suspended");
  const existingSuspended = await decideSsoAccountAccess(fakeDb("suspended"), { user: base, role: "TEACHER", tenantId });
  assert.equal(!existingSuspended.allowed && existingSuspended.reason, "tenant_suspended");
  const missing = await decideSsoAccountAccess(fakeDb(null), { user: null, role: "TEACHER", tenantId });
  assert.ok(!missing.allowed && missing.tenantStatus === "missing");
  assert.deepEqual(await decideSsoAccountAccess(fakeDb("active"), { user: null, role: "TEACHER", tenantId }), {
    allowed: true,
    provision: true,
  });
  assert.deepEqual(await decideSsoAccountAccess(fakeDb("active"), { user: base, role: "TEACHER", tenantId }), {
    allowed: true,
    provision: false,
  });
});

// ── 2. runtime harness ───────────────────────────────────────────────────────

const requireSso = createRequire(import.meta.resolve("@aivo/sso"));
const requireNodeSaml = createRequire(requireSso.resolve("@node-saml/node-saml"));

const idpKeys = generateKeyPairSync("rsa", { modulusLength: 2048 });
const IDP_PRIVATE_PEM = idpKeys.privateKey.export({ type: "pkcs8", format: "pem" }) as string;
const IDP_PUBLIC_PEM = idpKeys.publicKey.export({ type: "spki", format: "pem" }) as string;
const SAML_IDP_ENTITY = "https://idp.p1-review.test/entity";

function signEnveloped(xml: string, element: string): string {
  const { SignedXml } = requireNodeSaml("xml-crypto");
  const sig = new SignedXml({
    privateKey: IDP_PRIVATE_PEM,
    signatureAlgorithm: "http://www.w3.org/2001/04/xmldsig-more#rsa-sha256",
    canonicalizationAlgorithm: "http://www.w3.org/2001/10/xml-exc-c14n#",
  });
  sig.addReference({
    xpath: `//*[local-name(.)='${element}']`,
    transforms: ["http://www.w3.org/2000/09/xmldsig#enveloped-signature", "http://www.w3.org/2001/10/xml-exc-c14n#"],
    digestAlgorithm: "http://www.w3.org/2001/04/xmlenc#sha256",
  });
  sig.computeSignature(xml, {
    location: { reference: `//*[local-name(.)='${element}']/*[local-name(.)='Issuer']`, action: "after" },
  });
  return sig.getSignedXml();
}

/** A SAMLResponse (base64) for `email`, signed at the response and the assertion, as an IdP sends it. */
function samlResponseFor(slug: string, email: string): string {
  const acs = `${process.env.IDENTITY_PUBLIC_URL}/api/sso/saml/${slug}/acs`;
  const now = new Date();
  const notBefore = new Date(now.getTime() - 60_000).toISOString();
  const notAfter = new Date(now.getTime() + 5 * 60_000).toISOString();
  const id = () => `_${randomUUID().replace(/-/g, "")}`;
  const assertion =
    `<saml:Assertion xmlns:saml="urn:oasis:names:tc:SAML:2.0:assertion" ID="${id()}" Version="2.0" IssueInstant="${now.toISOString()}">` +
    `<saml:Issuer>${SAML_IDP_ENTITY}</saml:Issuer>` +
    `<saml:Subject><saml:NameID Format="urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress">${email}</saml:NameID>` +
    `<saml:SubjectConfirmation Method="urn:oasis:names:tc:SAML:2.0:cm:bearer"><saml:SubjectConfirmationData NotOnOrAfter="${notAfter}" Recipient="${acs}"/></saml:SubjectConfirmation></saml:Subject>` +
    `<saml:Conditions NotBefore="${notBefore}" NotOnOrAfter="${notAfter}"><saml:AudienceRestriction><saml:Audience>aivo:sp:${slug}</saml:Audience></saml:AudienceRestriction></saml:Conditions>` +
    `<saml:AuthnStatement AuthnInstant="${now.toISOString()}"><saml:AuthnContext><saml:AuthnContextClassRef>urn:oasis:names:tc:SAML:2.0:ac:classes:Password</saml:AuthnContextClassRef></saml:AuthnContext></saml:AuthnStatement>` +
    `<saml:AttributeStatement><saml:Attribute Name="email"><saml:AttributeValue>${email}</saml:AttributeValue></saml:Attribute></saml:AttributeStatement>` +
    `</saml:Assertion>`;
  const response =
    `<samlp:Response xmlns:samlp="urn:oasis:names:tc:SAML:2.0:protocol" xmlns:saml="urn:oasis:names:tc:SAML:2.0:assertion" ID="${id()}" Version="2.0" IssueInstant="${now.toISOString()}" Destination="${acs}">` +
    `<saml:Issuer>${SAML_IDP_ENTITY}</saml:Issuer><samlp:Status><samlp:StatusCode Value="urn:oasis:names:tc:SAML:2.0:status:Success"/></samlp:Status>` +
    signEnveloped(assertion, "Assertion") +
    `</samlp:Response>`;
  return Buffer.from(signEnveloped(response, "Response")).toString("base64");
}

// A local OIDC IdP: discovery, token endpoint (id_token for the next sign-in) and JWKS.
let idp: { server: Server; issuer: string; next: { email: string; nonce: string } | null } | null = null;
let oidcKey: Awaited<ReturnType<typeof jose.generateKeyPair>>;
let oidcJwk: Record<string, unknown>;

async function startIdp() {
  oidcKey = await jose.generateKeyPair("RS256");
  oidcJwk = { ...(await jose.exportJWK(oidcKey.publicKey)), kid: "p1-review", alg: "RS256", use: "sig" };
  const server = createServer(async (req, res) => {
    const base = `http://127.0.0.1:${(server.address() as any).port}`;
    if (req.url === "/.well-known/openid-configuration") {
      res.setHeader("content-type", "application/json");
      return res.end(
        JSON.stringify({ issuer: base, authorization_endpoint: `${base}/authorize`, token_endpoint: `${base}/token`, jwks_uri: `${base}/jwks` }),
      );
    }
    if (req.url === "/jwks") {
      res.setHeader("content-type", "application/json");
      return res.end(JSON.stringify({ keys: [oidcJwk] }));
    }
    if (req.url === "/token" && req.method === "POST" && idp?.next) {
      const idToken = await new jose.SignJWT({ email: idp.next.email, nonce: idp.next.nonce, name: "P1 Review" })
        .setProtectedHeader({ alg: "RS256", kid: "p1-review" })
        .setIssuer(base)
        .setAudience("p1-review-client")
        .setSubject(`sub-${idp.next.email}`)
        .setIssuedAt()
        .setExpirationTime("5m")
        .sign(oidcKey.privateKey);
      res.setHeader("content-type", "application/json");
      return res.end(JSON.stringify({ id_token: idToken, token_type: "Bearer" }));
    }
    res.statusCode = 404;
    res.end("{}");
  });
  await new Promise<void>((r) => server.listen(0, "127.0.0.1", () => r()));
  idp = { server, issuer: `http://127.0.0.1:${(server.address() as any).port}`, next: null };
}

let harness: any = null;
async function world() {
  if (harness) return harness;
  await startIdp();
  const Fastify = (await import("fastify")).default;
  const cookie = (await import("@fastify/cookie")).default;
  const { createDb } = await import("@aivo/db");
  const { initKeys } = await import("@aivo/security");
  const { encryptSsoConfig } = await import("@aivo/sso");
  const { registerSsoRoutes } = await import("../src/routes/sso.js");
  const { registerOidcRpRoutes } = await import("../src/routes/oidc-rp.js");
  await initKeys();
  const db = createDb(process.env.DATABASE_URL!);
  const app = Fastify({ logger: false });
  await app.register(cookie);
  (app as any).db = db;
  await registerSsoRoutes(app);
  await registerOidcRpRoutes(app);
  await app.ready();
  harness = { app, db, encryptSsoConfig };
  return harness;
}

after(async () => {
  if (harness) {
    await harness.app.close();
    await harness.db?.$client?.end?.();
  }
  idp?.server.close();
});

/** A district tenant with SAML and OIDC both configured against the test IdPs. */
async function district(status: "active" | "suspended") {
  const { db, encryptSsoConfig } = await world();
  const { tenants, districtSettings } = await import("@aivo/db");
  const [tenant] = await db
    .insert(tenants)
    .values({ name: `P1 SSO ${randomUUID()}`, type: "B2B_DISTRICT", status } as any)
    .returning();
  const saml = encryptSsoConfig({
    enabled: true,
    entryPoint: "https://idp.p1-review.test/sso",
    idpCert: IDP_PUBLIC_PEM,
    defaultRole: "TEACHER",
  });
  await db.insert(districtSettings).values({
    tenantId: tenant.id,
    ssoConfig: { ...saml, oidc: { enabled: true, issuer: idp!.issuer, clientId: "p1-review-client", defaultRole: "TEACHER" } },
  } as any);
  return tenant;
}

async function account(tenantId: string, role: string, opts: { deactivated?: boolean } = {}) {
  const { db } = await world();
  const { users } = await import("@aivo/db");
  const email = `p1-sso-${randomUUID().slice(0, 8)}@district.p1-review.test`;
  const [u] = await db
    .insert(users)
    .values({ tenantId, email, name: "P1 SSO", role, ...(opts.deactivated ? { deactivatedAt: new Date() } : {}) } as any)
    .returning();
  return { id: u.id as string, email };
}

async function samlSignIn(slug: string, email: string) {
  const { app } = await world();
  return app.inject({
    method: "POST",
    url: `/api/sso/saml/${slug}/acs`,
    payload: { SAMLResponse: samlResponseFor(slug, email) },
  });
}

async function oidcSignIn(slug: string, email: string) {
  const { app } = await world();
  const login = await app.inject({ method: "GET", url: `/api/sso/oidc/${slug}/login` });
  assert.equal(login.statusCode, 302, login.body);
  const authorize = new URL(login.headers.location as string);
  const tx = (login.cookies as any[]).find((c) => c.name === "oidc_rp_tx");
  assert.ok(tx, "the login sets the transaction cookie");
  idp!.next = { email, nonce: authorize.searchParams.get("nonce")! };
  return app.inject({
    method: "GET",
    url: `/api/sso/oidc/${slug}/callback?code=c-${randomUUID()}&state=${encodeURIComponent(authorize.searchParams.get("state")!)}`,
    cookies: { oidc_rp_tx: tx.value },
  });
}

function assertRefusalLogged(rail: string, reason: string, email: string, userId: string | null, tenantId: string) {
  const got = refusals().filter((l) => l.data.rail === rail && l.data.emailHash === emailLogHash(email));
  assert.equal(got.length, 1, `one ${rail} refusal line for this sign-in: ${JSON.stringify(refusals())}`);
  assert.equal(got[0].data.reason, reason);
  assert.equal(got[0].data.userId, userId);
  assert.equal(got[0].data.tenantId, tenantId);
  assert.match(got[0].msg, new RegExp(`sign-in refused: ${reason}$`));
  assert.doesNotMatch(JSON.stringify(lines), new RegExp(email.replace(/[.]/g, "\\.")), "the address itself is never logged");
}

for (const rail of ["saml", "oidc"] as const) {
  const signIn = rail === "saml" ? samlSignIn : oidcSignIn;

  test(`${rail}: a deactivated account is refused, and the refusal is logged with its hashed address`, { skip: SKIP_DB }, async () => {
    const tenant = await district("active");
    const user = await account(tenant.id, "TEACHER", { deactivated: true });
    const res = await signIn(tenant.id, user.email);
    assert.equal(res.statusCode, 403, res.body);
    assert.match(res.json().error, /deactivated/);
    assertRefusalLogged(rail, "account_deactivated", user.email, user.id, tenant.id);
  });

  test(`${rail}: an account holding a stored platform role is refused and logged`, { skip: SKIP_DB }, async () => {
    const tenant = await district("active");
    const user = await account(tenant.id, "PLATFORM_ADMIN");
    const res = await signIn(tenant.id, user.email);
    assert.equal(res.statusCode, 403, res.body);
    assert.equal(res.json().error, "platform_surface_required");
    assertRefusalLogged(rail, "platform_role_stored", user.email, user.id, tenant.id);
  });

  test(`${rail}: a suspended tenant refuses a new and an existing account, logged as tenant_suspended`, { skip: SKIP_DB }, async () => {
    const tenant = await district("suspended");
    const jitEmail = `p1-sso-jit-${randomUUID().slice(0, 8)}@district.p1-review.test`;
    const jit = await signIn(tenant.id, jitEmail);
    assert.equal(jit.statusCode, 403, jit.body);
    assertRefusalLogged(rail, "tenant_suspended", jitEmail, null, tenant.id);
    const line = refusals().find((l) => l.data.emailHash === emailLogHash(jitEmail));
    assert.equal(line!.data.tenantStatus, "suspended");
    const { db } = await world();
    const { users } = await import("@aivo/db");
    const { eq } = await import("drizzle-orm");
    assert.equal((await db.select().from(users).where(eq(users.email, jitEmail))).length, 0, "nothing is provisioned");

    const user = await account(tenant.id, "TEACHER");
    const existing = await signIn(tenant.id, user.email);
    assert.equal(existing.statusCode, 403, existing.body);
    assertRefusalLogged(rail, "tenant_suspended", user.email, user.id, tenant.id);
  });

  test(`${rail}: an active account in an active tenant still signs in, with no refusal line`, { skip: SKIP_DB }, async () => {
    const tenant = await district("active");
    const user = await account(tenant.id, "TEACHER");
    const res = await signIn(tenant.id, user.email);
    assert.equal(res.statusCode, 302, res.body);
    assert.ok((res.cookies as any[]).some((c) => c.name === "refreshToken"), "a session was issued");
    assert.equal(refusals().filter((l) => l.data.emailHash === emailLogHash(user.email)).length, 0);
  });
}
