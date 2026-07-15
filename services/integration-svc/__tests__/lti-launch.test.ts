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

  const tool = Fastify();
  // OIDC first — mirrors production ownership for the store-backed leg
  registerLtiOidcRoutes(tool, undefined, { store });
  registerLtiRoutes(tool, undefined, { store });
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
    expect(redirect.searchParams.get("redirect_uri")).toBe("https://aivo.example/learn/lesson-1");
    expect(state).toBeTruthy();
    expect(nonce).toBeTruthy();
  });

  it("verifies the launch and hands off to the web session-exchange route", async () => {
    const { state, nonce } = await loginInit(app, fixture);
    const idToken = await signed.signIdToken({ nonce });
    const res = await app.tool.inject({
      method: "POST",
      url: "/api/lti/launch",
      payload: {
        id_token: idToken,
        state,
        platform_jwks_url: app.platformJwksUrl,
        issuer: fixture.issuer,
        audience: fixture.audience,
      },
    });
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
  });
});

describe("LIS role mapping", () => {
  it("administrator role maps to DISTRICT_ADMIN", () => {
    expect(
      mapLisRolesToAivoRole(["http://purl.imsglobal.org/vocab/lis/v2/system/person#SysAdmin"]),
    ).toBe("DISTRICT_ADMIN");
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
    return app.tool.inject({
      method: "POST",
      url: "/api/lti/launch",
      payload: {
        id_token: idToken,
        ...(state ? { state } : {}),
        platform_jwks_url: app.platformJwksUrl,
        issuer: fixture.issuer,
        audience: fixture.audience,
      },
    });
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

  it("bad signature returns 401", async () => {
    _resetJwksCache();
    const fixture = loadFixture("canvas-instructor-launch.json");
    const signed = await setupSignedFixture(fixture);
    const wrongFixture = await setupSignedFixture(fixture);
    const app = await buildApp(signed.jwks, fixture);
    const res = await app.tool.inject({
      method: "POST",
      url: "/api/lti/launch",
      payload: {
        id_token: await wrongFixture.signIdToken(), // signed with a different key
        platform_jwks_url: app.platformJwksUrl,
        issuer: fixture.issuer,
        audience: fixture.audience,
      },
    });
    expect(res.statusCode).toBe(401);
    await app.shutdown();
  });
});
