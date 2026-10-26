/**
 * LTI 1.3 service legs — first-party JWKS + key rotation, the OAuth2
 * client-credentials token endpoint (private_key_jwt), NRPS memberships,
 * and the AGS bearer retrofit.
 *
 * Self-contained like lti-launch.test.ts: platform JWKS + line-item
 * endpoints are stubbed with an in-process Fastify listener, tool signing
 * keys are generated per run and injected via env (LTI_PRIVATE_KEY /
 * LTI_KID / *_PREVIOUS), and the roster is populated by driving the real
 * login → launch flow.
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
import { _resetLtiKeyCache, NRPS_MEMBERSHIP_SCOPE, AGS_SCORE_SCOPE } from "../src/lti/keys.js";
import { signJWT } from "@aivo/security";

const __dirname = dirname(fileURLToPath(import.meta.url));
const fixture = JSON.parse(
  readFileSync(resolve(__dirname, "fixtures/lti/canvas-instructor-launch.json"), "utf8"),
) as { issuer: string; audience: string; claims: Record<string, unknown> };

const CURRENT_KID = "aivo-lti-key-2026";
const PREVIOUS_KID = "aivo-lti-key-2025";
const ASSERTION_TYPE = "urn:ietf:params:oauth:client-assertion-type:jwt-bearer";
const OTHER_CLIENT = "other-tool-client-id";

let stub: FastifyInstance;
let stubBase: string;
let tool: FastifyInstance;
let store: MemoryLtiStore;

// Tool signing keys (current + previous) — injected via env.
let currentPrivate: jose.CryptoKey;
// Platform-side keypairs that sign client assertions (one per platform).
let assertKey1: jose.CryptoKey;
let assertKey2: jose.CryptoKey;
let wrongKey: jose.CryptoKey;
// Key that signs launch id_tokens.
let idTokenKey: jose.CryptoKey;

const scoresPosted: unknown[] = [];

async function publicJwk(key: jose.CryptoKey, kid: string): Promise<jose.JWK> {
  const jwk = await jose.exportJWK(key);
  return { ...jwk, kid, alg: "RS256", use: "sig" } as jose.JWK;
}

beforeAll(async () => {
  _resetJwksCache();
  _resetLtiKeyCache();

  const current = await jose.generateKeyPair("RS256", { extractable: true });
  const previous = await jose.generateKeyPair("RS256", { extractable: true });
  currentPrivate = current.privateKey as jose.CryptoKey;
  process.env.LTI_PRIVATE_KEY = await jose.exportPKCS8(current.privateKey as jose.CryptoKey);
  process.env.LTI_KID = CURRENT_KID;
  process.env.LTI_PRIVATE_KEY_PREVIOUS = await jose.exportPKCS8(
    previous.privateKey as jose.CryptoKey,
  );
  process.env.LTI_KID_PREVIOUS = PREVIOUS_KID;

  const assert1 = await jose.generateKeyPair("RS256", { extractable: true });
  const assert2 = await jose.generateKeyPair("RS256", { extractable: true });
  const wrong = await jose.generateKeyPair("RS256", { extractable: true });
  assertKey1 = assert1.privateKey as jose.CryptoKey;
  assertKey2 = assert2.privateKey as jose.CryptoKey;
  wrongKey = wrong.privateKey as jose.CryptoKey;

  const idToken = await jose.generateKeyPair("RS256", { extractable: true });
  idTokenKey = idToken.privateKey as jose.CryptoKey;

  stub = Fastify();
  // The AGS write-back posts scores with the IMS media type.
  stub.addContentTypeParser(
    "application/vnd.ims.lis.v1.score+json",
    { parseAs: "string" },
    (_req, body, done) => {
      try {
        done(null, JSON.parse(String(body)));
      } catch (err) {
        done(err as Error, undefined);
      }
    },
  );
  stub.get("/id-jwks", async () => ({
    keys: [await publicJwk(idToken.publicKey as jose.CryptoKey, "id-token-key")],
  }));
  // A real platform's JWKS carries every key it signs with — client
  // assertions AND launch id_tokens. BX11 verifies launches against the
  // REGISTERED JWKS only (no caller-supplied key URL), so the registered set
  // must hold the id-token key too.
  stub.get("/assert-jwks-1", async () => ({
    keys: [
      await publicJwk(assert1.publicKey as jose.CryptoKey, "assert-1"),
      await publicJwk(idToken.publicKey as jose.CryptoKey, "id-token-key"),
    ],
  }));
  stub.get("/assert-jwks-2", async () => ({
    keys: [await publicJwk(assert2.publicKey as jose.CryptoKey, "assert-2")],
  }));
  stub.post("/lineitems/42/scores", async (req) => {
    scoresPosted.push(req.body);
    return { ok: true };
  });
  await stub.listen({ port: 0, host: "127.0.0.1" });
  const addr = stub.server.address();
  stubBase = `http://127.0.0.1:${typeof addr === "object" && addr ? addr.port : 0}`;

  store = createMemoryLtiStore();
  store.registerPlatform({
    issuer: fixture.issuer,
    clientId: fixture.audience,
    jwksUrl: `${stubBase}/assert-jwks-1`,
    authTokenUrl: `${stubBase}/token`,
    authLoginUrl: `${stubBase}/auth`,
    tenantId: "00000000-0000-0000-0000-0000000000aa",
  });
  store.registerPlatform({
    issuer: "https://other-lms.example",
    clientId: OTHER_CLIENT,
    jwksUrl: `${stubBase}/assert-jwks-2`,
    authTokenUrl: `${stubBase}/token`,
    authLoginUrl: `${stubBase}/auth`,
    tenantId: "00000000-0000-0000-0000-0000000000bb",
  });

  tool = Fastify();
  // OIDC first — mirrors production ownership for the store-backed leg
  registerLtiOidcRoutes(tool, undefined, { store });
  registerLtiRoutes(tool, undefined, { store, jit: createMemoryJitProvisioner() });
  await tool.ready();
});

afterAll(async () => {
  delete process.env.LTI_PRIVATE_KEY;
  delete process.env.LTI_KID;
  delete process.env.LTI_PRIVATE_KEY_PREVIOUS;
  delete process.env.LTI_KID_PREVIOUS;
  delete process.env.INTERNAL_SERVICE_TOKEN;
  _resetLtiKeyCache();
  await stub.close();
  await tool.close();
});

async function signAssertion(
  clientId: string,
  key: jose.CryptoKey,
  kid: string,
  aud = "aivo-lti-tool",
): Promise<string> {
  return new jose.SignJWT({})
    .setProtectedHeader({ alg: "RS256", kid })
    .setIssuer(clientId)
    .setSubject(clientId)
    .setAudience(aud)
    .setJti(`jti-${Math.random().toString(36).slice(2)}`)
    .setIssuedAt()
    .setExpirationTime("2m")
    .sign(key);
}

async function requestToken(
  assertion: string,
  scope: string,
): Promise<{ statusCode: number; body: any }> {
  const res = await tool.inject({
    method: "POST",
    url: "/api/lti/token",
    payload: {
      grant_type: "client_credentials",
      client_assertion_type: ASSERTION_TYPE,
      client_assertion: assertion,
      scope,
    },
  });
  return { statusCode: res.statusCode, body: res.json() };
}

/** Drive login-init + a signed launch so the context roster is persisted. */
async function performLaunch(
  claimOverrides: Record<string, unknown> = {},
): Promise<{ location: string }> {
  const login = await tool.inject({
    method: "GET",
    url: `/api/lti/login?iss=${encodeURIComponent(fixture.issuer)}&login_hint=u1&target_link_uri=${encodeURIComponent("/learn/lesson-1")}`,
  });
  expect(login.statusCode).toBe(302);
  const redirect = new URL(login.headers.location as string);
  const nonce = redirect.searchParams.get("nonce")!;
  const state = redirect.searchParams.get("state")!;

  const idToken = await new jose.SignJWT({ ...fixture.claims, ...claimOverrides, nonce })
    .setProtectedHeader({ alg: "RS256", kid: "id-token-key" })
    .setIssuer(fixture.issuer)
    .setAudience(fixture.audience)
    .setSubject("user-fixture-1")
    .setIssuedAt()
    .setExpirationTime("5m")
    .sign(idTokenKey);

  // BX11: the launch is the platform's real form post — id_token + state
  // only. Verification material comes from the registration, never the body.
  const res = await tool.inject({
    method: "POST",
    url: "/api/lti/launch",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    payload: new URLSearchParams({ id_token: idToken, state }).toString(),
  });
  expect(res.statusCode).toBe(302);
  return { location: String(res.headers.location ?? "") };
}

