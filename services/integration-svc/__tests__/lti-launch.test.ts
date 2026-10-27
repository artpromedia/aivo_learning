/**
 * LTI 1.3 login-init + launch tests.
 *
 * Self-contained: we generate a fresh RSA key pair per test, sign the
 * fixture claims with it, publish the JWK as the platform JWKS, and
 * point the launch route at it. Each launch follows the REAL protocol
 * order — OIDC third-party-initiated login first, then a launch carrying
 * the state + nonce that login minted. This exercises:
 *   1. GET/POST /api/lti/login redirect construction (§5.1.1)
 *   2. issuer validation against the registered platform (unknown rejected)
 *   3. jose.jwtVerify against the platform JWKS
 *   4. state verification (signed, single-use) + nonce replay protection
 *      (unknown / replayed / expired all rejected)
 *   5. role mapping (LIS -> AIVO) and the web session-exchange handoff
 *
 * The recorded fixture JSONs are loaded for their claim shapes; the
 * embedded `id_token` placeholders are replaced by a freshly-signed
 * token before the test runs.
 */

import { describe, expect, it, beforeAll, afterAll } from "vitest";
import * as jose from "jose";
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import Fastify, { type FastifyInstance } from "fastify";
import { registerLtiRoutes, registerLtiOidcRoutes } from "../src/routes/lti.js";
import { createMemoryLtiStore, type MemoryLtiStore } from "../src/lti/store.js";
import { createMemoryJitProvisioner } from "../src/lti/jit-memory.js";
import { _resetJwksCache } from "../src/lti/jwks-cache.js";
import { mapLisRolesToAivoRole } from "../src/lti/role-mapping.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const FIXTURES = resolve(__dirname, "fixtures/lti");

interface Fixture {
  description: string;
  issuer: string;
  audience: string;
  deployment_id: string;
  claims: Record<string, unknown>;
}

function loadFixture(name: string): Fixture {
  return JSON.parse(readFileSync(resolve(FIXTURES, name), "utf8"));
}

interface SignedFixture {
  jwks: { keys: jose.JWK[] };
  signIdToken: (claimOverrides?: Record<string, unknown>) => Promise<string>;
}

async function setupSignedFixture(fixture: Fixture): Promise<SignedFixture> {
  const { privateKey, publicKey } = await jose.generateKeyPair("RS256", { extractable: true });
  const pub = await jose.exportJWK(publicKey);
  (pub as any).kid = "test-fixture";
  (pub as any).alg = "RS256";
  (pub as any).use = "sig";
  return {
    jwks: { keys: [pub as jose.JWK] },
    signIdToken: (claimOverrides = {}) =>
      new jose.SignJWT({ ...fixture.claims, ...claimOverrides })
        .setProtectedHeader({ alg: "RS256", kid: "test-fixture" })
        .setIssuer(fixture.issuer)
        .setAudience(fixture.audience)
        .setSubject("user-fixture-1")
        .setIssuedAt()
        .setExpirationTime("5m")
        .sign(privateKey),
  };
}

interface TestApp {
  tool: FastifyInstance;
  store: MemoryLtiStore;
  platformJwksUrl: string;
  authLoginUrl: string;
  shutdown: () => Promise<void>;
}

