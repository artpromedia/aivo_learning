/**
 * IX04 stub LTI platform for the lti-* suites: an in-process Fastify
 * listener on 127.0.0.1 serving the platform's JWKS (launch id_tokens are
 * verified against it — BX11), its OpenID configuration and its Dynamic
 * Registration endpoint, plus helpers to sign launches the way an LMS does.
 *
 * The platform's ISSUER is an https identifier (`https://lms.stub.example`)
 * so AGS line items on that origin pass isAllowedAgsLineitemUrl; requests to
 * the issuer origin are routed to the loopback listener by `fetchImpl`.
 * Loopback endpoint URLs are accepted off-production only.
 */
import Fastify, { type FastifyInstance } from "fastify";
import * as jose from "jose";

export const STUB_ISSUER = "https://lms.stub.example";
export const PUBLIC_LOOKUP = async () => [{ address: "93.184.216.34", family: 4 }];

export interface StubPlatform {
  server: FastifyInstance;
  base: string;
  issuer: string;
  key: jose.CryptoKey;
  kid: string;
  /** Bodies + auth headers the registration endpoint received. */
  registrations: Array<{ body: Record<string, unknown>; authorization?: string }>;
  /** Next registration response (status + body). */
  registrationResponse: { status: number; body: unknown };
  /** Fields merged over the served OpenID configuration (negative tests). */
  configOverrides: Record<string, unknown>;
  /** fetch that routes the https issuer origin to the loopback listener. */
  fetchImpl: typeof fetch;
  close(): Promise<void>;
}

export async function startStubPlatform(opts: { issuer?: string } = {}): Promise<StubPlatform> {
  const issuer = opts.issuer ?? STUB_ISSUER;
  const pair = await jose.generateKeyPair("RS256", { extractable: true });
  const kid = "stub-platform-key";
  const pub = { ...(await jose.exportJWK(pair.publicKey)), kid, alg: "RS256", use: "sig" };
  const server = Fastify();
  const registrations: StubPlatform["registrations"] = [];
  const stub: Partial<StubPlatform> = {
    registrations,
    configOverrides: {},
    registrationResponse: {
      status: 200,
      body: {
        client_id: "stub-client-1",
        "https://purl.imsglobal.org/spec/lti-tool-configuration": { deployment_id: "stub-deployment-1" },
      },
    },
  };
  // Routes are declared before listen (Fastify refuses late routes); they
  // read the loopback base once the port is known.
  let base = "";
  server.get("/jwks", async () => ({ keys: [pub] }));
  server.get("/.well-known/openid-configuration", async () => ({
    issuer,
    authorization_endpoint: `${base}/auth`,
    token_endpoint: `${base}/token`,
    jwks_uri: `${base}/jwks`,
    registration_endpoint: `${base}/register`,
    ...stub.configOverrides,
  }));
  server.post("/register", async (req, reply) => {
    registrations.push({
      body: req.body as Record<string, unknown>,
      authorization: req.headers.authorization,
    });
    return reply.code(stub.registrationResponse!.status).send(stub.registrationResponse!.body);
  });
  await server.listen({ port: 0, host: "127.0.0.1" });
  const addr = server.server.address();
  base = `http://127.0.0.1:${typeof addr === "object" && addr ? addr.port : 0}`;

  const issuerOrigin = new URL(issuer).origin;
  const fetchImpl: typeof fetch = (input, init) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    const routed = url.startsWith(issuerOrigin) ? `${base}${url.slice(issuerOrigin.length)}` : url;
    return fetch(routed, init);
  };

  return Object.assign(stub, {
    server,
    base,
    issuer,
    key: pair.privateKey as jose.CryptoKey,
    kid,
    fetchImpl,
    close: () => server.close(),
  }) as StubPlatform;
}

export const LIS_INSTRUCTOR = "http://purl.imsglobal.org/vocab/lis/v2/membership#Instructor";
export const LIS_LEARNER = "http://purl.imsglobal.org/vocab/lis/v2/membership#Learner";
export const LIS_MENTOR = "http://purl.imsglobal.org/vocab/lis/v2/membership#Mentor";