describe("AIVO JWKS publish + key rotation", () => {
  it("serves the current AND previous public keys during rotation overlap", async () => {
    for (const url of ["/.well-known/jwks.json", "/api/lti/jwks"]) {
      const res = await tool.inject({ method: "GET", url });
      expect(res.statusCode).toBe(200);
      const { keys } = res.json() as { keys: Array<{ kid: string; d?: string }> };
      expect(keys.map((k) => k.kid)).toEqual([CURRENT_KID, PREVIOUS_KID]);
      // Never leak private material.
      for (const k of keys) expect(k.d).toBeUndefined();
    }
  });

  it("deep-linking responses sign with the CURRENT key/kid and verify against the JWKS", async () => {
    // BX11: selection requires the deep-link session a VERIFIED
    // LtiDeepLinkingRequest launch minted — drive that launch first.
    const { location } = await performLaunch({
      "https://purl.imsglobal.org/spec/lti/claim/message_type": "LtiDeepLinkingRequest",
      "https://purl.imsglobal.org/spec/lti-dl/claim/deep_linking_settings": {
        deep_link_return_url: "https://lms.example/deep_link_return",
        data: "opaque-dl-data-1",
      },
    });
    const deepLinkSession = new URL(location).searchParams.get("aivo_lti_deep_link");
    expect(deepLinkSession).toBeTruthy();

    const res = await tool.inject({
      method: "POST",
      url: "/api/lti/deeplinking/select",
      payload: {
        deep_link_session: deepLinkSession,
        content_items: [{ type: "ltiResourceLink", url: "https://aivo.example/learn/l1" }],
      },
    });
    expect(res.statusCode).toBe(200);
    const { jwt, return_url } = res.json() as { jwt: string; return_url?: string };
    expect(jose.decodeProtectedHeader(jwt).kid).toBe(CURRENT_KID);
    expect(return_url).toBe("https://lms.example/deep_link_return");

    // The published JWKS must verify what we sign — addressed to the
    // platform the SESSION names, with the opaque data echoed back. Both
    // paths: /api/lti/jwks is the jwks_uri registration advertises.
    for (const url of ["/api/lti/jwks", "/.well-known/jwks.json"]) {
      const jwksRes = await tool.inject({ method: "GET", url });
      const keySet = jose.createLocalJWKSet(jwksRes.json());
      const { payload } = await jose.jwtVerify(jwt, keySet, {
        issuer: fixture.audience,
        audience: fixture.issuer,
      });
      expect(payload["https://purl.imsglobal.org/spec/lti/claim/message_type"]).toBe(
        "LtiDeepLinkingResponse",
      );
      expect(payload["https://purl.imsglobal.org/spec/lti-dl/claim/data"]).toBe("opaque-dl-data-1");
    }
  });

  it("deep-linking selection without a verified launch session is refused", async () => {
    const unauthenticated = await tool.inject({
      method: "POST",
      url: "/api/lti/deeplinking/select",
      payload: {
        content_items: [{ type: "ltiResourceLink", url: "https://aivo.example/learn/l1" }],
      },
    });
    expect(unauthenticated.statusCode).toBe(401);
    expect(unauthenticated.json()).toMatchObject({ error: "missing_deep_link_session" });

    // The pre-BX11 body contract (caller names the platform) is a hard 400.
    const pinned = await tool.inject({
      method: "POST",
      url: "/api/lti/deeplinking/select",
      payload: {
        deployment_id: "1:abc",
        issuer: fixture.issuer,
        audience: fixture.audience,
        content_items: [{ type: "ltiResourceLink", url: "https://aivo.example/learn/l1" }],
      },
    });
    expect(pinned.statusCode).toBe(400);
    expect(pinned.json()).toMatchObject({ error: "platform_pinning_in_body" });
  });
});