async function buildApp(jwks: unknown, fixture: Fixture): Promise<TestApp> {
  // Stub the platform JWKS endpoint with a tiny in-process Fastify
  // listener — avoids any external dependency in CI.
  const platform = Fastify();
  platform.get("/jwks", async () => jwks);
  await platform.listen({ port: 0, host: "127.0.0.1" });
  const addr = platform.server.address();
  const port = typeof addr === "object" && addr ? addr.port : 0;
  const platformBase = `http://127.0.0.1:${port}`;

  const store = createMemoryLtiStore();
  store.registerPlatform({
    issuer: fixture.issuer,
    clientId: fixture.audience,
    jwksUrl: `${platformBase}/jwks`,
    authTokenUrl: `${platformBase}/token`,
    authLoginUrl: `${platformBase}/auth`,
    tenantId: "00000000-0000-0000-0000-0000000000aa",
  });
  // IX04: learner launches need the district's consent basis; accounts are
  // provisioned through the (stubbed) identity/tenant JIT legs.
  store.setStudentDataConsent("00000000-0000-0000-0000-0000000000aa");

  const tool = Fastify();
  // OIDC first — mirrors production ownership for the store-backed leg
  registerLtiOidcRoutes(tool, undefined, { store });
  registerLtiRoutes(tool, undefined, { store, jit: createMemoryJitProvisioner() });
  await tool.ready();
  return {
    tool,
    store,
    platformJwksUrl: `${platformBase}/jwks`,
    authLoginUrl: `${platformBase}/auth`,
    shutdown: async () => {
      await platform.close();
      await tool.close();
    },
  };
}

/** Drive the OIDC login leg and return the state + nonce it minted. */
async function loginInit(
  app: TestApp,
  fixture: Fixture,
  targetLinkUri = "https://aivo.example/learn/lesson-1",
): Promise<{ state: string; nonce: string; redirect: URL }> {
  const res = await app.tool.inject({
    method: "GET",
    url: `/api/lti/login?iss=${encodeURIComponent(fixture.issuer)}&login_hint=hint-1&target_link_uri=${encodeURIComponent(targetLinkUri)}&lti_message_hint=mh-9`,
  });
  expect(res.statusCode).toBe(302);
  const redirect = new URL(res.headers.location as string);
  return {
    state: redirect.searchParams.get("state")!,
    nonce: redirect.searchParams.get("nonce")!,
    redirect,
  };
}

/**
 * The platform's real launch leg: a form POST carrying ONLY id_token + state
 * (BX11 — verification material comes from the registration, never the body).
 */
async function formLaunch(app: TestApp, payload: Record<string, string>) {
  return app.tool.inject({
    method: "POST",
    url: "/api/lti/launch",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    payload: new URLSearchParams(payload).toString(),
  });
}

describe.each([
  "canvas-instructor-launch.json",
  "schoology-learner-launch.json",
  "moodle-admin-launch.json",
])("LTI login-init + launch fixture: %s", (file) => {
  let app: TestApp;
  let signed: SignedFixture;
  let fixture: Fixture;

  beforeAll(async () => {
    _resetJwksCache();
    fixture = loadFixture(file);
    signed = await setupSignedFixture(fixture);
    app = await buildApp(signed.jwks, fixture);
  });

  afterAll(async () => {
    await app.shutdown();
  });

  it("login-init redirects to the platform auth endpoint with the §5.1.1 parameters", async () => {
    const { redirect, state, nonce } = await loginInit(app, fixture);
    expect(`${redirect.origin}${redirect.pathname}`).toBe(app.authLoginUrl);
    expect(redirect.searchParams.get("scope")).toBe("openid");
    expect(redirect.searchParams.get("response_type")).toBe("id_token");
    expect(redirect.searchParams.get("response_mode")).toBe("form_post");
    expect(redirect.searchParams.get("prompt")).toBe("none");
    expect(redirect.searchParams.get("client_id")).toBe(fixture.audience);
    expect(redirect.searchParams.get("login_hint")).toBe("hint-1");
    expect(redirect.searchParams.get("lti_message_hint")).toBe("mh-9");
    // BX11: redirect_uri is AIVO's LAUNCH endpoint — the platform must form-
    // post the id_token there, not to the content target.
    expect(redirect.searchParams.get("redirect_uri")).toBe(
      "http://localhost:5000/api/lti/launch",
    );
    expect(state).toBeTruthy();
    expect(nonce).toBeTruthy();
  });

  it("verifies the launch and hands off to the web session-exchange route", async () => {
    const { state, nonce } = await loginInit(app, fixture);
    const idToken = await signed.signIdToken({ nonce });
    const res = await formLaunch(app, { id_token: idToken, state });
    expect(res.statusCode).toBe(302);
    const loc = res.headers.location as string;
    expect(loc).toBeTruthy();
    expect(loc).toContain("/api/integrations/lti/session?");
    expect(loc).toContain("aivo_lti_session=");
    // The deep-linked target travels as a relative `next` path for the web
    // route to forward to after establishing the session.
    const next = new URL(loc).searchParams.get("next");
    expect(next).toBeTruthy();
    expect(next!.startsWith("/")).toBe(true);
    // BX11: an LMS-asserted role is never an AIVO admin — whatever the
    // platform claims (the moodle fixture launches a SysAdmin), the minted
    // session's role ceiling is TEACHER.
    const session = new URL(loc).searchParams.get("aivo_lti_session")!;
    const sessionClaims = jose.decodeJwt(session);
    expect(sessionClaims.role).not.toBe("DISTRICT_ADMIN");
    expect(["TEACHER", "CAREGIVER", "LEARNER"]).toContain(sessionClaims.role);
  });
});

