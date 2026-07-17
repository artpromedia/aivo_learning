import type { FastifyInstance } from "fastify";
import * as jose from "jose";
import { validateLtiLaunch, type LtiLaunchPayload } from "../services/lti13-launch-validator.js";
import { getRemoteJwks } from "../lti/jwks-cache.js";
import { mapLisRolesToAivoRole, type AivoRole } from "../lti/role-mapping.js";
import { verifyJWT } from "@aivo/security";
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

function isProdLike(): boolean {
  return process.env.NODE_ENV === "production" || process.env.NODE_ENV === "staging";
}

/**
 * The allowlist of origins a validated launch's target_link_uri may point at.
 * A launch JWT carries an attacker-influenceable target_link_uri; because we
 * append a freshly-signed 5-minute AIVO session to that URL, redirecting to an
 * un-vetted origin is an open-redirect + session-token leak. We resolve the
 * target against this allowlist and refuse anything else.
 */
function targetOriginAllowlist(): string[] {
  const raw = process.env.LTI_TARGET_ORIGIN_ALLOWLIST || "";
  const list = raw
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      try {
        return new URL(s).origin;
      } catch {
        return "";
      }
    })
    .filter(Boolean);
  // APP_URL's origin is always an allowed target.
  const appUrl = (process.env.APP_URL || "").trim();
  if (appUrl) {
    try {
      list.push(new URL(appUrl).origin);
    } catch {
      /* ignore malformed APP_URL */
    }
  }
  return Array.from(new Set(list));
}

/**
 * Resolve and validate a launch target. Returns the safe absolute URL to
 * redirect to, or null when the target is missing/foreign/dev-default and must
 * be rejected. Relative targets are resolved against APP_URL; a bare "/" dev
 * default is refused in production.
 */
export function resolveLaunchTarget(
  rawTarget: string | undefined,
  opts: { appUrl?: string; allowlist?: string[]; prod?: boolean } = {},
): string | null {
  const appUrl = (opts.appUrl ?? process.env.APP_URL ?? "").trim();
  const allowlist = opts.allowlist ?? targetOriginAllowlist();
  const prod = opts.prod ?? isProdLike();
  const target = (rawTarget ?? "").trim();

  // No target, or the "/" dev default: allowed only when APP_URL is set
  // (redirect to the app root); refused in production without APP_URL.
  if (target === "" || target === "/") {
    if (appUrl) return new URL("/", appUrl).toString();
    return prod ? null : "/";
  }

  let resolved: URL;
  try {
    // Relative targets resolve against APP_URL; absolute ones parse directly.
    resolved = target.startsWith("/")
      ? new URL(target, appUrl || "http://localhost")
      : new URL(target);
  } catch {
    return null;
  }

  // In production the resolved origin MUST be on the allowlist.
  if (prod) {
    if (allowlist.length === 0) return null; // fail closed — no allowlist configured
    if (!allowlist.includes(resolved.origin)) return null;
    if (resolved.protocol !== "https:") return null;
  }
  return resolved.toString();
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
    const rawLinkTarget =
      claims["https://purl.imsglobal.org/spec/lti/claim/target_link_uri"] ?? target_link_uri ?? "/";
    // Validate the redirect target against the configured origin allowlist
    // BEFORE issuing a session — a foreign target_link_uri would otherwise
    // leak a freshly-signed AIVO session to an attacker-controlled origin.
    const linkTarget = resolveLaunchTarget(rawLinkTarget);
    if (linkTarget === null) {
      request.log?.warn(
        { issuer, target: rawLinkTarget },
        "LTI launch rejected: target_link_uri not on the allowlist",
      );
      return reply.code(400).send({ error: "invalid_target_link_uri" });
    }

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
   * tool here so we POST the score to the platform's lineitem URL with
   * a client-credentials access token. The token mint is done by the
   * caller and passed in `access_token`.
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