describe("OAuth2 token endpoint (client_credentials + private_key_jwt)", () => {
  it("issues a scoped bearer for a valid client assertion and filters unsupported scopes", async () => {
    const assertion = await signAssertion(fixture.audience, assertKey1, "assert-1");
    const { statusCode, body } = await requestToken(
      assertion,
      `${NRPS_MEMBERSHIP_SCOPE} ${AGS_SCORE_SCOPE} https://example.com/not-a-real-scope`,
    );
    expect(statusCode).toBe(200);
    expect(body.token_type).toBe("Bearer");
    expect(body.expires_in).toBe(3600);
    expect(body.scope.split(" ").sort()).toEqual([NRPS_MEMBERSHIP_SCOPE, AGS_SCORE_SCOPE].sort());
    expect(typeof body.access_token).toBe("string");
  });

  it("rejects an assertion signed with the wrong key", async () => {
    const assertion = await signAssertion(fixture.audience, wrongKey, "assert-1");
    const { statusCode, body } = await requestToken(assertion, NRPS_MEMBERSHIP_SCOPE);
    expect(statusCode).toBe(401);
    expect(body).toMatchObject({ error: "invalid_client" });
  });

  it("rejects an unregistered client_id", async () => {
    const assertion = await signAssertion("who-is-this", wrongKey, "assert-1");
    const { statusCode, body } = await requestToken(assertion, NRPS_MEMBERSHIP_SCOPE);
    expect(statusCode).toBe(401);
    expect(body).toMatchObject({ error: "invalid_client" });
  });

  it("rejects unsupported grant types and empty granted scope", async () => {
    const badGrant = await tool.inject({
      method: "POST",
      url: "/api/lti/token",
      payload: { grant_type: "authorization_code" },
    });
    expect(badGrant.statusCode).toBe(400);
    expect(badGrant.json()).toMatchObject({ error: "unsupported_grant_type" });

    const assertion = await signAssertion(fixture.audience, assertKey1, "assert-1");
    const { statusCode, body } = await requestToken(assertion, "https://example.com/nope");
    expect(statusCode).toBe(400);
    expect(body).toMatchObject({ error: "invalid_scope" });
  });
});