describe("LIS role mapping", () => {
  it("administrator role maps to TEACHER at most — never an AIVO admin (BX11)", () => {
    expect(
      mapLisRolesToAivoRole(["http://purl.imsglobal.org/vocab/lis/v2/system/person#SysAdmin"]),
    ).toBe("TEACHER");
    expect(
      mapLisRolesToAivoRole([
        "http://purl.imsglobal.org/vocab/lis/v2/institution/person#Administrator",
      ]),
    ).toBe("TEACHER");
  });
  it("instructor role maps to TEACHER", () => {
    expect(
      mapLisRolesToAivoRole(["http://purl.imsglobal.org/vocab/lis/v2/membership#Instructor"]),
    ).toBe("TEACHER");
  });
  it("learner role maps to LEARNER", () => {
    expect(
      mapLisRolesToAivoRole(["http://purl.imsglobal.org/vocab/lis/v2/membership#Learner"]),
    ).toBe("LEARNER");
  });
  it("unknown role defaults to LEARNER (least privilege)", () => {
    expect(mapLisRolesToAivoRole(["urn:made-up:role"])).toBe("LEARNER");
  });
});

describe("LTI login-init negative paths", () => {
  it("rejects an unknown issuer", async () => {
    const fixture = loadFixture("canvas-instructor-launch.json");
    const signed = await setupSignedFixture(fixture);
    const app = await buildApp(signed.jwks, fixture);
    const res = await app.tool.inject({
      method: "GET",
      url: `/api/lti/login?iss=${encodeURIComponent("https://evil.example")}&login_hint=x&target_link_uri=${encodeURIComponent("/learn")}`,
    });
    expect(res.statusCode).toBe(403);
    expect(res.json()).toMatchObject({ error: "unregistered_platform" });
    await app.shutdown();
  });

  it("rejects missing parameters and foreign target origins", async () => {
    const fixture = loadFixture("canvas-instructor-launch.json");
    const signed = await setupSignedFixture(fixture);
    const app = await buildApp(signed.jwks, fixture);
    const missing = await app.tool.inject({ method: "POST", url: "/api/lti/login", payload: {} });
    expect(missing.statusCode).toBe(400);
    expect(missing.json()).toMatchObject({ error: "missing_login_parameters" });

    process.env.LTI_TOOL_TARGET_ORIGINS = "https://aivo.example";
    try {
      const foreign = await app.tool.inject({
        method: "GET",
        url: `/api/lti/login?iss=${encodeURIComponent(fixture.issuer)}&login_hint=x&target_link_uri=${encodeURIComponent("https://attacker.example/phish")}`,
      });
      expect(foreign.statusCode).toBe(400);
      expect(foreign.json()).toMatchObject({ error: "invalid_target_link_uri" });
    } finally {
      delete process.env.LTI_TOOL_TARGET_ORIGINS;
    }
    await app.shutdown();
  });

  it("accepts urlencoded POST login (form_post platforms)", async () => {
    const fixture = loadFixture("canvas-instructor-launch.json");
    const signed = await setupSignedFixture(fixture);
    const app = await buildApp(signed.jwks, fixture);
    const res = await app.tool.inject({
      method: "POST",
      url: "/api/lti/login",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      payload: new URLSearchParams({
        iss: fixture.issuer,
        login_hint: "hint-2",
        target_link_uri: "https://aivo.example/learn/lesson-1",
      }).toString(),
    });
    expect(res.statusCode).toBe(302);
    expect(res.headers.location).toContain("nonce=");
    await app.shutdown();
  });
});