export interface LaunchClaimsInput {
  sub: string;
  roles: string[];
  deploymentId: string;
  messageType?: "LtiResourceLinkRequest" | "LtiDeepLinkingRequest";
  context?: { id: string; title?: string } | null;
  resourceLink?: { id: string; title?: string } | null;
  email?: string;
  name?: string;
  extra?: Record<string, unknown>;
}

/** Sign an id_token for `clientId` exactly as the stub platform would. */
export function signLaunch(
  platform: StubPlatform,
  clientId: string,
  nonce: string,
  c: LaunchClaimsInput,
): Promise<string> {
  return new jose.SignJWT({
    nonce,
    "https://purl.imsglobal.org/spec/lti/claim/message_type": c.messageType ?? "LtiResourceLinkRequest",
    "https://purl.imsglobal.org/spec/lti/claim/version": "1.3.0",
    "https://purl.imsglobal.org/spec/lti/claim/deployment_id": c.deploymentId,
    "https://purl.imsglobal.org/spec/lti/claim/roles": c.roles,
    ...(c.context === null ? {} : { "https://purl.imsglobal.org/spec/lti/claim/context": c.context ?? { id: "course-1", title: "Grade 4 Math" } }),
    ...(c.resourceLink === null
      ? {}
      : { "https://purl.imsglobal.org/spec/lti/claim/resource_link": c.resourceLink ?? { id: "rl-1", title: "Fractions" } }),
    ...(c.email ? { email: c.email } : {}),
    ...(c.name ? { name: c.name } : {}),
    ...(c.extra ?? {}),
  })
    .setProtectedHeader({ alg: "RS256", kid: platform.kid })
    .setIssuer(platform.issuer)
    .setAudience(clientId)
    .setSubject(c.sub)
    .setIssuedAt()
    .setExpirationTime("5m")
    .sign(platform.key);
}

/** OIDC login leg → {state, nonce}. */
export async function oidcLogin(
  tool: FastifyInstance,
  issuer: string,
  clientId: string,
  target = "https://aivo.example/learn",
): Promise<{ state: string; nonce: string }> {
  const res = await tool.inject({
    method: "GET",
    url: `/api/lti/login?iss=${encodeURIComponent(issuer)}&client_id=${encodeURIComponent(clientId)}&login_hint=hint&target_link_uri=${encodeURIComponent(target)}`,
  });
  if (res.statusCode !== 302) throw new Error(`login failed: ${res.statusCode} ${res.body}`);
  const loc = new URL(String(res.headers.location));
  return { state: loc.searchParams.get("state")!, nonce: loc.searchParams.get("nonce")! };
}

/** The platform's form_post of id_token + state. */
export function formLaunch(tool: FastifyInstance, idToken: string, state: string) {
  return tool.inject({
    method: "POST",
    url: "/api/lti/launch",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    payload: new URLSearchParams({ id_token: idToken, state }).toString(),
  });
}

/** Full login → launch; returns the launch response. */
export async function launch(
  tool: FastifyInstance,
  platform: StubPlatform,
  clientId: string,
  c: LaunchClaimsInput,
) {
  const { state, nonce } = await oidcLogin(tool, platform.issuer, clientId);
  return formLaunch(tool, await signLaunch(platform, clientId, nonce, c), state);
}

/** Decode the aivo_lti_session / aivo_lti_deep_link off a launch redirect. */
export function launchTokens(location: string): {
  session: jose.JWTPayload & Record<string, any>;
  deepLink: string | null;
  next: string | null;
} {
  const url = new URL(location);
  return {
    session: jose.decodeJwt(url.searchParams.get("aivo_lti_session")!) as jose.JWTPayload & Record<string, any>,
    deepLink: url.searchParams.get("aivo_lti_deep_link"),
    next: url.searchParams.get("next"),
  };
}
