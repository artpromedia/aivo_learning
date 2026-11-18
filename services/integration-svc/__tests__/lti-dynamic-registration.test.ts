/**
 * IX04 §G1 — LTI 1.3 Dynamic Registration + the manual form's tool
 * configuration, against a stub platform.
 *
 * A district admin mints a single-use, tenant-bound registration URL; the
 * LMS opens it with its openid_configuration (+ registration_token); AIVO
 * fetches the configuration (SSRF-guarded), POSTs its tool registration,
 * and stores the returned client_id against the TOKEN's tenant — with the
 * platform's deployment registered (registered=true). Cross-tenant
 * re-registration stays refused; platform responses are never echoed.
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import Fastify, { type FastifyInstance } from "fastify";
import * as jose from "jose";
import { signJWT } from "@aivo/security";
import { registerLtiOidcRoutes, registerLtiRoutes } from "../src/routes/lti.js";
import { createMemoryLtiStore, type MemoryLtiStore } from "../src/lti/store.js";
import { createMemoryJitProvisioner } from "../src/lti/jit-memory.js";
import { _resetJwksCache } from "../src/lti/jwks-cache.js";
import {
  assertPlatformUrl,
  servedUnderIssuer,
  AIVO_TOOL_SCOPES,
} from "../src/routes/lti-dynamic-registration.js";
import {
  LIS_INSTRUCTOR,
  STUB_ISSUER,
  launch,
  startStubPlatform,
  type StubPlatform,
} from "./fixtures/lti/stub-platform.js";

const TENANT = "00000000-0000-4000-8000-0000000000d1";
const OTHER_TENANT = "00000000-0000-4000-8000-0000000000d2";
const DEV_SECRET = new TextEncoder().encode("lti-launch-dev-secret");
const lookup = async (host: string) =>
  host.endsWith(".private-dns.test")
    ? [{ address: "10.20.30.40", family: 4 }]
    : [{ address: "93.184.216.34", family: 4 }];

let platform: StubPlatform;
let tool: FastifyInstance;
let store: MemoryLtiStore;

async function buildTool(): Promise<void> {
  store = createMemoryLtiStore();
  tool = Fastify();
  registerLtiOidcRoutes(tool, undefined, { store, fetchImpl: platform.fetchImpl, outboundLookup: lookup });
  registerLtiRoutes(tool, undefined, { store, jit: createMemoryJitProvisioner(), outboundLookup: lookup });
  await tool.ready();
}

const bearer = async (role: string, tenantId: string | null = TENANT) =>
  `Bearer ${await signJWT({ sub: "00000000-0000-4000-8000-0000000000a0", role, ...(tenantId ? { tenantId } : {}) })}`;

async function mintRegistrationUrl(role = "DISTRICT_ADMIN", tenantId = TENANT, label?: string) {
  const res = await tool.inject({
    method: "POST",
    url: "/api/lti/dynamic-registration/tokens",
    headers: { authorization: await bearer(role, tenantId) },
    payload: label ? { label } : {},
  });
  return res;
}

function registrationToken(registrationUrl: string): string {
  return new URL(registrationUrl).searchParams.get("aivo_registration")!;
}

function register(token: string, extra: Record<string, string> = {}) {
  const q = new URLSearchParams({
    aivo_registration: token,
    openid_configuration: `${STUB_ISSUER}/.well-known/openid-configuration`,
    registration_token: "platform-reg-token-1",
    ...extra,
  });
  return tool.inject({ method: "GET", url: `/api/lti/register?${q.toString()}` });
}

beforeAll(async () => {
  _resetJwksCache();
  platform = await startStubPlatform();
});
afterAll(async () => {
  await platform.close();
});
beforeEach(async () => {
  platform.registrations.length = 0;
  platform.configOverrides = {};
  platform.registrationResponse = {
    status: 200,
    body: {
      client_id: "stub-client-1",
      "https://purl.imsglobal.org/spec/lti-tool-configuration": { deployment_id: "stub-deployment-1" },
    },
  };
  await buildTool();
});

describe("registration-token minting (district admin)", () => {
  it("only DISTRICT_ADMIN / PLATFORM_ADMIN with a tenant may mint", async () => {
    const none = await tool.inject({ method: "POST", url: "/api/lti/dynamic-registration/tokens", payload: {} });
    expect(none.statusCode).toBe(401);
    for (const role of ["TEACHER", "SCHOOL_ADMIN", "LEARNER"]) {
      expect((await mintRegistrationUrl(role)).statusCode).toBe(403);
    }
    const noTenant = await tool.inject({
      method: "POST",
      url: "/api/lti/dynamic-registration/tokens",
      headers: { authorization: await bearer("DISTRICT_ADMIN", null) },
      payload: {},
    });
    expect(noTenant.statusCode).toBe(400);
    expect((await mintRegistrationUrl("PLATFORM_ADMIN")).statusCode).toBe(201);
    const bad = await tool.inject({
      method: "POST",
      url: "/api/lti/dynamic-registration/tokens",
      headers: { authorization: await bearer("DISTRICT_ADMIN") },
      payload: { label: "x".repeat(201) },
    });
    expect(bad.statusCode).toBe(400);
  });

  it("returns a tenant-bound, 7-day, single-use registration URL", async () => {
    const res = await mintRegistrationUrl("DISTRICT_ADMIN", TENANT, "Canvas — district");
    expect(res.statusCode).toBe(201);
    const { registrationUrl, expiresAt } = res.json() as { registrationUrl: string; expiresAt: string };
    expect(new URL(registrationUrl).pathname).toBe("/api/lti/register");
    const claims = jose.decodeJwt(registrationToken(registrationUrl));
    expect(claims).toMatchObject({ use: "lti_dynreg", tenant_id: TENANT, label: "Canvas — district" });
    expect(typeof claims.jti).toBe("string");
    const ttl = (claims.exp! - claims.iat!) / 86_400;
    expect(ttl).toBeCloseTo(7, 1);
    expect(Date.parse(expiresAt)).toBe(claims.exp! * 1000);
  });
});

describe("tool configuration (manual registration form)", () => {
  it("serves the tool's endpoints to district/school admins only", async () => {
    const teacher = await tool.inject({ method: "GET", url: "/api/lti/tool-configuration", headers: { authorization: await bearer("TEACHER") } });
    expect(teacher.statusCode).toBe(403);
    const res = await tool.inject({ method: "GET", url: "/api/lti/tool-configuration", headers: { authorization: await bearer("SCHOOL_ADMIN") } });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual({
      toolName: "AIVO Learning",
      loginUrl: "http://localhost:5000/api/lti/login",
      launchUrl: "http://localhost:5000/api/lti/launch",
      redirectUris: ["http://localhost:5000/api/lti/launch"],
      jwksUrl: "http://localhost:5000/api/lti/jwks",
      deepLinkUrl: "http://localhost:5000/lti/deep-link",
      targetLinkUri: "http://localhost:5000/lti/launch",
      scopes: AIVO_TOOL_SCOPES,
      dynamicRegistration: { tokenEndpoint: "/api/lti/dynamic-registration/tokens" },
    });
  });
});

describe("GET /api/lti/register (IMS Dynamic Registration)", () => {
  it("registers the platform for the TOKEN's tenant and closes the LMS dialog", async () => {
    const token = registrationToken((await mintRegistrationUrl()).json().registrationUrl);
    const res = await register(token);
    expect(res.statusCode).toBe(200);
    expect(res.headers["content-type"]).toContain("text/html");
    expect(res.body).toContain('postMessage({subject:"org.imslti.dr.put"}, "*")');

    // The tool registration AIVO sent (contract §G1), with the platform's bearer.
    expect(platform.registrations).toHaveLength(1);
    const sent = platform.registrations[0];
    expect(sent.authorization).toBe("Bearer platform-reg-token-1");
    expect(sent.body).toEqual({
      application_type: "web",
      response_types: ["id_token"],
      grant_types: ["implicit", "client_credentials"],
      initiate_login_uri: "http://localhost:5000/api/lti/login",
      redirect_uris: ["http://localhost:5000/api/lti/launch"],
      client_name: "AIVO Learning",
      jwks_uri: "http://localhost:5000/api/lti/jwks",
      token_endpoint_auth_method: "private_key_jwt",
      scope: AIVO_TOOL_SCOPES.join(" "),
      "https://purl.imsglobal.org/spec/lti-tool-configuration": {
        domain: "localhost:5000",
        target_link_uri: "http://localhost:5000/lti/launch",
        claims: ["iss", "sub", "name", "email"],
        messages: [
          { type: "LtiResourceLinkRequest" },
          { type: "LtiDeepLinkingRequest", target_link_uri: "http://localhost:5000/lti/deep-link" },
        ],
      },
    });

    const [registered] = await store.findPlatforms({ issuer: STUB_ISSUER, clientId: "stub-client-1" });
    expect(registered).toMatchObject({
      tenantId: TENANT,
      issuer: STUB_ISSUER,
      clientId: "stub-client-1",
      jwksUrl: `${platform.base}/jwks`,
      authTokenUrl: `${platform.base}/token`,
      authLoginUrl: `${platform.base}/auth`,
    });
    expect(store.debugDeployments(registered.id)).toEqual(["stub-deployment-1"]);

    // The registration is the launch authority from now on: any teacher in
    // the district launches through it; an unlisted deployment is refused.
    const ok = await launch(tool, platform, "stub-client-1", {
      sub: "teacher-1", roles: [LIS_INSTRUCTOR], deploymentId: "stub-deployment-1",
    });
    expect(ok.statusCode).toBe(302);
    const foreign = await launch(tool, platform, "stub-client-1", {
      sub: "teacher-2", roles: [LIS_INSTRUCTOR], deploymentId: "dep-not-registered",
    });
    expect(foreign.statusCode).toBe(401);
    expect(foreign.json()).toMatchObject({ error: "unregistered_deployment" });
  });

  it("a registration URL works once; the replay never reaches the platform", async () => {
    const token = registrationToken((await mintRegistrationUrl()).json().registrationUrl);
    expect((await register(token)).statusCode).toBe(200);
    const replay = await register(token);
    expect(replay.statusCode).toBe(409);
    expect(replay.body).toContain("registration_token_used");
    expect(platform.registrations).toHaveLength(1);
  });

  it("refuses forged, foreign-use and expired registration tokens", async () => {
    const wrongKey = await new jose.SignJWT({ use: "lti_dynreg", tenant_id: TENANT })
      .setProtectedHeader({ alg: "HS256" }).setJti("j1").setIssuedAt().setExpirationTime("1h")
      .sign(new TextEncoder().encode("attacker-secret"));
    const deepLinkUse = await new jose.SignJWT({ use: "lti_deep_link", tenant_id: TENANT })
      .setProtectedHeader({ alg: "HS256" }).setJti("j2").setIssuedAt().setExpirationTime("1h").sign(DEV_SECRET);
    const expired = await new jose.SignJWT({ use: "lti_dynreg", tenant_id: TENANT })
      .setProtectedHeader({ alg: "HS256" }).setJti("j3").setIssuedAt().setExpirationTime("-1m").sign(DEV_SECRET);
    const noTenant = await new jose.SignJWT({ use: "lti_dynreg" })
      .setProtectedHeader({ alg: "HS256" }).setJti("j4").setIssuedAt().setExpirationTime("1h").sign(DEV_SECRET);
    for (const t of [wrongKey, deepLinkUse, expired, noTenant, "garbage"]) {
      const res = await register(t);
      expect(res.statusCode).toBe(401);
      expect(res.body).toContain("registration_token_invalid");
    }
    expect(platform.registrations).toHaveLength(0);
  });

  it("refuses unsafe or inconsistent OpenID configurations before registering", async () => {
    const cases: Array<{ extra?: Record<string, string>; overrides?: Record<string, unknown> }> = [
      // plain http on a non-loopback host
      { extra: { openid_configuration: "http://lms.stub.example/.well-known/openid-configuration" } },
      // a name resolving to a private address
      { extra: { openid_configuration: "https://lms.private-dns.test/.well-known/openid-configuration" } },
      // served from somewhere other than under the issuer it names
      { extra: { openid_configuration: `${platform.base}/.well-known/openid-configuration` } },
      // an endpoint on a private address / internal host
      { overrides: { registration_endpoint: "https://10.0.0.5/register" } },
      { overrides: { token_endpoint: "https://metadata.internal/token" } },
      { overrides: { jwks_uri: "http://jwks.example/keys" } },
      // a missing endpoint
      { overrides: { authorization_endpoint: undefined } },
    ];
    for (const c of cases) {
      platform.configOverrides = c.overrides ?? {};
      const token = registrationToken((await mintRegistrationUrl()).json().registrationUrl);
      const res = await register(token, c.extra ?? {});
      expect(res.statusCode, JSON.stringify(c)).toBe(400);
      expect(res.body).toContain("openid_configuration_invalid");
    }
    expect(platform.registrations).toHaveLength(0);
    expect(await store.findPlatforms({ issuer: STUB_ISSUER })).toEqual([]);
  });

  it("a platform refusal is a 502 page that never echoes the platform's response", async () => {
    platform.registrationResponse = { status: 400, body: { error: "SECRET-PLATFORM-DETAIL" } };
    let token = registrationToken((await mintRegistrationUrl()).json().registrationUrl);
    let res = await register(token);
    expect(res.statusCode).toBe(502);
    expect(res.body).toContain("platform_registration_failed");
    expect(res.body).not.toContain("SECRET-PLATFORM-DETAIL");

    platform.registrationResponse = { status: 200, body: { note: "SECRET-PLATFORM-DETAIL" } };
    token = registrationToken((await mintRegistrationUrl()).json().registrationUrl);
    res = await register(token);
    expect(res.statusCode).toBe(502);
    expect(res.body).not.toContain("SECRET-PLATFORM-DETAIL");
  });

  it("omits the platform bearer when the LMS sent no registration_token", async () => {
    const token = registrationToken((await mintRegistrationUrl()).json().registrationUrl);
    const q = new URLSearchParams({
      aivo_registration: token,
      openid_configuration: `${STUB_ISSUER}/.well-known/openid-configuration`,
    });
    const res = await tool.inject({ method: "GET", url: `/api/lti/register?${q.toString()}` });
    expect(res.statusCode).toBe(200);
    expect(platform.registrations[0].authorization).toBeUndefined();
  });

  it("cross-tenant re-registration of the same platform client is still refused", async () => {
    store.registerPlatform({
      issuer: STUB_ISSUER,
      clientId: "stub-client-1",
      jwksUrl: "https://lms.stub.example/jwks",
      authTokenUrl: "https://lms.stub.example/token",
      authLoginUrl: "https://lms.stub.example/auth",
      tenantId: OTHER_TENANT,
    });
    const token = registrationToken((await mintRegistrationUrl()).json().registrationUrl);
    const res = await register(token);
    expect(res.statusCode).toBe(409);
    expect(res.body).toContain("platform_owned_by_another_tenant");
    const [p] = await store.findPlatforms({ issuer: STUB_ISSUER, clientId: "stub-client-1" });
    expect(p.tenantId).toBe(OTHER_TENANT);
    expect(p.jwksUrl).toBe("https://lms.stub.example/jwks");
  });

  it("is gated on the lti13 flag", async () => {
    const saved = process.env.AIVO_FEATURE_LTI_13;
    // Minted while the flag is on: the token route is gated on lti13 too, so a
    // token cannot be minted once the flag is off.
    const token = registrationToken((await mintRegistrationUrl()).json().registrationUrl);
    process.env.AIVO_FEATURE_LTI_13 = "false";
    try {
      const mintWhileOff = await mintRegistrationUrl();
      expect(mintWhileOff.statusCode).toBe(409);
      expect(mintWhileOff.json()).toMatchObject({ error: "feature_disabled" });
      const res = await register(token);
      expect(res.statusCode).toBe(409);
      expect(res.json()).toMatchObject({ error: "feature_disabled" });
    } finally {
      process.env.AIVO_FEATURE_LTI_13 = saved;
    }
  });
});

describe("platform URL guard", () => {
  it("accepts loopback stubs off-production only", async () => {
    await expect(assertPlatformUrl("http://127.0.0.1:9/x", lookup)).resolves.toBeTruthy();
    const saved = process.env.NODE_ENV;
    for (const env of ["production", "staging"]) {
      process.env.NODE_ENV = env;
      try {
        await expect(assertPlatformUrl("http://127.0.0.1:9/x", lookup)).rejects.toBeTruthy();
        await expect(assertPlatformUrl("https://localhost/x", lookup)).rejects.toBeTruthy();
        await expect(assertPlatformUrl("https://lms.example/x", lookup)).resolves.toBeTruthy();
      } finally {
        process.env.NODE_ENV = saved;
      }
    }
    await expect(assertPlatformUrl("https://user:pw@lms.example/x", lookup)).rejects.toBeTruthy();
  });

  it("the configuration must be served under its issuer on a path boundary", () => {
    expect(servedUnderIssuer("https://lms.example/.well-known/openid-configuration", "https://lms.example")).toBe(true);
    expect(servedUnderIssuer("https://lms.example/api/lti/openid", "https://lms.example/")).toBe(true);
    expect(servedUnderIssuer("https://lms.example.attacker.net/.well-known", "https://lms.example")).toBe(false);
    expect(servedUnderIssuer("https://other.example/.well-known", "https://lms.example")).toBe(false);
  });
});