describe("LTI launch replay protection", () => {
  let app: TestApp;
  let signed: SignedFixture;
  let fixture: Fixture;

  beforeAll(async () => {
    _resetJwksCache();
    fixture = loadFixture("canvas-instructor-launch.json");
    signed = await setupSignedFixture(fixture);
    app = await buildApp(signed.jwks, fixture);
  });

  afterAll(async () => {
    await app.shutdown();
  });

  function launch(idToken: string, state?: string) {
    return formLaunch(app, { id_token: idToken, ...(state ? { state } : {}) });
  }

  it("rejects a launch without state", async () => {
    const { nonce } = await loginInit(app, fixture);
    const res = await launch(await signed.signIdToken({ nonce }));
    expect(res.statusCode).toBe(401);
    expect(res.json()).toMatchObject({ error: "missing_state" });
  });

  it("rejects a tampered state", async () => {
    const { nonce } = await loginInit(app, fixture);
    const res = await launch(await signed.signIdToken({ nonce }), "not-a-real-state");
    expect(res.statusCode).toBe(401);
    expect(res.json()).toMatchObject({ error: "invalid_state" });
  });

  it("rejects a replayed state (second use)", async () => {
    const first = await loginInit(app, fixture);
    const ok = await launch(await signed.signIdToken({ nonce: first.nonce }), first.state);
    expect(ok.statusCode).toBe(302);

    // Fresh nonce, but the state from the consumed login leg.
    const second = await loginInit(app, fixture);
    const replayed = await launch(
      await signed.signIdToken({ nonce: second.nonce }),
      first.state,
    );
    expect(replayed.statusCode).toBe(401);
    expect(replayed.json()).toMatchObject({ error: "state_replayed" });
  });

  it("rejects a replayed nonce (second use)", async () => {
    const first = await loginInit(app, fixture);
    const ok = await launch(await signed.signIdToken({ nonce: first.nonce }), first.state);
    expect(ok.statusCode).toBe(302);

    // Fresh state, but the nonce that was already consumed.
    const second = await loginInit(app, fixture);
    const replayed = await launch(
      await signed.signIdToken({ nonce: first.nonce }),
      second.state,
    );
    expect(replayed.statusCode).toBe(401);
    expect(replayed.json()).toMatchObject({ error: "nonce_replayed" });
  });

  it("rejects a nonce we never issued", async () => {
    const { state } = await loginInit(app, fixture);
    const res = await launch(await signed.signIdToken({ nonce: "forged-nonce" }), state);
    expect(res.statusCode).toBe(401);
    expect(res.json()).toMatchObject({ error: "unknown_nonce" });
  });

  it("rejects an expired nonce (older than the TTL)", async () => {
    const { state } = await loginInit(app, fixture);
    await app.store.issueOidcSecret({
      kind: "nonce",
      value: "stale-nonce",
      issuer: fixture.issuer,
      clientId: fixture.audience,
      ttlMs: -1_000, // already expired
    });
    const res = await launch(await signed.signIdToken({ nonce: "stale-nonce" }), state);
    expect(res.statusCode).toBe(401);
    expect(res.json()).toMatchObject({ error: "nonce_expired" });
  });
});