describe("NRPS memberships", () => {
  let contextRowId: string;
  let nrpsToken: string;
  let scoreOnlyToken: string;
  let otherPlatformToken: string;

  beforeAll(async () => {
    await performLaunch();
    const contexts = store.debugContexts();
    expect(contexts.length).toBeGreaterThan(0);
    contextRowId = contexts[0].id;

    nrpsToken = (
      await requestToken(
        await signAssertion(fixture.audience, assertKey1, "assert-1"),
        `${NRPS_MEMBERSHIP_SCOPE} ${AGS_SCORE_SCOPE}`,
      )
    ).body.access_token;
    scoreOnlyToken = (
      await requestToken(
        await signAssertion(fixture.audience, assertKey1, "assert-1"),
        AGS_SCORE_SCOPE,
      )
    ).body.access_token;
    otherPlatformToken = (
      await requestToken(
        await signAssertion(OTHER_CLIENT, assertKey2, "assert-2"),
        NRPS_MEMBERSHIP_SCOPE,
      )
    ).body.access_token;
  });

  it("returns the persisted roster as an IMS membership container", async () => {
    const res = await tool.inject({
      method: "GET",
      url: `/api/lti/nrps/contexts/${contextRowId}/memberships`,
      headers: { authorization: `Bearer ${nrpsToken}` },
    });
    expect(res.statusCode).toBe(200);
    expect(res.headers["content-type"]).toContain(
      "application/vnd.ims.lti-nrps.v2.membershipcontainer+json",
    );
    const body = res.json() as {
      context: { id: string; title?: string };
      members: Array<{ user_id: string; roles: string[]; status: string; email?: string }>;
    };
    expect(body.context.id).toBe("course-101");
    const member = body.members.find((m) => m.user_id === "user-fixture-1");
    expect(member).toBeTruthy();
    expect(member!.status).toBe("Active");
    expect(member!.roles).toContain(
      "http://purl.imsglobal.org/vocab/lis/v2/membership#Instructor",
    );
    expect(member!.email).toBe("instructor@example.edu");
  });

  it("rejects requests without a token (403)", async () => {
    const res = await tool.inject({
      method: "GET",
      url: `/api/lti/nrps/contexts/${contextRowId}/memberships`,
    });
    expect(res.statusCode).toBe(403);
    expect(res.json()).toMatchObject({ error: "missing_access_token" });
  });

  it("rejects a garbage bearer (401) and a token lacking the NRPS scope (403)", async () => {
    const invalid = await tool.inject({
      method: "GET",
      url: `/api/lti/nrps/contexts/${contextRowId}/memberships`,
      headers: { authorization: "Bearer not-a-token" },
    });
    expect(invalid.statusCode).toBe(401);

    const wrongScope = await tool.inject({
      method: "GET",
      url: `/api/lti/nrps/contexts/${contextRowId}/memberships`,
      headers: { authorization: `Bearer ${scoreOnlyToken}` },
    });
    expect(wrongScope.statusCode).toBe(403);
    expect(wrongScope.json()).toMatchObject({ error: "insufficient_scope" });
  });

  it("never serves a context to a different platform (404), nor unknown contexts", async () => {
    const crossPlatform = await tool.inject({
      method: "GET",
      url: `/api/lti/nrps/contexts/${contextRowId}/memberships`,
      headers: { authorization: `Bearer ${otherPlatformToken}` },
    });
    expect(crossPlatform.statusCode).toBe(404);

    const unknown = await tool.inject({
      method: "GET",
      url: "/api/lti/nrps/contexts/00000000-0000-0000-0000-00000000dead/memberships",
      headers: { authorization: `Bearer ${nrpsToken}` },
    });
    expect(unknown.statusCode).toBe(404);
  });
});

