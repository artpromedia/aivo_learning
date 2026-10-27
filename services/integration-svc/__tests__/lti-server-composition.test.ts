/**
 * BX11 — the real LMS flow through the REAL server composition.
 *
 * server.ts registers the secured registrar (registerLtiRoutes) BEFORE the
 * public OIDC registrar, and route ownership is decided by registration
 * order. Before BX11 that order handed /api/lti/login to a DB-backed leg
 * whose state nothing consumed, and the launch demanded verification
 * material in the body that no LMS sends — so a genuine launch could never
 * succeed. This drives buildApp() exactly as production wires it: the
 * platform's login GET, then its form_post of id_token + state to the
 * redirect_uri AIVO sent.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as jose from "jose";
import Fastify, { type FastifyInstance } from "fastify";
import { buildApp } from "../src/index.js";
import { createMemoryLtiStore } from "../src/lti/store.js";
import { createMemoryJitProvisioner } from "../src/lti/jit-memory.js";
import { _resetJwksCache } from "../src/lti/jwks-cache.js";

const ISSUER = "https://canvas.example.edu";
const CLIENT_ID = "aivo-canvas-client";
const DEPLOYMENT = "dep-registered-1";

let platform: FastifyInstance;
let app: FastifyInstance;
let platformKey: jose.CryptoKey;
const store = createMemoryLtiStore();
const jit = createMemoryJitProvisioner();
const savedFlag = process.env.AIVO_FEATURE_LTI_13;

beforeAll(async () => {
  process.env.AIVO_FEATURE_LTI_13 = "true";
  process.env.APP_URL = "https://app.aivo.example";
  _resetJwksCache();
  const pair = await jose.generateKeyPair("RS256", { extractable: true });
  platformKey = pair.privateKey as jose.CryptoKey;
  const pub = { ...(await jose.exportJWK(pair.publicKey)), kid: "canvas-1", alg: "RS256", use: "sig" };
  platform = Fastify();
  platform.get("/jwks", async () => ({ keys: [pub] }));
  await platform.listen({ port: 0, host: "127.0.0.1" });
  const addr = platform.server.address();
  const base = `http://127.0.0.1:${typeof addr === "object" && addr ? addr.port : 0}`;
  store.registerPlatform({
    issuer: ISSUER,
    clientId: CLIENT_ID,
    jwksUrl: `${base}/jwks`,
    authTokenUrl: `${base}/token`,
    authLoginUrl: `${base}/auth`,
    tenantId: "00000000-0000-4000-8000-00000000d151",
    deployments: [DEPLOYMENT],
  });
  app = await buildApp({ skipAuth: true, db: null, ltiStore: store, ltiJit: jit });
  await app.ready();
});

afterAll(async () => {
  if (savedFlag === undefined) delete process.env.AIVO_FEATURE_LTI_13;
  else process.env.AIVO_FEATURE_LTI_13 = savedFlag;
  delete process.env.APP_URL;
  await app.close();
  await platform.close();
});

async function login(): Promise<{ state: string; nonce: string; redirectUri: string }> {
  const res = await app.inject({
    method: "POST",
    url: "/api/lti/login",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    payload: new URLSearchParams({
      iss: ISSUER,
      client_id: CLIENT_ID,
      login_hint: "canvas-user-9",
      target_link_uri: "https://app.aivo.example/learn",
      lti_deployment_id: DEPLOYMENT,
    }).toString(),
  });
  expect(res.statusCode).toBe(302);
  const loc = new URL(String(res.headers.location));
  return {
    state: loc.searchParams.get("state")!,
    nonce: loc.searchParams.get("nonce")!,
    redirectUri: loc.searchParams.get("redirect_uri")!,
  };
}

function idToken(nonce: string, deploymentId = DEPLOYMENT): Promise<string> {
  return new jose.SignJWT({
    nonce,
    "https://purl.imsglobal.org/spec/lti/claim/message_type": "LtiResourceLinkRequest",
    "https://purl.imsglobal.org/spec/lti/claim/version": "1.3.0",
    "https://purl.imsglobal.org/spec/lti/claim/deployment_id": deploymentId,
    "https://purl.imsglobal.org/spec/lti/claim/roles": [
      "http://purl.imsglobal.org/vocab/lis/v2/membership#Instructor",
    ],
    "https://purl.imsglobal.org/spec/lti/claim/context": { id: "course-1", title: "Grade 4 Math" },
    "https://purl.imsglobal.org/spec/lti/claim/resource_link": { id: "rl-1" },
  })
    .setProtectedHeader({ alg: "RS256", kid: "canvas-1" })
    .setIssuer(ISSUER)
    .setAudience(CLIENT_ID)
    .setSubject("canvas-user-9")
    .setIssuedAt()
    .setExpirationTime("5m")
    .sign(platformKey);
}

function formPost(url: string, fields: Record<string, string>) {
  return app.inject({
    method: "POST",
    url,
    headers: { "content-type": "application/x-www-form-urlencoded" },
    payload: new URLSearchParams(fields).toString(),
  });
}

describe("BX11 — genuine LMS launch through the production route wiring", () => {
  it("login sends the LAUNCH endpoint as redirect_uri and the form-posted launch succeeds", async () => {
    const { state, nonce, redirectUri } = await login();
    expect(redirectUri).toBe("https://app.aivo.example/api/lti/launch");
    const res = await formPost(new URL(redirectUri).pathname, { id_token: await idToken(nonce), state });
    expect(res.statusCode).toBe(302);
    const loc = new URL(String(res.headers.location));
    expect(loc.pathname).toBe("/api/integrations/lti/session");
    const session = jose.decodeJwt(loc.searchParams.get("aivo_lti_session")!);
    expect(session.role).toBe("TEACHER");
    expect(session.tenantId).toBe("00000000-0000-4000-8000-00000000d151");
    // IX04: the session names the JIT-linked AIVO user; the platform's own
    // user id travels as lti.platformSub.
    const linked = jit.linked("00000000-0000-4000-8000-00000000d151", ISSUER, "canvas-user-9");
    expect(linked).not.toBeNull();
    expect(session.sub).toBe(linked!.userId);
    expect((session.lti as { platformSub?: string }).platformSub).toBe("canvas-user-9");
  });

  it("a deployment the registration does not list is refused", async () => {
    const { state, nonce } = await login();
    const res = await formPost("/api/lti/launch", {
      id_token: await idToken(nonce, "dep-attacker-chosen"),
      state,
    });
    expect(res.statusCode).toBe(401);
    expect(res.json()).toMatchObject({ error: "unregistered_deployment" });
  });

  it("the old body contract is refused through the real wiring too", async () => {
    const { state, nonce } = await login();
    const res = await formPost("/api/lti/launch", {
      id_token: await idToken(nonce),
      state,
      platform_jwks_url: "https://attacker.example/jwks",
    });
    expect(res.statusCode).toBe(400);
    expect(res.json()).toMatchObject({ error: "platform_pinning_in_body" });
  });
});
