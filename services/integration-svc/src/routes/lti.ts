import { randomBytes } from "node:crypto";
import type { FastifyInstance } from "fastify";
import * as jose from "jose";
import { mintAgsAccessToken, resolvePlatformForResourceLink, resolvePlatformByIssuer } from "../lti/ags-token.js";
import { validateLtiLaunch, type LtiLaunchPayload } from "../services/lti13-launch-validator.js";
import { getRemoteJwks } from "../lti/jwks-cache.js";
import { listPublicSigningJwks } from "../lti/signing-keys.js";
import { mapLisRolesToAivoRole, type AivoRole } from "../lti/role-mapping.js";
import { verifyJWT } from "@aivo/security";
import { and, eq } from "drizzle-orm";
import { idempotencyKeys, ltiPlatforms } from "@aivo/db";
import { audited } from "@aivo/audit-client";
import {
  persistLaunch,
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
// app after a validated LTI launch. Signing with the public dev fallback in
// production would let anyone forge a launch session, so fail fast at import.
const LTI_SESSION_DEV_SECRET = "lti-launch-dev-secret";
if (process.env.NODE_ENV === "production" && !process.env.LTI_SESSION_SECRET) {
  throw new Error(
    "integration-svc: LTI_SESSION_SECRET must be set in production — refusing to sign LTI sessions with the public dev secret.",
  );
}
const LTI_SESSION_SECRET = process.env.LTI_SESSION_SECRET || LTI_SESSION_DEV_SECRET;

// OIDC third-party login initiation (LTI 1.3 §5.1): the state/nonce pair we
// mint is persisted through the idempotency_keys mechanics (same durable
// store the AGS dedupe uses — no new table) keyed by the state value, so the
// launch leg can correlate the platform's form_post back to this initiation.
const LTI_LOGIN_STATE_ROUTE = "lti.oidc.login";
const LTI_LOGIN_STATE_TTL_MS = 10 * 60_000;

/**
 * The redirect_uri the platform must POST the id_token back to — AIVO's own
 * launch endpoint. Overridable per deployment (LTI_LAUNCH_URL) for topologies
 * where the public origin differs from APP_URL.
 */
function toolLaunchRedirectUri(): string {
  const explicit = process.env.LTI_LAUNCH_URL;
  if (explicit && explicit.trim()) return explicit.trim();
  const base = (process.env.APP_URL ?? "http://localhost:5000").replace(/\/$/, "");
  return `${base}/api/lti/launch`;
}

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
 * LMS line item, so the caller must be a trusted internal service
 * (INTERNAL_SERVICE_TOKEN via `x-service-token`) or an authenticated
 * teacher/admin JWT. Without this guard anyone reachable can write fake
 * scores into a connected platform.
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
  try {
    const payload = (await verifyJWT(auth.slice(7))) as {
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
 * Sprint 12.7 — LTI 1.3 launch + deep linking + AGS routes.
 *
 * The original `/api/lti/validate` route is kept for the existing
 * fixture-driven contract test. The new endpoints make the validator
 * useful in a real launch: JWKS verification, role mapping, context /
 * resource-link upsert, AGS score write-back.
 *
 * Persistence (Sprint 1 production-readiness): when a Drizzle `db` handle is
 * supplied the launch is written into the migration-0045 tables
 * (lti_platforms → lti_deployments → lti_contexts → lti_resource_links, and
 * lti_ags_lineitems on score write-back). Launches for an unregistered
 * platform are rejected. When no `db` is supplied (unit tests / stateless
 * dev), the route falls back to the original verify-and-redirect behaviour.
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

export function registerLtiRoutes(app: FastifyInstance, db?: LtiDb): void {
  app.post<{
    Body: { payload: LtiLaunchPayload; productionMode?: boolean; trustedIssuers?: string[] };
  }>("/api/lti/validate", async (request, reply) => {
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

  // Platforms may send the login initiation as a form POST; Fastify has no
  // built-in urlencoded parser, so add a dependency-free one once per scope.
  if (!app.hasContentTypeParser("application/x-www-form-urlencoded")) {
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
   * GET|POST /api/lti/login — OIDC third-party-initiated login (LTI 1.3 §5.1).
   *
   * The platform opens this with `iss`, `login_hint`, `target_link_uri`
   * (plus optional `client_id`, `lti_message_hint`, `lti_deployment_id`).
   * We resolve the REGISTERED platform for the issuer — an unknown issuer is
   * refused, never redirected to — mint a state + nonce pair, persist it
   * (durable idempotency_keys row keyed by state), and 302 the browser to the
   * platform's auth endpoint with the spec-required OIDC parameters
   * (form_post id_token flow). The platform then POSTs the signed id_token to
   * /api/lti/launch (the redirect_uri we send).
   */
  app.route<{
    Querystring: Record<string, string | undefined>;
    Body: Record<string, string | undefined>;
  }>({
    method: ["GET", "POST"],
    url: "/api/lti/login",
    handler: async (request, reply) => {
      const params =
        (request.method === "GET"
          ? (request.query as Record<string, string | undefined>)
          : (request.body as Record<string, string | undefined>)) ?? {};
      const iss = params.iss;
      const loginHint = params.login_hint;
      const targetLinkUri = params.target_link_uri;
      const clientId = params.client_id;
      const ltiMessageHint = params.lti_message_hint;
      const ltiDeploymentId = params.lti_deployment_id;
      if (!iss || !loginHint || !targetLinkUri) {
        return reply.code(400).send({ error: "missing_login_parameters" });
      }
      if (!db) {
        return reply.code(503).send({ error: "LTI registry not available (no database)" });
      }

      // Resolve the registered platform. client_id (when sent) pins the exact
      // registration; without it the issuer must be unambiguous.
      const rows = await db
        .select({
          id: ltiPlatforms.id,
          tenantId: ltiPlatforms.tenantId,
          issuer: ltiPlatforms.issuer,
          clientId: ltiPlatforms.clientId,
          authLoginUrl: ltiPlatforms.authLoginUrl,
        })
        .from(ltiPlatforms)
        .where(
          clientId
            ? and(eq(ltiPlatforms.issuer, iss), eq(ltiPlatforms.clientId, clientId))
            : eq(ltiPlatforms.issuer, iss),
        )
        .limit(2);
      if (rows.length === 0) {
        request.log?.warn({ iss, clientId }, "LTI login initiation from unregistered platform");
        return reply.code(403).send({ error: "unregistered_platform" });
      }
      if (!clientId && rows.length > 1) {
        return reply.code(400).send({ error: "client_id_required", detail: "issuer has multiple registrations" });
      }
      const platform = rows[0];

      // Mint and persist the OIDC state + nonce. State is security material
      // (CSRF binding for the form_post back to /api/lti/launch), so a store
      // failure fails the initiation instead of continuing unverifiable.
      const state = randomBytes(32).toString("base64url");
      const nonce = randomBytes(32).toString("base64url");
      try {
        await db
          .insert(idempotencyKeys)
          .values({
            tenantId: platform.tenantId,
            route: LTI_LOGIN_STATE_ROUTE,
            idempotencyKey: state,
            responseBody: {
              nonce,
              issuer: platform.issuer,
              clientId: platform.clientId,
              platformId: platform.id,
              loginHint,
              targetLinkUri,
              ltiDeploymentId: ltiDeploymentId ?? null,
            },
            responseStatus: 302,
            expiresAt: new Date(Date.now() + LTI_LOGIN_STATE_TTL_MS),
          })
          .onConflictDoNothing();
      } catch (err: any) {
        request.log?.error({ err: err?.message }, "LTI login state persistence failed");
        return reply.code(500).send({ error: "login_state_persist_failed" });
      }

      const authUrl = new URL(platform.authLoginUrl);
      authUrl.searchParams.set("scope", "openid");
      authUrl.searchParams.set("response_type", "id_token");
      authUrl.searchParams.set("response_mode", "form_post");
      authUrl.searchParams.set("prompt", "none");
      authUrl.searchParams.set("client_id", platform.clientId);
      authUrl.searchParams.set("redirect_uri", toolLaunchRedirectUri());
      authUrl.searchParams.set("login_hint", loginHint);
      authUrl.searchParams.set("state", state);
      authUrl.searchParams.set("nonce", nonce);
      if (ltiMessageHint) authUrl.searchParams.set("lti_message_hint", ltiMessageHint);
      return reply.redirect(authUrl.toString(), 302);
    },
  });

  /**
   * GET /api/lti/jwks — AIVO's public tool key set.
   *
   * Platforms fetch this to verify messages AIVO signs (deep-linking
   * responses, AGS client assertions). Served from the oidc_signing_keys
   * store: every ACTIVE key plus rotated keys inside the grace window, so a
   * rotation never invalidates in-flight messages. Public by protocol;
   * cacheable — platforms poll it around rotations.
   */
  app.get("/api/lti/jwks", async (_request, reply) => {
    if (!db) {
      return reply.code(503).send({ error: "LTI key set not available (no database)" });
    }
    const keys = await listPublicSigningJwks(db);
    reply.header("cache-control", "public, max-age=300");
    return { keys };
  });

  /**
   * GET /api/lti/platforms — list the caller tenant's registered LTI platforms.
   * POST /api/lti/platforms — register/update a platform (+ deployments).
   *
   * Admin-only; tenant comes from the verified JWT. These close the
   * "register an LMS without a manual DB insert" gap. Available only when a db
   * handle is wired (production); stateless dev returns 503.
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
   *   state            — opaque value the tool sent during oidc init
   *   platform_jwks_url, issuer, audience — pinned per-platform config
   *   target_link_uri  — where the platform expects the tool to redirect
   *
   * Returns 302 to the deep-linked AIVO lesson with a short-lived AIVO
   * session JWT in the query string.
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
      ...audited("lti.launch", {
        entityType: "lti_launch",
        entityId: (r) => (r.body as { issuer?: string })?.issuer ?? "",
        detailsAllowlist: ["issuer"],
      }),
    },
    async (request, reply) => {
    const { id_token, platform_jwks_url, issuer, audience, target_link_uri } = request.body ?? {};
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

    const roles = claims["https://purl.imsglobal.org/spec/lti/claim/roles"] ?? [];
    const aivoRole: AivoRole = mapLisRolesToAivoRole(roles);
    const context = claims["https://purl.imsglobal.org/spec/lti/claim/context"] ?? {};
    const resourceLink = claims["https://purl.imsglobal.org/spec/lti/claim/resource_link"] ?? {};
    const linkTarget =
      claims["https://purl.imsglobal.org/spec/lti/claim/target_link_uri"] ?? target_link_uri ?? "/";

    // Persist the launch structure when a DB is wired. A launch from a
    // platform AIVO is not registered against is rejected — we never trust
    // an unknown issuer to drive a session.
    let resourceLinkDbId: string | null = null;
    if (db) {
      try {
        const persisted = await persistLaunch(db, {
          issuer,
          clientId: audience,
          deploymentId,
          context,
          resourceLink,
          targetLinkUri: linkTarget,
        });
        resourceLinkDbId = persisted.resourceLinkRowId;
      } catch (err) {
        if (err instanceof UnregisteredPlatformError) {
          request.log?.warn({ issuer, audience }, "LTI launch from unregistered platform");
          return reply.code(403).send({ error: "unregistered_platform" });
        }
        throw err;
      }
    }

    // Issue a short-lived AIVO session token. The launching browser
    // will follow the redirect to the lesson page, which exchanges the
    // token for a normal session cookie. `resourceLinkDbId` lets the lesson
    // runtime address the persisted resource link on AGS score write-back.
    const session = await new jose.SignJWT({
      sub: String(claims.sub ?? `lti:${context.id ?? "anon"}:${resourceLink.id ?? "noLink"}`),
      email: claims.email,
      name: claims.name,
      role: aivoRole,
      lti: {
        issuer,
        deploymentId,
        contextId: context.id,
        contextTitle: context.title,
        resourceLinkId: resourceLink.id,
        resourceLinkDbId,
      },
    })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuedAt()
      .setExpirationTime("5m")
      .sign(new TextEncoder().encode(LTI_SESSION_SECRET));

    const sep = linkTarget.includes("?") ? "&" : "?";
    reply.redirect(`${linkTarget}${sep}aivo_lti_session=${encodeURIComponent(session)}`);
    },
  );

  /**
   * POST /api/lti/deeplinking/select
   *
   * Returns a signed DeepLinkingResponse JWT. The tool builds an
   * auto-submitting form that POSTs this back to the platform's
   * deep_link_return_url.
   */
  app.post<{
    Body: {
      deployment_id: string;
      issuer: string;
      audience: string;
      content_items: Array<{ type: string; url?: string; title?: string }>;
    };
  }>("/api/lti/deeplinking/select", async (request, reply) => {
    const { deployment_id, issuer, audience, content_items } = request.body ?? {};
    if (!deployment_id || !issuer || !audience || !Array.isArray(content_items)) {
      return reply.code(400).send({ error: "missing_parameters" });
    }
    const pem = process.env.LTI_PRIVATE_KEY;
    if (!pem) {
      return reply.code(500).send({ error: "LTI_PRIVATE_KEY not configured" });
    }
    const key = await jose.importPKCS8(pem, "RS256");
    const jwt = await new jose.SignJWT({
      "https://purl.imsglobal.org/spec/lti/claim/deployment_id": deployment_id,
      "https://purl.imsglobal.org/spec/lti/claim/message_type": "LtiDeepLinkingResponse",
      "https://purl.imsglobal.org/spec/lti/claim/version": "1.3.0",
      "https://purl.imsglobal.org/spec/lti-dl/claim/content_items": content_items,
    })
      .setProtectedHeader({ alg: "RS256", kid: process.env.LTI_KID ?? "aivo-lti-key-1" })
      .setIssuer(audience)
      .setAudience(issuer)
      .setIssuedAt()
      .setExpirationTime("5m")
      .sign(key);
    reply.send({ jwt });
  });

  /**
   * POST /api/lti/ags/score
   *
   * Assignment & Grade Services score write-back. AIVO is acting as a
   * tool here so we POST the score to the platform's lineitem URL with a
   * client-credentials access token. The mint happens HERE (this service
   * owns LTI_PRIVATE_KEY and the platform registry): callers pass
   * `resource_link_db_id` and the platform is resolved from the persisted
   * launch chain. A caller-supplied `access_token` is still honored for
   * platforms launched out-of-band. `{ok:true}` is returned ONLY after the
   * platform answered 2xx; duplicate posts (same lineitem+user+score) are
   * deduped via idempotency_keys, recorded only after a successful POST.
   */
  app.post<{
    Body: {
      lineitem_url: string;
      /** Optional — when absent the service mints the client-credentials
       *  token itself from the resource link's registered platform. */
      access_token?: string;
      score: number;
      max_score: number;
      user_id: string;
      activity_progress?: string;
      grading_progress?: string;
      timestamp?: string;
      /** db id of the resource link this score belongs to (from launch). */
      resource_link_db_id?: string;
      /** Alternative platform resolution: the registered platform's issuer
       *  (scoped to the caller's tenant, or `tenant_id` for internal-service
       *  callers) — used by the web BFF whose line items carry issuer, not a
       *  launch-chain row id. */
      platform_issuer?: string;
      /** Tenant scope for platform_issuer — internal-service callers only
       *  (JWT callers always use their own token tenant). */
      tenant_id?: string;
      /** human-readable line item label, stored when persisting. */
      lineitem_label?: string;
    };
  }>(
    "/api/lti/ags/score",
    {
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
      platform_issuer,
      tenant_id,
      lineitem_label,
    } = request.body ?? ({} as any);
    if (!lineitem_url || typeof score !== "number" || !user_id) {
      return reply.code(400).send({ error: "missing_parameters" });
    }

    // Duplicate-score dedupe: an identical (lineitem, user, score) post that
    // already reached the platform returns the recorded success instead of
    // re-posting. Keys are recorded ONLY after a platform 2xx (below), so a
    // rejected/failed post is always retryable.
    const idemTenant = caller.tenantId || "platform";
    const idemKey = `${lineitem_url}|${user_id}|${score}|${max_score ?? ""}`;
    if (db) {
      try {
        const dup = await db
          .select({ responseBody: idempotencyKeys.responseBody, expiresAt: idempotencyKeys.expiresAt })
          .from(idempotencyKeys)
          .where(
            and(
              eq(idempotencyKeys.tenantId, idemTenant),
              eq(idempotencyKeys.route, "lti.ags.score"),
              eq(idempotencyKeys.idempotencyKey, idemKey),
            ),
          )
          .limit(1);
        if (dup[0] && dup[0].expiresAt > new Date()) {
          return reply.send({ ...(dup[0].responseBody as object), deduplicated: true });
        }
      } catch (err: any) {
        request.log?.warn({ err: err?.message }, "AGS idempotency read failed — posting anyway");
      }
    }

    // Server-side token mint (the tool owns the key + platform registry).
    let bearer = access_token;
    if (!bearer) {
      if (!db || (!resource_link_db_id && !platform_issuer)) {
        return reply.code(400).send({
          error: "missing_parameters",
          detail: "resource_link_db_id or platform_issuer is required when no access_token is supplied",
        });
      }
      // JWT callers are pinned to their token tenant; only the internal
      // service caller (tenantId "") may name a tenant explicitly.
      const issuerTenant = caller.tenantId || tenant_id || "";
      const platform = resource_link_db_id
        ? await resolvePlatformForResourceLink(db, resource_link_db_id)
        : issuerTenant
          ? await resolvePlatformByIssuer(db, issuerTenant, platform_issuer!)
          : null;
      if (!platform) {
        return reply.code(404).send({ error: "platform_not_registered" });
      }
      try {
        bearer = await mintAgsAccessToken(platform);
      } catch (err: any) {
        request.log?.error({ err: err?.message }, "AGS token mint failed");
        return reply.code(502).send({ error: "token_mint_failed", detail: err?.message });
      }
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
        authorization: `Bearer ${bearer}`,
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
    const body = { ok: true, postedAt: new Date().toISOString() };
    // Record the idempotency key ONLY now — after the platform's 2xx — so a
    // failure above never records a success and stays retryable.
    if (db) {
      try {
        await db
          .insert(idempotencyKeys)
          .values({
            tenantId: idemTenant,
            route: "lti.ags.score",
            idempotencyKey: idemKey,
            responseBody: body,
            responseStatus: 200,
            expiresAt: new Date(Date.now() + 24 * 3_600_000),
          })
          .onConflictDoNothing();
      } catch (err: any) {
        request.log?.warn({ err: err?.message }, "AGS idempotency write failed");
      }
    }
    reply.send(body);
    },
  );
}
