import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { randomUUID } from "node:crypto";
import * as jose from "jose";
import { validateLtiLaunch, type LtiLaunchPayload } from "../services/lti13-launch-validator.js";
import { getRemoteJwks } from "../lti/jwks-cache.js";
import { mapLisRolesToAivoRole, type AivoRole } from "../lti/role-mapping.js";
import {
  getCurrentLtiSigningKey,
  getLtiPublicJwks,
  ltiToolIssuer,
  filterSupportedScopes,
  mintLtiAccessToken,
  verifyLtiAccessToken,
  NRPS_MEMBERSHIP_SCOPE,
  AGS_SCORE_SCOPE,
} from "../lti/keys.js";
import { resolveLtiStore, type LtiRuntimeStore } from "../lti/store.js";
import { requireFeature } from "../lib/feature-gate.js";
import { verifyJWT } from "@aivo/security";
import { audited } from "@aivo/audit-client";
import {
  upsertAgsLineitem,
  registerPlatform,
  listPlatforms,
  updatePlatform,
  deletePlatform,
  UnregisteredPlatformError,
  PlatformNotFoundError,
  type LtiDb,
} from "../lti/persistence.js";

// Secret used to sign the short-lived aivo_lti_session token handed to the web
// app after a validated LTI launch (consumed by apps/web
// /api/integrations/lti/session), and the OIDC login `state`. Signing with the
// public dev fallback in production would let anyone forge a launch session,
// so fail fast at import.
const LTI_SESSION_DEV_SECRET = "lti-launch-dev-secret";
if (process.env.NODE_ENV === "production" && !process.env.LTI_SESSION_SECRET) {
  throw new Error(
    "integration-svc: LTI_SESSION_SECRET must be set in production — refusing to sign LTI sessions with the public dev secret.",
  );
}
const LTI_SESSION_SECRET = process.env.LTI_SESSION_SECRET || LTI_SESSION_DEV_SECRET;
const sessionSecretBytes = () => new TextEncoder().encode(LTI_SESSION_SECRET);

/** Single-use login secrets (nonce + state) live this long — IMS suggests minutes, we use 10. */
const OIDC_SECRET_TTL_MS = 10 * 60 * 1000;
const STATE_TOKEN_USE = "lti_oidc_state";

const PLATFORM_REGISTRATION_ROLES = new Set(["PLATFORM_ADMIN", "DISTRICT_ADMIN", "SCHOOL_ADMIN"]);
const AGS_WRITE_ROLES = new Set([
  "PLATFORM_ADMIN",
  "DISTRICT_ADMIN",
  "SCHOOL_ADMIN",
  "TEACHER",
  "service",
]);

/**
 * Guard the AGS score write-back endpoint. AIVO posts grades into a remote
 * LMS line item, so the caller must be one of:
 *   1. a trusted internal service (INTERNAL_SERVICE_TOKEN via `x-service-token`),
 *   2. an LMS presenting a bearer minted by POST /api/lti/token carrying the
 *      AGS score scope (the IMS client-credentials path), or
 *   3. an authenticated teacher/admin JWT (identity-svc).
 * Without this guard anyone reachable can write fake scores into a connected
 * platform.
 */
async function requireAgsScoreAccess(
  req: { headers: Record<string, unknown> },
  reply: { code: (n: number) => { send: (b: unknown) => unknown } },
): Promise<{ sub: string; role: string; tenantId: string } | null> {
  const expected = process.env.INTERNAL_SERVICE_TOKEN ?? "";
  const presented = req.headers["x-service-token"];
  if (expected && typeof presented === "string" && presented === expected) {
    return { sub: "internal-service", role: "service", tenantId: "" };
  }
  const auth = req.headers["authorization"];
  if (typeof auth !== "string" || !auth.startsWith("Bearer ")) {
    reply.code(401).send({ error: "Missing authorization or service token" });
    return null;
  }
  const bearer = auth.slice(7);

  // LTI client-credentials bearer (minted by POST /api/lti/token). Scope-gated:
  // only tokens granted the AGS score scope may write.
  const ltiClaims = await verifyLtiAccessToken(bearer);
  if (ltiClaims) {
    if (!ltiClaims.scopes.includes(AGS_SCORE_SCOPE)) {
      reply.code(403).send({ error: "insufficient_scope", required: AGS_SCORE_SCOPE });
      return null;
    }
    return {
      sub: `lti-platform:${ltiClaims.clientId}`,
      role: "service",
      tenantId: ltiClaims.tenantId ?? "",
    };
  }

  try {
    const payload = (await verifyJWT(bearer)) as {
      sub: string;
      role: string;
      tenantId?: string;
    };
    if (!AGS_WRITE_ROLES.has(payload.role)) {
      reply.code(403).send({ error: "AGS score write requires teacher or admin role" });
      return null;
    }
    return { sub: payload.sub, role: payload.role, tenantId: payload.tenantId ?? "" };
  } catch {
    reply.code(401).send({ error: "Invalid token" });
    return null;
  }
}

/**
 * Authenticate an admin caller for platform-registration endpoints. Returns the
 * verified claims, or null after sending a 401/403 (caller should return).
 */