// Auth gating only: this tool app runs without a db, so a caller that passes
// auth stops at the platform-resolution step (400 missing_parameters) and no
// score is ever posted. The origin / mint / post path is covered by
// src/__tests__/lti-ags-origin.test.ts and ags-passback.test.ts (G-017).
describe("AGS score write-back auth", () => {
  const scorePayload = (over: Record<string, unknown> = {}) => ({
    lineitem_url: `${stubBase}/lineitems/42`,
    score: 90,
    max_score: 100,
    user_id: "user-fixture-1",
    ...over,
  });

  it("accepts an LTI client-credentials bearer carrying the score scope", async () => {
    const token = (
      await requestToken(
        await signAssertion(fixture.audience, assertKey1, "assert-1"),
        AGS_SCORE_SCOPE,
      )
    ).body.access_token;
    const before = scoresPosted.length;
    const res = await tool.inject({
      method: "POST",
      url: "/api/lti/ags/score",
      headers: { authorization: `Bearer ${token}` },
      payload: scorePayload(),
    });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ error: "missing_parameters" });
    expect(scoresPosted.length).toBe(before);

    // An LTI-bearer caller never supplies the outbound credential itself.
    const own = await tool.inject({
      method: "POST",
      url: "/api/lti/ags/score",
      headers: { authorization: `Bearer ${token}` },
      payload: scorePayload({ access_token: "platform-access-token" }),
    });
    expect(own.statusCode).toBe(403);
    expect(own.json()).toMatchObject({ error: "access_token_not_allowed" });
    expect(scoresPosted.length).toBe(before);
  });

  it("rejects an LTI bearer WITHOUT the score scope", async () => {
    const token = (
      await requestToken(
        await signAssertion(fixture.audience, assertKey1, "assert-1"),
        NRPS_MEMBERSHIP_SCOPE,
      )
    ).body.access_token;
    const res = await tool.inject({
      method: "POST",
      url: "/api/lti/ags/score",
      headers: { authorization: `Bearer ${token}` },
      payload: scorePayload(),
    });
    expect(res.statusCode).toBe(403);
    expect(res.json()).toMatchObject({ error: "insufficient_scope" });
  });

  it("still rejects role-forbidden identity JWTs (LEARNER) and accepts teachers", async () => {
    const learner = await signJWT({ sub: "l-1", tenantId: "t-1", role: "LEARNER" });
    const forbidden = await tool.inject({
      method: "POST",
      url: "/api/lti/ags/score",
      headers: { authorization: `Bearer ${learner}` },
      payload: scorePayload(),
    });
    expect(forbidden.statusCode).toBe(403);

    const teacher = await signJWT({ sub: "t-9", tenantId: "t-1", role: "TEACHER" });
    const allowed = await tool.inject({
      method: "POST",
      url: "/api/lti/ags/score",
      headers: { authorization: `Bearer ${teacher}` },
      payload: scorePayload(),
    });
    expect(allowed.statusCode).toBe(400);
    expect(allowed.json()).toMatchObject({ error: "missing_parameters" });
  });

  it("authenticates the internal service-token path (platform resolution is next)", async () => {
    process.env.INTERNAL_SERVICE_TOKEN = "svc-secret-1";
    const res = await tool.inject({
      method: "POST",
      url: "/api/lti/ags/score",
      headers: { "x-service-token": "svc-secret-1" },
      payload: scorePayload({ access_token: "platform-access-token" }),
    });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ error: "missing_parameters" });
    delete process.env.INTERNAL_SERVICE_TOKEN;
  });
});