describe("LTI launch negative paths", () => {
  it("missing parameters returns 400", async () => {
    const tool = Fastify();
    registerLtiRoutes(tool);
    await tool.ready();
    const res = await tool.inject({ method: "POST", url: "/api/lti/launch", payload: {} });
    expect(res.statusCode).toBe(400);
    await tool.close();
  });

  it("bad signature returns 401 — verified against the REGISTERED JWKS", async () => {
    _resetJwksCache();
    const fixture = loadFixture("canvas-instructor-launch.json");
    const signed = await setupSignedFixture(fixture);
    const wrongFixture = await setupSignedFixture(fixture);
    const app = await buildApp(signed.jwks, fixture);
    const res = await formLaunch(app, {
      id_token: await wrongFixture.signIdToken(), // signed with a different key
    });
    expect(res.statusCode).toBe(401);
    expect(res.json()).toMatchObject({ error: "invalid_id_token" });
    await app.shutdown();
  });
});

/**
 * BX11 regression: the forged-launch exploit. Before the fix the launch
 * verified the id_token against platform_jwks_url / issuer / audience FROM
 * THE REQUEST BODY, so an attacker who started /api/lti/login for a
 * registered district (reading state + nonce from the redirect) could sign a
 * token with their own key, point the body at their own JWKS, claim the LMS
 * Administrator role, and become DISTRICT_ADMIN. Each leg of that chain is
 * now closed and pinned by these tests.
 */