async function requirePlatformAdmin(
  req: { headers: Record<string, unknown> },
  reply: { code: (n: number) => { send: (b: unknown) => unknown } },
): Promise<{ sub: string; role: string; tenantId: string } | null> {
  const auth = req.headers["authorization"];
  if (typeof auth !== "string" || !auth.startsWith("Bearer ")) {
    reply.code(401).send({ error: "Missing authorization header" });
    return null;
  }
  try {
    const payload = (await verifyJWT(auth.slice(7))) as {
      sub: string;
      role: string;
      tenantId?: string;
    };
    if (!PLATFORM_REGISTRATION_ROLES.has(payload.role)) {
      reply.code(403).send({ error: "Admin access required" });
      return null;
    }
    return { sub: payload.sub, role: payload.role, tenantId: payload.tenantId ?? "" };
  } catch {
    reply.code(401).send({ error: "Invalid token" });
    return null;
  }
}

/**
 * LTI 1.3 tool implementation — the complete protocol surface:
 *
 *   - GET/POST /api/lti/login  — OIDC third-party-initiated login (§5.1.1):
 *     validates the issuer against the tenant's registered platforms, mints a
 *     single-use signed `state` + stored `nonce`, and 302-redirects to the
 *     platform's authentication endpoint (`auth_login_url` on the
 *     registration).
 *   - POST /api/lti/launch     — id_token verification against the platform
 *     JWKS, state + nonce single-use replay protection, role mapping,
 *     context / resource-link / roster persistence, then a redirect into the
 *     web app's session-exchange route with a short-lived aivo_lti_session.
 *   - GET /.well-known/jwks.json (+ /api/lti/jwks) — AIVO's public keys.
 *   - POST /api/lti/deeplinking/select — signed DeepLinkingResponse (current key).
 *   - POST /api/lti/token      — OAuth2 client-credentials with private_key_jwt
 *     client assertion; issues the scoped bearers that protect AGS + NRPS.
 *   - GET /api/lti/nrps/contexts/:contextId/memberships — NRPS v2 roster.
 *   - POST /api/lti/ags/score  — AGS score write-back (service / LTI bearer /
 *     teacher-admin JWT).
 *
 * The original `/api/lti/validate` route is kept for the existing
 * fixture-driven contract test.
 *
 * Persistence: when a Drizzle `db` handle is supplied everything is written
 * into the migration-0045/0154 tables (lti_platforms → lti_deployments →
 * lti_contexts → lti_resource_links / lti_context_memberships /
 * lti_oidc_nonces, and lti_ags_lineitems on score write-back). Without a `db`
 * an in-memory store with the same contract backs the protocol (stateless
 * dev / unit tests). Launches for an unregistered platform are rejected in
 * both modes.
 *
 * Feature gating: every runtime protocol leg is behind the `lti13`
 * enterprise flag (AIVO_FEATURE_LTI_13) and returns
 * 409 {error:"feature_disabled"} while it is off. Platform registration CRUD
 * intentionally stays available so operators can configure an LMS before
 * enabling the feature.
 */

interface LaunchClaims extends jose.JWTPayload {
  "https://purl.imsglobal.org/spec/lti/claim/deployment_id"?: string;
  "https://purl.imsglobal.org/spec/lti/claim/message_type"?: string;
  "https://purl.imsglobal.org/spec/lti/claim/version"?: string;
  "https://purl.imsglobal.org/spec/lti/claim/target_link_uri"?: string;
  "https://purl.imsglobal.org/spec/lti/claim/roles"?: string[];
  "https://purl.imsglobal.org/spec/lti/claim/context"?: {
    id?: string;
    label?: string;
    title?: string;
  };
  "https://purl.imsglobal.org/spec/lti/claim/resource_link"?: {
    id?: string;
    title?: string;
  };
  email?: string;
  name?: string;
  nonce?: string;
}

async function verifyLaunchJwt(
  idToken: string,
  platformJwksUrl: string,
  expectedIssuer: string,
  expectedAudience: string,
): Promise<LaunchClaims> {
  const jwks = await getRemoteJwks(platformJwksUrl);
  const { payload } = await jose.jwtVerify(idToken, jwks, {
    issuer: expectedIssuer,
    audience: expectedAudience,
  });
  return payload as LaunchClaims;
}

/** Platforms POST login/launch params as application/x-www-form-urlencoded. */
function ensureFormBodyParser(app: FastifyInstance): void {
  if (app.hasContentTypeParser("application/x-www-form-urlencoded")) return;
  app.addContentTypeParser(
    "application/x-www-form-urlencoded",
    { parseAs: "string" },
    (_req, body, done) => {
      try {
        done(null, Object.fromEntries(new URLSearchParams(String(body))));
      } catch (err) {
        done(err as Error, undefined);
      }
    },
  );
}

/**
 * A launch target must be a path within AIVO (or, when
 * LTI_TOOL_TARGET_ORIGINS is configured, an absolute URL on one of those
 * origins). Rejecting foreign origins keeps the login endpoint from being an
 * open redirector.
 */