describe("BX11 — forged launch regression", () => {
  let app: TestApp;
  let signed: SignedFixture;
  let fixture: Fixture;
  // The attacker's own key pair + JWKS endpoint (reachable, correctly formed).
  let attackerKey: jose.CryptoKey;
  let attackerJwksUrl: string;
  let attackerStub: FastifyInstance;

  beforeAll(async () => {
    _resetJwksCache();
    fixture = loadFixture("canvas-instructor-launch.json");
    signed = await setupSignedFixture(fixture);
    app = await buildApp(signed.jwks, fixture);

    const pair = await jose.generateKeyPair("RS256", { extractable: true });
    attackerKey = pair.privateKey as jose.CryptoKey;
    const pub = (await jose.exportJWK(pair.publicKey)) as jose.JWK & Record<string, unknown>;
    pub.kid = "attacker-key";
    pub.alg = "RS256";
    pub.use = "sig";
    attackerStub = Fastify();
    attackerStub.get("/jwks", async () => ({ keys: [pub] }));
    await attackerStub.listen({ port: 0, host: "127.0.0.1" });
    const addr = attackerStub.server.address();
    attackerJwksUrl = `http://127.0.0.1:${typeof addr === "object" && addr ? addr.port : 0}/jwks`;
  });

  afterAll(async () => {
    await attackerStub.close();
    await app.shutdown();
  });

  function signForgedToken(nonce: string): Promise<string> {
    return new jose.SignJWT({
      ...fixture.claims,
      "https://purl.imsglobal.org/spec/lti/claim/roles": [
        "http://purl.imsglobal.org/vocab/lis/v2/institution/person#Administrator",
      ],
      nonce,
    })
      .setProtectedHeader({ alg: "RS256", kid: "attacker-key" })
      .setIssuer(fixture.issuer) // the REGISTERED issuer — attacker claims it
      .setAudience(fixture.audience)
      .setSubject("attacker")
      .setIssuedAt()
      .setExpirationTime("5m")
      .sign(attackerKey);
  }

  it("a token signed by an attacker key with a registered issuer is 401", async () => {
    // The attacker legitimately obtains state + nonce by starting the login
    // leg themselves — exactly what the exploit did.
    const { state, nonce } = await loginInit(app, fixture);
    const res = await formLaunch(app, { id_token: await signForgedToken(nonce), state });
    expect(res.statusCode).toBe(401);
    expect(res.json()).toMatchObject({ error: "invalid_id_token" });
  });

  it("a body-supplied platform_jwks_url is a hard 400, never used for verification", async () => {
    const { state, nonce } = await loginInit(app, fixture);
    const res = await app.tool.inject({
      method: "POST",
      url: "/api/lti/launch",
      payload: {
        id_token: await signForgedToken(nonce),
        state,
        platform_jwks_url: attackerJwksUrl, // the pre-BX11 exploit vector
        issuer: fixture.issuer,
        audience: fixture.audience,
      },
    });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ error: "platform_pinning_in_body" });
  });

  it("body-supplied issuer or audience alone is also a hard 400", async () => {
    for (const extra of [{ issuer: fixture.issuer }, { audience: fixture.audience }]) {
      const res = await app.tool.inject({
        method: "POST",
        url: "/api/lti/launch",
        payload: { id_token: "x.y.z", state: "s", ...extra },
      });
      expect(res.statusCode).toBe(400);
      expect(res.json()).toMatchObject({ error: "platform_pinning_in_body" });
    }
  });

  it("a token from an unregistered issuer is 401 unregistered_platform", async () => {
    const { state, nonce } = await loginInit(app, fixture);
    const forged = await new jose.SignJWT({ ...fixture.claims, nonce })
      .setProtectedHeader({ alg: "RS256", kid: "attacker-key" })
      .setIssuer("https://attacker-lms.example")
      .setAudience(fixture.audience)
      .setSubject("attacker")
      .setIssuedAt()
      .setExpirationTime("5m")
      .sign(attackerKey);
    const res = await formLaunch(app, { id_token: forged, state });
    expect(res.statusCode).toBe(401);
    expect(res.json()).toMatchObject({ error: "unregistered_platform" });
  });

  it("an admin-role launch from the REAL platform still never becomes DISTRICT_ADMIN", async () => {
    const { state, nonce } = await loginInit(app, fixture);
    const idToken = await signed.signIdToken({
      nonce,
      "https://purl.imsglobal.org/spec/lti/claim/roles": [
        "http://purl.imsglobal.org/vocab/lis/v2/system/person#SysAdmin",
      ],
    });
    const res = await formLaunch(app, { id_token: idToken, state });
    expect(res.statusCode).toBe(302);
    const session = new URL(res.headers.location as string).searchParams.get("aivo_lti_session")!;
    expect(jose.decodeJwt(session).role).toBe("TEACHER");
  });

  it("signature algorithms outside RS256/ES256 are refused even when the key is in the registered JWKS", async () => {
    // Register a platform whose JWKS legitimately carries an ES384 key; a
    // token signed with it must still fail the pinned-algorithm check.
    _resetJwksCache();
    const es384 = await jose.generateKeyPair("ES384", { extractable: true });
    const pub = (await jose.exportJWK(es384.publicKey)) as jose.JWK & Record<string, unknown>;
    pub.kid = "es384-key";
    pub.alg = "ES384";
    pub.use = "sig";
    const esApp = await buildApp({ keys: [pub] }, fixture);
    const { state, nonce } = await loginInit(esApp, fixture);
    const esToken = await new jose.SignJWT({ ...fixture.claims, nonce })
      .setProtectedHeader({ alg: "ES384", kid: "es384-key" })
      .setIssuer(fixture.issuer)
      .setAudience(fixture.audience)
      .setSubject("user-fixture-1")
      .setIssuedAt()
      .setExpirationTime("5m")
      .sign(es384.privateKey as jose.CryptoKey);
    const res = await formLaunch(esApp, { id_token: esToken, state });
    expect(res.statusCode).toBe(401);
    expect(res.json()).toMatchObject({ error: "invalid_id_token" });
    await esApp.shutdown();
  });
});