function isAllowedTargetLinkUri(target: string): boolean {
  if (target.startsWith("/") && !target.startsWith("//")) return true;
  let url: URL;
  try {
    url = new URL(target);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return false;
  const allowed = (process.env.LTI_TOOL_TARGET_ORIGINS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  if (allowed.length > 0) return allowed.includes(url.origin);
  return true;
}

function webAppBaseUrl(): string {
  return (process.env.APP_URL ?? "http://localhost:5000").replace(/\/+$/, "");
}

/** Absolute redirect_uri for the OIDC auth request (relative targets resolve against the web app). */
function resolveRedirectUri(target: string): string {
  if (!target.startsWith("/")) return target;
  return `${webAppBaseUrl()}${target}`;
}

/** Reduce an absolute in-app URL to a path the web session-exchange can forward to. */
function toForwardPath(target: string): string {
  if (target.startsWith("/") && !target.startsWith("//")) return target;
  try {
    const url = new URL(target);
    return `${url.pathname}${url.search}` || "/";
  } catch {
    return "/";
  }
}

interface LoginParams {
  iss?: string;
  login_hint?: string;
  target_link_uri?: string;
  client_id?: string;
  lti_message_hint?: string;
  lti_deployment_id?: string;
}

/**
 * Public LTI 1.3 protocol endpoints that authenticate per-protocol (client
 * assertions / LTI bearers) rather than with an AIVO identity JWT. Registered
 * on the outer app in server.ts, outside the enterprise auth hook — the same
 * self-authenticating posture the connector routes use.
 */
export function registerLtiOidcRoutes(
  app: FastifyInstance,
  db?: LtiDb,
  opts: { store?: LtiRuntimeStore } = {},
): void {
  const store = resolveLtiStore(db, opts.store);
  ensureFormBodyParser(app);

  /**
   * GET/POST /api/lti/login — OIDC third-party-initiated login (IMS Security
   * Framework §5.1.1). The platform sends the browser here first; we answer
   * with a 302 to the platform's authentication endpoint carrying:
   *   scope=openid  response_type=id_token  response_mode=form_post
   *   prompt=none   client_id  redirect_uri  state  nonce  login_hint
   *   (+ lti_message_hint passthrough when the platform sent one)
   *
   * `iss` must match a registered platform (unknown issuers are rejected);
   * `state` is a signed single-use token and `nonce` is stored single-use —
   * the launch leg consumes both, so neither can be replayed.
   */
  const loginHandler = async (
    request: FastifyRequest,
    reply: FastifyReply,
  ): Promise<unknown> => {
    const params: LoginParams = {
      ...((request.query as LoginParams) ?? {}),
      ...(typeof request.body === "object" && request.body !== null
        ? (request.body as LoginParams)
        : {}),
    };
    const missing = (["iss", "login_hint", "target_link_uri"] as const).filter(
      (k) => typeof params[k] !== "string" || !params[k]!.trim(),
    );
    if (missing.length > 0) {
      return reply.code(400).send({ error: "missing_login_parameters", missing });
    }
    const iss = params.iss!.trim();
    const targetLinkUri = params.target_link_uri!.trim();

    const platforms = await store.findPlatforms({
      issuer: iss,
      clientId: params.client_id?.trim() || undefined,
    });
    if (platforms.length === 0) {
      request.log?.warn({ iss, clientId: params.client_id }, "LTI login from unknown issuer");
      return reply.code(403).send({ error: "unregistered_platform" });
    }
    if (platforms.length > 1) {
      // Same issuer registered under multiple client_ids (e.g. cloud Canvas):
      // the platform must disambiguate with client_id per §5.1.1.2.
      return reply.code(400).send({ error: "client_id_required" });
    }
    const platform = platforms[0];

    if (!isAllowedTargetLinkUri(targetLinkUri)) {
      return reply.code(400).send({ error: "invalid_target_link_uri" });
    }

    const nonce = randomUUID();
    const stateId = randomUUID();
    await store.issueOidcSecret({
      kind: "nonce",
      value: nonce,
      issuer: platform.issuer,
      clientId: platform.clientId,
      ttlMs: OIDC_SECRET_TTL_MS,
    });
    await store.issueOidcSecret({
      kind: "state",
      value: stateId,
      issuer: platform.issuer,
      clientId: platform.clientId,
      ttlMs: OIDC_SECRET_TTL_MS,
    });
    const state = await new jose.SignJWT({
      use: STATE_TOKEN_USE,
      platform_iss: platform.issuer,
      client_id: platform.clientId,
    })
      .setProtectedHeader({ alg: "HS256" })
      .setJti(stateId)
      .setIssuedAt()
      .setExpirationTime("10m")
      .sign(sessionSecretBytes());

    const auth = new URLSearchParams({
      scope: "openid",
      response_type: "id_token",
      response_mode: "form_post",
      prompt: "none",
      client_id: platform.clientId,
      redirect_uri: resolveRedirectUri(targetLinkUri),
      state,
      nonce,
      login_hint: params.login_hint!,
    });
    if (params.lti_message_hint) auth.set("lti_message_hint", params.lti_message_hint);

    const sep = platform.authLoginUrl.includes("?") ? "&" : "?";
    request.log?.info(
      { event: "lti.login.initiated", issuer: platform.issuer, clientId: platform.clientId },
      "LTI OIDC login initiated",
    );
    return reply.redirect(`${platform.authLoginUrl}${sep}${auth.toString()}`);
  };

  app.get("/api/lti/login", { preHandler: requireFeature("lti13") }, loginHandler);
  app.post(
    "/api/lti/login",
    {
      preHandler: requireFeature("lti13"),
      // Pre-auth protocol leg, but it mutates state (issues single-use
      // state/nonce), so the initiation lands in the audit trail keyed by
      // issuer — the launch itself carries the user-level audit.
      ...audited("lti.login_initiated", {
        entityType: "lti_platform",
        entityId: (req) => String((req.body as { iss?: string })?.iss ?? (req.query as { iss?: string })?.iss ?? ""),
        detailsAllowlist: ["iss", "client_id"],
        details: (req) => ({
          iss: (req.body as { iss?: string })?.iss ?? (req.query as { iss?: string })?.iss,
          client_id:
            (req.body as { client_id?: string })?.client_id ??
            (req.query as { client_id?: string })?.client_id,
        }),
      }),
    },
    loginHandler,
  );

  /**
   * AIVO's public JWKS — platforms verify our deep-linking responses and
   * access tokens against these keys. Serves the CURRENT signing key and,
   * during a rotation overlap, the PREVIOUS one (see src/lti/keys.ts for the
   * operator rotation runbook: promote current→previous, install a new
   * current, drop previous once platform caches refresh). Gated on the lti13
   * flag: a disabled feature does not advertise keys.
   */
  const jwksHandler = async () => getLtiPublicJwks();
  app.get("/.well-known/jwks.json", { preHandler: requireFeature("lti13") }, jwksHandler);
  app.get("/api/lti/jwks", { preHandler: requireFeature("lti13") }, jwksHandler);

  /**
   * POST /api/lti/token — OAuth2 token endpoint (client_credentials +
   * private_key_jwt, IMS Security Framework §4). The platform authenticates
   * with a client assertion signed by ITS key (verified against the JWKS URL
   * pinned on the registration); we answer with a short-lived scoped bearer
   * accepted by the NRPS and AGS endpoints.
   */
  app.post<{
    Body: {
      grant_type?: string;
      client_assertion_type?: string;
      client_assertion?: string;
      scope?: string;
    };
  }>(
    "/api/lti/token",
    {
      preHandler: requireFeature("lti13"),
      // Token issuance is a credential event: audit which platform client
      // obtained which scopes (assertion verification happens in-handler).
      ...audited("lti.token_issued", {
        entityType: "lti_platform",
        entityId: (req) =>
          String((req.body as { client_assertion?: string })?.client_assertion ? "client_assertion" : ""),
        detailsAllowlist: ["scope"],
        details: (req) => ({ scope: (req.body as { scope?: string })?.scope }),
      }),
    },
    async (request, reply) => {
    const b = request.body ?? {};
    if (b.grant_type !== "client_credentials") {
      return reply.code(400).send({ error: "unsupported_grant_type" });
    }
    if (
      b.client_assertion_type !== "urn:ietf:params:oauth:client-assertion-type:jwt-bearer" ||
      typeof b.client_assertion !== "string" ||
      !b.client_assertion
    ) {
      return reply.code(400).send({ error: "invalid_request" });
    }

    let unverified: jose.JWTPayload;
    try {
      unverified = jose.decodeJwt(b.client_assertion);
    } catch {
      return reply.code(400).send({ error: "invalid_request" });
    }
    // Per IMS, iss and sub of the assertion are both the tool-issued client_id.
    const clientId = typeof unverified.sub === "string" ? unverified.sub : "";
    if (!clientId || unverified.iss !== clientId) {
      return reply.code(401).send({ error: "invalid_client" });
    }
    const [platform] = await store.findPlatforms({ clientId });
    if (!platform) {
      return reply.code(401).send({ error: "invalid_client" });
    }

    try {
      const jwks = await getRemoteJwks(platform.jwksUrl);
      const { payload } = await jose.jwtVerify(b.client_assertion, jwks, { issuer: clientId });
      const aud = Array.isArray(payload.aud) ? payload.aud : payload.aud ? [payload.aud] : [];
      const accepted = new Set<string>([ltiToolIssuer()]);
      if (process.env.LTI_TOKEN_AUDIENCE) accepted.add(process.env.LTI_TOKEN_AUDIENCE);
      const host = request.headers.host;
      if (typeof host === "string" && host) {
        accepted.add(`${request.protocol}://${host}/api/lti/token`);
      }
      if (!aud.some((a) => accepted.has(a))) {
        return reply.code(401).send({ error: "invalid_client", detail: "audience mismatch" });
      }
    } catch (err: any) {
      request.log?.warn({ err: err?.message, clientId }, "LTI client assertion rejected");
      return reply.code(401).send({ error: "invalid_client" });
    }

    const scopes = filterSupportedScopes(String(b.scope ?? ""));
    if (scopes.length === 0) {
      return reply.code(400).send({ error: "invalid_scope" });
    }
    let accessToken: string;
    try {
      accessToken = await mintLtiAccessToken({
        clientId,
        scopes,
        platformId: platform.id,
        tenantId: platform.tenantId || undefined,
      });
    } catch {
      return reply.code(500).send({ error: "LTI_PRIVATE_KEY not configured" });
    }
    request.log?.info(
      { event: "lti.token.issued", clientId, scopes },
      "LTI client-credentials token issued",
    );
    return reply.send({
      access_token: accessToken,
      token_type: "Bearer",
      expires_in: 3600,
      scope: scopes.join(" "),
    });
  });

  /**
   * GET /api/lti/nrps/contexts/:contextId/memberships — Names and Role
   * Provisioning Service v2. Serves the roster AIVO actually knows for a
   * persisted launch context (users who have launched into it), as an IMS
   * membership container. Requires a client-credentials bearer carrying the
   * NRPS membership scope, and only the platform the context belongs to can
   * read it.
   */
  app.get<{ Params: { contextId: string } }>(
    "/api/lti/nrps/contexts/:contextId/memberships",
    { preHandler: requireFeature("lti13") },
    async (request, reply) => {
      const auth = request.headers.authorization;
      if (typeof auth !== "string" || !auth.startsWith("Bearer ")) {
        return reply.code(403).send({ error: "missing_access_token" });
      }
      const claims = await verifyLtiAccessToken(auth.slice(7));
      if (!claims) {
        return reply.code(401).send({ error: "invalid_access_token" });
      }
      if (!claims.scopes.includes(NRPS_MEMBERSHIP_SCOPE)) {
        return reply
          .code(403)
          .send({ error: "insufficient_scope", required: NRPS_MEMBERSHIP_SCOPE });
      }
      const context = await store.getContext(request.params.contextId);
      // A context owned by another platform is indistinguishable from a
      // missing one — never leak cross-platform rosters.
      if (!context || context.platformId !== claims.platformId) {
        return reply.code(404).send({ error: "context_not_found" });
      }
      const members = await store.listMemberships(context.id);
      const host = typeof request.headers.host === "string" ? request.headers.host : "aivo";
      return reply
        .header("content-type", "application/vnd.ims.lti-nrps.v2.membershipcontainer+json")
        .send({
          id: `${request.protocol}://${host}${request.url}`,
          context: {
            id: context.ltiContextId,
            ...(context.label ? { label: context.label } : {}),
            ...(context.title ? { title: context.title } : {}),
          },
          members: members.map((m) => ({
            status: "Active",
            user_id: m.ltiUserId,
            roles: m.roles,
            ...(m.name ? { name: m.name } : {}),
            ...(m.email ? { email: m.email } : {}),
          })),
        });
    },
  );
}

export function registerLtiRoutes(
  app: FastifyInstance,
  db?: LtiDb,
  opts: { store?: LtiRuntimeStore } = {},
): void {
  const store = resolveLtiStore(db, opts.store);
  ensureFormBodyParser(app);

  app.post<{
    Body: { payload: LtiLaunchPayload; productionMode?: boolean; trustedIssuers?: string[] };
  }>("/api/lti/validate", { preHandler: requireFeature("lti13") }, async (request, reply) => {
    if (!request.body?.payload) {
      return reply.code(400).send({ error: "payload is required" });
    }
    const result = validateLtiLaunch(request.body.payload, {
      productionMode: request.body.productionMode,
      trustedIssuers: request.body.trustedIssuers
        ? new Set(request.body.trustedIssuers)
        : undefined,
    });
    return result;
  });

  /**
   * GET /api/lti/platforms — list the caller tenant's registered LTI platforms.
   * POST /api/lti/platforms — register/update a platform (+ deployments).
   *
   * Admin-only; tenant comes from the verified JWT. These close the
   * "register an LMS without a manual DB insert" gap. Available only when a db
   * handle is wired (production); stateless dev returns 503. NOT feature-gated:
   * operators may configure platforms before enabling AIVO_FEATURE_LTI_13.
   */
  app.get("/api/lti/platforms", async (request, reply) => {
    const claims = await requirePlatformAdmin(request, reply);
    if (!claims) return;
    if (!db) return reply.code(503).send({ error: "LTI registry not available (no database)" });
    if (!claims.tenantId) return reply.code(400).send({ error: "Token is missing a tenant" });
    const platforms = await listPlatforms(db, claims.tenantId);
    return { platforms, count: platforms.length };
  });

  app.post<{
    Body: {
      issuer?: string;
      clientId?: string;
      jwksUrl?: string;
      authTokenUrl?: string;
      authLoginUrl?: string;
      label?: string;
      deployments?: Array<{ deploymentId: string; label?: string }>;
    };
  }>("/api/lti/platforms", async (request, reply) => {
    const claims = await requirePlatformAdmin(request, reply);
    if (!claims) return;
    if (!db) return reply.code(503).send({ error: "LTI registry not available (no database)" });
    if (!claims.tenantId) return reply.code(400).send({ error: "Token is missing a tenant" });

    const b = request.body ?? {};
    const required = {
      issuer: b.issuer,
      clientId: b.clientId,
      jwksUrl: b.jwksUrl,
      authTokenUrl: b.authTokenUrl,
      authLoginUrl: b.authLoginUrl,
    };
    for (const [k, v] of Object.entries(required)) {
      if (typeof v !== "string" || !v.trim()) {
        return reply.code(400).send({ error: `${k} is required` });
      }
    }
    const result = await registerPlatform(db, {
      tenantId: claims.tenantId,
      issuer: b.issuer!,
      clientId: b.clientId!,
      jwksUrl: b.jwksUrl!,
      authTokenUrl: b.authTokenUrl!,
      authLoginUrl: b.authLoginUrl!,
      label: typeof b.label === "string" ? b.label : undefined,
      deployments: Array.isArray(b.deployments)
        ? b.deployments.filter(
            (d) => d && typeof d.deploymentId === "string" && d.deploymentId.trim(),
          )
        : undefined,
    });
    request.log?.info(
      {
        event: "lti.platform.registered",
        actor: claims.sub,
        tenantId: claims.tenantId,
        platformId: result.platformId,
        issuer: b.issuer,
        clientId: b.clientId,
        deploymentCount: result.deploymentIds.length,
      },
      "LTI platform registered/updated",
    );
    return reply.code(201).send(result);
  });

  /**
   * PUT /api/lti/platforms/:id — update a registered platform's JWKS/OAuth
   * URLs, label, and (optionally) replace its deployment set. Issuer + client
   * id are immutable. Tenant-scoped via the platform tenant guard.
   */
  app.put<{
    Params: { id: string };
    Body: {
      jwksUrl?: string;
      authTokenUrl?: string;
      authLoginUrl?: string;
      label?: string | null;
      deployments?: Array<{ deploymentId: string; label?: string }>;
    };
  }>("/api/lti/platforms/:id", async (request, reply) => {
    const claims = await requirePlatformAdmin(request, reply);
    if (!claims) return;
    if (!db) return reply.code(503).send({ error: "LTI registry not available (no database)" });
    if (!claims.tenantId) return reply.code(400).send({ error: "Token is missing a tenant" });

    const b = request.body ?? {};
    let labelPatch: string | null | undefined;
    if (b.label === null) labelPatch = null;
    else if (typeof b.label === "string") labelPatch = b.label;
    try {
      const view = await updatePlatform(db, request.params.id, {
        tenantId: claims.tenantId,
        jwksUrl: typeof b.jwksUrl === "string" ? b.jwksUrl : undefined,
        authTokenUrl: typeof b.authTokenUrl === "string" ? b.authTokenUrl : undefined,
        authLoginUrl: typeof b.authLoginUrl === "string" ? b.authLoginUrl : undefined,
        label: labelPatch,
        deployments: Array.isArray(b.deployments)
          ? b.deployments.filter(
              (d) => d && typeof d.deploymentId === "string" && d.deploymentId.trim(),
            )
          : undefined,
      });
      request.log?.info(
        {
          event: "lti.platform.updated",
          actor: claims.sub,
          tenantId: claims.tenantId,
          platformId: view.id,
          fields: Object.keys(b),
        },
        "LTI platform updated",
      );
      return reply.send(view);
    } catch (err) {
      if (err instanceof PlatformNotFoundError) {
        return reply.code(404).send({ error: err.message });
      }
      throw err;
    }
  });

  /**
   * DELETE /api/lti/platforms/:id — delete a registered platform. Cascades
   * to deployments/contexts/resource-links/AGS line items per migration-0045.
   * Tenant-scoped: returns 404 if the row is not owned by the caller's tenant.
   */
  app.delete<{ Params: { id: string } }>(
    "/api/lti/platforms/:id",
    {
      ...audited("lti.platform.deleted", {
        entityType: "lti_platform",
        entityId: (r) => (r.params as { id?: string })?.id ?? "",
      }),
    },
    async (request, reply) => {
    const claims = await requirePlatformAdmin(request, reply);
    if (!claims) return;
    if (!db) return reply.code(503).send({ error: "LTI registry not available (no database)" });
    if (!claims.tenantId) return reply.code(400).send({ error: "Token is missing a tenant" });

    const ok = await deletePlatform(db, request.params.id, claims.tenantId);
    if (!ok) return reply.code(404).send({ error: "Platform not found" });
    request.log?.info(
      {
        event: "lti.platform.deleted",
        actor: claims.sub,
        tenantId: claims.tenantId,
        platformId: request.params.id,
      },
      "LTI platform deleted",
    );
    return reply.code(204).send();
    },
  );

  /**
   * POST /api/lti/launch
   *
   * Body:
   *   id_token         — the JWT signed by the LTI platform
   *   state            — the single-use signed state minted by /api/lti/login
   *   platform_jwks_url, issuer, audience — pinned per-platform config
   *   target_link_uri  — where the platform expects the tool to redirect
   *
   * Replay protection: `state` must verify (our HS256 signature), be unexpired
   * and unconsumed; the id_token `nonce` must be one WE issued on the login
   * leg, unconsumed, and younger than the 10-minute TTL. Both are consumed
   * atomically so a second launch with either value is rejected.
   *
   * Returns 302 into the web app's session-exchange route
   * (/api/integrations/lti/session) carrying a short-lived aivo_lti_session
   * JWT plus the deep-linked path; the web route verifies the token, writes
   * the platform session cookie, and forwards into the learner/teacher
   * surface per role.
   */
  app.post<{
    Body: {
      id_token: string;
      state?: string;
      platform_jwks_url: string;
      issuer: string;
      audience: string;
      target_link_uri?: string;
    };
  }>(
    "/api/lti/launch",
    {
      preHandler: requireFeature("lti13"),
      ...audited("lti.launch", {
        entityType: "lti_launch",
        entityId: (r) => (r.body as { issuer?: string })?.issuer ?? "",
        detailsAllowlist: ["issuer"],
      }),
    },
    async (request, reply) => {
    const { id_token, state, platform_jwks_url, issuer, audience, target_link_uri } =
      request.body ?? {};
    if (!id_token || !platform_jwks_url || !issuer || !audience) {
      return reply.code(400).send({ error: "missing_launch_parameters" });
    }
    let claims: LaunchClaims;
    try {
      claims = await verifyLaunchJwt(id_token, platform_jwks_url, issuer, audience);
    } catch (err: any) {
      request.log?.warn({ err: err.message }, "LTI launch JWT verify failed");
      return reply.code(401).send({ error: "invalid_id_token", detail: err.message });
    }
    const deploymentId = claims["https://purl.imsglobal.org/spec/lti/claim/deployment_id"];
    if (!deploymentId) return reply.code(400).send({ error: "missing_deployment_id" });
    if (!claims.nonce) return reply.code(400).send({ error: "missing_nonce" });

    // ── state: signed by us on the login leg, single-use, short TTL ────────
    if (!state) return reply.code(401).send({ error: "missing_state" });
    let stateClaims: jose.JWTPayload;
    try {
      const verified = await jose.jwtVerify(state, sessionSecretBytes(), {
        algorithms: ["HS256"],
      });
      stateClaims = verified.payload;
    } catch {
      return reply.code(401).send({ error: "invalid_state" });
    }
    if (stateClaims.use !== STATE_TOKEN_USE || typeof stateClaims.jti !== "string") {
      return reply.code(401).send({ error: "invalid_state" });
    }
    if (stateClaims.platform_iss !== issuer) {
      return reply.code(401).send({ error: "state_platform_mismatch" });
    }
    const stateConsume = await store.consumeOidcSecret("state", stateClaims.jti);
    if (stateConsume.status === "replayed") {
      request.log?.warn({ issuer }, "LTI launch replayed state");
      return reply.code(401).send({ error: "state_replayed" });
    }
    if (stateConsume.status !== "ok") {
      return reply.code(401).send({ error: `state_${stateConsume.status}` });
    }

    // ── nonce: issued by us, unconsumed, younger than the TTL ──────────────
    const nonceConsume = await store.consumeOidcSecret("nonce", claims.nonce);
    if (nonceConsume.status === "unknown") {
      request.log?.warn({ issuer }, "LTI launch with a nonce we never issued");
      return reply.code(401).send({ error: "unknown_nonce" });
    }
    if (nonceConsume.status === "replayed") {
      request.log?.warn({ issuer }, "LTI launch nonce replay rejected");
      return reply.code(401).send({ error: "nonce_replayed" });
    }
    if (nonceConsume.status === "expired") {
      return reply.code(401).send({ error: "nonce_expired" });
    }
    if (nonceConsume.issuer && nonceConsume.issuer !== issuer) {
      return reply.code(401).send({ error: "nonce_platform_mismatch" });
    }

    const roles = claims["https://purl.imsglobal.org/spec/lti/claim/roles"] ?? [];
    const aivoRole: AivoRole = mapLisRolesToAivoRole(roles);
    const context = claims["https://purl.imsglobal.org/spec/lti/claim/context"] ?? {};
    const resourceLink = claims["https://purl.imsglobal.org/spec/lti/claim/resource_link"] ?? {};
    const linkTarget =
      claims["https://purl.imsglobal.org/spec/lti/claim/target_link_uri"] ?? target_link_uri ?? "/";

    // Persist the launch structure (context → resource link → roster
    // membership for NRPS). A launch from a platform AIVO is not registered
    // against is rejected — we never trust an unknown issuer to drive a
    // session.
    let resourceLinkDbId: string | null = null;
    let contextDbId: string | null = null;
    let tenantId: string | null = null;
    try {
      const persisted = await store.persistLaunch({
        issuer,
        clientId: audience,
        deploymentId,
        context,
        resourceLink,
        targetLinkUri: linkTarget,
        user: claims.sub
          ? {
              sub: String(claims.sub),
              email: claims.email,
              name: claims.name,
              roles,
              aivoRole,
            }
          : undefined,
      });
      resourceLinkDbId = persisted.resourceLinkRowId;
      contextDbId = persisted.contextRowId;
      tenantId = persisted.tenantId;
    } catch (err) {
      if (err instanceof UnregisteredPlatformError) {
        request.log?.warn({ issuer, audience }, "LTI launch from unregistered platform");
        return reply.code(403).send({ error: "unregistered_platform" });
      }
      throw err;
    }

    // Issue a short-lived AIVO session token and hand the browser to the web
    // app's session-exchange route, which verifies it, writes the platform
    // session cookie, and forwards into the role's surface at `next`.
    // `resourceLinkDbId` lets the lesson runtime address the persisted
    // resource link on AGS score write-back.
    const session = await new jose.SignJWT({
      sub: String(claims.sub ?? `lti:${context.id ?? "anon"}:${resourceLink.id ?? "noLink"}`),
      email: claims.email,
      name: claims.name,
      role: aivoRole,
      ...(tenantId ? { tenantId } : {}),
      lti: {
        issuer,
        deploymentId,
        contextId: context.id,
        contextTitle: context.title,
        contextDbId,
        resourceLinkId: resourceLink.id,
        resourceLinkDbId,
      },
    })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuedAt()
      .setExpirationTime("5m")
      .sign(sessionSecretBytes());

    const exchangeUrl =
      process.env.LTI_WEB_SESSION_EXCHANGE_URL ?? `${webAppBaseUrl()}/api/integrations/lti/session`;
    const sep = exchangeUrl.includes("?") ? "&" : "?";
    reply.redirect(
      `${exchangeUrl}${sep}aivo_lti_session=${encodeURIComponent(session)}&next=${encodeURIComponent(
        toForwardPath(linkTarget),
      )}`,
    );
    },
  );

  /**
   * POST /api/lti/deeplinking/select
   *
   * Returns a signed DeepLinkingResponse JWT. The tool builds an
   * auto-submitting form that POSTs this back to the platform's
   * deep_link_return_url. Always signed with the CURRENT key/kid (the JWKS
   * endpoint keeps the previous public key visible during rotation overlap so
   * in-flight responses still verify — see src/lti/keys.ts).
   */
  app.post<{
    Body: {
      deployment_id: string;
      issuer: string;
      audience: string;
      content_items: Array<{ type: string; url?: string; title?: string }>;
    };
  }>(
    "/api/lti/deeplinking/select",
    { preHandler: requireFeature("lti13") },
    async (request, reply) => {
    const { deployment_id, issuer, audience, content_items } = request.body ?? {};
    if (!deployment_id || !issuer || !audience || !Array.isArray(content_items)) {
      return reply.code(400).send({ error: "missing_parameters" });
    }
    const signing = await getCurrentLtiSigningKey();
    if (!signing) {
      return reply.code(500).send({ error: "LTI_PRIVATE_KEY not configured" });
    }
    const jwt = await new jose.SignJWT({
      "https://purl.imsglobal.org/spec/lti/claim/deployment_id": deployment_id,
      "https://purl.imsglobal.org/spec/lti/claim/message_type": "LtiDeepLinkingResponse",
      "https://purl.imsglobal.org/spec/lti/claim/version": "1.3.0",
      "https://purl.imsglobal.org/spec/lti-dl/claim/content_items": content_items,
    })
      .setProtectedHeader({ alg: "RS256", kid: signing.kid })
      .setIssuer(audience)
      .setAudience(issuer)
      .setIssuedAt()
      .setExpirationTime("5m")
      .sign(signing.key);
    reply.send({ jwt });
    },
  );

  /**
   * POST /api/lti/ags/score
   *
   * Assignment & Grade Services score write-back. AIVO is acting as a
   * tool here so we POST the score to the platform's lineitem URL with
   * a client-credentials access token. The token mint is done by the
   * caller and passed in `access_token`. Callers authenticate with the
   * internal service token, an identity JWT (teacher/admin), or an LTI
   * bearer minted by POST /api/lti/token carrying the AGS score scope.
   */
  app.post<{
    Body: {
      lineitem_url: string;
      access_token: string;
      score: number;
      max_score: number;
      user_id: string;
      activity_progress?: string;
      grading_progress?: string;
      timestamp?: string;
      /** db id of the resource link this score belongs to (from launch). */
      resource_link_db_id?: string;
      /** human-readable line item label, stored when persisting. */
      lineitem_label?: string;
    };
  }>(
    "/api/lti/ags/score",
    {
      preHandler: requireFeature("lti13"),
      ...audited("lti.ags.score.written", {
        entityType: "lti_ags_score",
        entityId: (r) => (r.body as { user_id?: string })?.user_id ?? "",
      }),
    },
    async (request, reply) => {
    const caller = await requireAgsScoreAccess(request, reply);
    if (!caller) return;
    const {
      lineitem_url,
      access_token,
      score,
      max_score,
      user_id,
      activity_progress = "Completed",
      grading_progress = "FullyGraded",
      timestamp = new Date().toISOString(),
      resource_link_db_id,
      lineitem_label,
    } = request.body ?? ({} as any);
    if (!lineitem_url || !access_token || typeof score !== "number") {
      return reply.code(400).send({ error: "missing_parameters" });
    }

    // Track the line item against its resource link so write-back history is
    // queryable. Best-effort: a persistence hiccup must not block the score
    // reaching the platform.
    if (db && resource_link_db_id && typeof max_score === "number") {
      try {
        await upsertAgsLineitem(db, {
          resourceLinkRowId: resource_link_db_id,
          lineitemUrl: lineitem_url,
          scoreMaximum: max_score,
          label: lineitem_label,
        });
      } catch (err: any) {
        request.log?.warn({ err: err?.message }, "AGS lineitem persistence failed");
      }
    }

    const url = `${lineitem_url.replace(/\/$/, "")}/scores`;
    const res = await fetch(url, {
      method: "POST",
      headers: {
        authorization: `Bearer ${access_token}`,
        "content-type": "application/vnd.ims.lis.v1.score+json",
      },
      body: JSON.stringify({
        userId: user_id,
        scoreGiven: score,
        scoreMaximum: max_score,
        activityProgress: activity_progress,
        gradingProgress: grading_progress,
        timestamp,
      }),
    });
    if (!res.ok) {
      return reply.code(res.status).send({ error: "platform_rejected_score", status: res.status });
    }
    reply.send({ ok: true });
    },
  );
}
