import { randomUUID } from "node:crypto";
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import * as jose from "jose";
import {
  agsScoresUrl,
  httpsOrigin,
  isAllowedAgsLineitemUrl,
  isDeploymentActiveForPlatform,
  isDeploymentLabelRevoked,
  isNamedDeploymentActiveForPlatform,
  isResourceLinkDeploymentActive,
  isTenantActive,
  mintAgsAccessToken,
  resolvePlatformForResourceLink,
  resolvePlatformByIssuer,
} from "../lti/ags-token.js";
import { assertSafeOutboundUrl, type OutboundLookup } from "@aivo/security/outbound-url";
import { validateLtiLaunch, type LtiLaunchPayload } from "../services/lti13-launch-validator.js";
import { getRemoteJwks } from "../lti/jwks-cache.js";
import { getToolPublicJwks } from "../lti/tool-jwks.js";
import { mapLisRolesToAivoRole, type AivoRole } from "../lti/role-mapping.js";
import {
  getCurrentLtiSigningKey,
  ltiToolIssuer,
  filterSupportedScopes,
  mintLtiAccessToken,
  verifyLtiAccessToken,
  NRPS_MEMBERSHIP_SCOPE,
  AGS_SCORE_SCOPE,
} from "../lti/keys.js";
import { resolveLtiStore, type LtiRuntimeStore } from "../lti/store.js";
import { resolveCatalogActivity, unassignableActivityReason } from "../lti/activity-catalog.js";
import { isFeatureKilled } from "../lib/feature-gate.js";
import { createTenantFeatureGate, type TenantFeatureGate } from "../lib/tenant-feature-gate.js";
import {
  ltiScoreWriteAllowedByPolicy,
  providerPolicyRejection,
  resolvePublishedProviderPolicy,
} from "../lib/provider-policy.js";
import {
  assertLtiNotKilled,
  assertTenantLtiAllowed,
  extractBearerTenantId,
  sendLtiFeatureDisabled,
} from "../lti/tenant-runtime-gate.js";
import { verifyJWT, matchesLegacyInternalSecret, decidePlatformCapability } from "@aivo/security";
import { and, eq, isNull, sql } from "drizzle-orm";
import {
  appendAudit,
  auditEvents,
  classroomCoTeachers,
  classroomEnrollments,
  classrooms,
  idempotencyKeys,
  integrationConnections,
  learners,
  lmsAssignments,
  ltiDeployments,
  ltiPlatforms,
} from "@aivo/db";
import { audited } from "@aivo/audit-client";
import { isUuid, resolveJitProvisioner, runLaunchJit, type LtiJitProvisioner } from "../lti/jit.js";
import {
  LIS_CLAIM,
  parseLaunchAssignmentClaims,
  planLaunchAssignment,
  resolveStoredLineitemUrl,
} from "../lti/assignment-binding.js";
import {
  DEEP_LINK_TOKEN_USE,
  handleDeepLinkSelections,
  registerLtiDeepLinkingRoutes,
  verifyDeepLinkSession,
} from "./lti-deep-linking.js";
import {
  assertPlatformUrl,
  registerLtiDynamicRegistrationAdminRoutes,
  registerLtiDynamicRegistrationPublicRoutes,
} from "./lti-dynamic-registration.js";
import {
  upsertAgsLineitem,
  PlatformOwnedByAnotherTenantError,
  registerPlatform,
  listPlatforms,
  updatePlatform,
  deletePlatform,
  UnregisteredPlatformError,
  UnregisteredDeploymentError,
  PlatformNotFoundError,
  type LtiDb,
  type PlatformLookupRecord,
} from "../lti/persistence.js";
import { integrationRouteLog, loggableId, loggableUrl } from "../lib/route-log.js";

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
/** Upper bound on an AGS score comment forwarded to the platform. */
const MAX_AGS_COMMENT = 1000;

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

const PLATFORM_REGISTRATION_ROLES = new Set(["PLATFORM_ADMIN", "DISTRICT_ADMIN"]);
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
  if (matchesLegacyInternalSecret(presented, expected)) {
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

const MAX_AGS_ENDPOINTS = 20;
const AGS_ENDPOINTS_ERROR = `agsEndpoints must be an array of at most ${MAX_AGS_ENDPOINTS} https origins`;

/**
 * Normalize a registration's extra AGS origins: undefined when absent,
 * the de-duplicated https origins when valid, null when invalid.
 */
function parseAgsEndpoints(value: unknown): string[] | undefined | null {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.length > MAX_AGS_ENDPOINTS) return null;
  const origins = new Set<string>();
  for (const entry of value) {
    const origin = httpsOrigin(entry);
    if (!origin) return null;
    origins.add(origin);
  }
  return [...origins];
}

/**
 * Authenticate an admin caller for platform-registration endpoints. Returns the
 * verified claims, or null after sending a 401/403 (caller should return).
 */
async function requirePlatformAdmin(
  req: { headers: Record<string, unknown> },
  reply: { code: (n: number) => { send: (b: unknown) => unknown } },
  allowSchoolRead = false,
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
    if (!PLATFORM_REGISTRATION_ROLES.has(payload.role) && !(allowSchoolRead && payload.role === "SCHOOL_ADMIN")) {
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
 *   - GET /api/lti/jwks (the registered jwks_uri) + /.well-known/jwks.json —
 *     AIVO's public tool keys (src/lti/tool-jwks.ts).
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
  /** LIS claim: `person_sourcedid` is the SIS roster id (JIT roster match). */
  "https://purl.imsglobal.org/spec/lti/claim/lis"?: { person_sourcedid?: string };
  email?: string;
  name?: string;
  nonce?: string;
}

/**
 * Accepted id_token signature algorithms. Pinned (BX11): RS256 is the IMS
 * baseline, ES256 the spec'd ECDSA alternative. Anything else — above all a
 * symmetric alg that could be keyed off public material — is refused before
 * key lookup.
 */
const LAUNCH_ACCEPTED_ALGS = ["RS256", "ES256"];

/**
 * Verify a launch id_token against a REGISTERED platform's stored JWKS URL.
 * The registration — never the request body — is the authority for the key
 * set, issuer, and audience (BX11: a caller-supplied key URL let anyone with
 * a registered issuer sign their own launch).
 */
async function verifyLaunchJwt(
  idToken: string,
  platform: { issuer: string; clientId: string; jwksUrl: string },
  lookup?: OutboundLookup,
): Promise<LaunchClaims> {
  const jwks = await guardedRemoteJwks(platform.jwksUrl, lookup);
  const { payload } = await jose.jwtVerify(idToken, jwks, {
    issuer: platform.issuer,
    audience: platform.clientId,
    algorithms: LAUNCH_ACCEPTED_ALGS,
  });
  return payload as LaunchClaims;
}

/**
 * IX04: the registered JWKS URL is fetched only after the platform URL guard
 * (https + public address via assertSafeOutboundUrl; loopback stubs off
 * production only) — the same posture as the AGS token path.
 */
async function guardedRemoteJwks(jwksUrl: string, lookup?: OutboundLookup) {
  await assertPlatformUrl(jwksUrl, lookup);
  return getRemoteJwks(jwksUrl);
}

/**
 * The client_id candidates a launch token asserts, in trust order: `azp`
 * first (IMS requires it when `aud` is an array), then the aud entries.
 * Used ONLY to look up the registration — the signature check then verifies
 * the token against that registration's pinned issuer + audience + JWKS.
 */
function tokenClientIdCandidates(payload: jose.JWTPayload): string[] {
  const out: string[] = [];
  const azp = (payload as { azp?: unknown }).azp;
  if (typeof azp === "string" && azp) out.push(azp);
  const aud = payload.aud;
  for (const a of Array.isArray(aud) ? aud : aud ? [aud] : []) {
    if (typeof a === "string" && a && !out.includes(a)) out.push(a);
  }
  return out;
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
  opts: {
    store?: LtiRuntimeStore;
    fetchImpl?: typeof fetch;
    outboundLookup?: OutboundLookup;
    gate?: TenantFeatureGate;
  } = {},
): void {
  const store = resolveLtiStore(db, opts.store);
  const gate = opts.gate ?? createTenantFeatureGate((db as any) ?? null);
  ensureFormBodyParser(app);

  // IX04: the public Dynamic Registration leg (GET /api/lti/register) —
  // authenticated by the signed, tenant-bound, single-use registration
  // token it carries, like the other protocol legs here.
  registerLtiDynamicRegistrationPublicRoutes(app, store, {
    secret: sessionSecretBytes,
    launchRedirectUri: toolLaunchRedirectUri,
    db,
    gate,
    fetchImpl: opts.fetchImpl,
    outboundLookup: opts.outboundLookup,
  });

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
    if (!assertLtiNotKilled(reply)) return;
    const params: LoginParams = {
      ...((request.query as LoginParams) ?? {}),
      ...(typeof request.body === "object" && request.body !== null
        ? (request.body as LoginParams)
        : {}),
    };
    const rawIss = typeof params.iss === "string" ? params.iss.trim() : "";
    const platforms = rawIss
      ? await store.findPlatforms({
          issuer: rawIss,
          clientId: params.client_id?.trim() || undefined,
        })
      : [];
    if (platforms.length > 1) {
      let anyTenantEnabled = false;
      for (const candidate of platforms) {
        if (await gate.enabledFor(candidate.tenantId || null, "lti13")) {
          anyTenantEnabled = true;
          break;
        }
      }
      if (!anyTenantEnabled) {
        sendLtiFeatureDisabled(reply);
        return;
      }
    } else {
      const candidateTenantId = platforms.length === 1 ? platforms[0].tenantId || null : null;
      const gateCheck = await assertTenantLtiAllowed({
        db,
        gate,
        tenantId: candidateTenantId,
        reply,
      });
      if (!gateCheck.ok) return;
    }

    const missing = (["iss", "login_hint", "target_link_uri"] as const).filter(
      (k) => typeof params[k] !== "string" || !params[k]!.trim(),
    );
    if (missing.length > 0) {
      return reply.code(400).send({ error: "missing_login_parameters", missing });
    }
    const iss = params.iss!.trim();
    const targetLinkUri = params.target_link_uri!.trim();

    if (platforms.length === 0) {
      integrationRouteLog.logger.warn({ iss: loggableUrl(iss), clientId: loggableId(params.client_id) }, "LTI login from unknown issuer");
      return reply.code(403).send({ error: "unregistered_platform" });
    }
    if (platforms.length > 1) {
      // Same issuer registered under multiple client_ids (e.g. cloud Canvas):
      // the platform must disambiguate with client_id per §5.1.1.2.
      return reply.code(400).send({ error: "client_id_required" });
    }
    const platform = platforms[0];
    if (db && typeof params.lti_deployment_id === "string" && params.lti_deployment_id.trim()) {
      const active = await isNamedDeploymentActiveForPlatform(
        db,
        platform.id,
        params.lti_deployment_id.trim(),
      );
      if (!active) {
        return reply.code(409).send({ error: "deployment_inactive" });
      }
    }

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
      // Carried through so the launch leg can honour the deep-linked target
      // when the id_token itself has no target_link_uri claim — the launch
      // body never names a target (BX11: the launch reads only id_token and
      // state).
      target_link_uri: targetLinkUri,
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
      // BX11: redirect_uri is AIVO's LAUNCH endpoint — the platform form-posts
      // the id_token there. It was previously the target_link_uri, so a real
      // LMS's form post landed on the content page instead of /api/lti/launch.
      redirect_uri: toolLaunchRedirectUri(),
      state,
      nonce,
      login_hint: params.login_hint!,
    });
    if (params.lti_message_hint) auth.set("lti_message_hint", params.lti_message_hint);

    const sep = platform.authLoginUrl.includes("?") ? "&" : "?";
    integrationRouteLog.logger.info(
      { event: "lti.login.initiated", issuer: platform.issuer, clientId: platform.clientId },
      "LTI OIDC login initiated",
    );
    return reply.redirect(`${platform.authLoginUrl}${sep}${auth.toString()}`);
  };

  // This is the ONLY login leg: it mints the HS256 state + store-held
  // nonce that /api/lti/launch consumes.
  if (!app.hasRoute({ method: "GET", url: "/api/lti/login" })) {
    app.get("/api/lti/login", loginHandler);
    app.post(
      "/api/lti/login",
      {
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
  }

  /**
   * AIVO's public tool JWKS — platforms verify our deep-linking responses,
   * AGS client assertions and access tokens against these keys.
   * Public unless the fleet break-glass kill switch (`AIVO_KILL_LTI_13`) is
   * engaged so districts with tenant-scoped `lti13: true` (while fleet default
   * is false) and pre-launch LMS validators can verify AIVO's public keys.
   */
  const jwksHandler = async (_request: FastifyRequest, reply: FastifyReply) => {
    if (!assertLtiNotKilled(reply)) return;
    const { keys, complete } = await getToolPublicJwks(db);
    if (!complete) {
      integrationRouteLog.logger.warn({ event: "lti.jwks.db_keys_unavailable" }, "LTI JWKS served without the oidc_signing_keys set");
    }
    reply.header("cache-control", complete ? "public, max-age=300" : "no-store");
    return { keys };
  };
  app.get("/.well-known/jwks.json", jwksHandler);
  app.get("/api/lti/jwks", jwksHandler);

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
      ...audited("lti.token_issued", {
        entityType: "lti_platform",
        entityId: (req) =>
          String((req.body as { client_assertion?: string })?.client_assertion ? "client_assertion" : ""),
        detailsAllowlist: ["scope"],
        details: (req) => ({ scope: (req.body as { scope?: string })?.scope }),
      }),
    },
    async (request, reply) => {
      if (!assertLtiNotKilled(reply)) return;
      const b = request.body ?? {};
      let peekPlatform: PlatformLookupRecord | undefined;
      let peekClientId = "";
      if (typeof b.client_assertion === "string" && b.client_assertion) {
        try {
          const decoded = jose.decodeJwt(b.client_assertion);
          const cid = typeof decoded.sub === "string" ? decoded.sub : "";
          if (cid && decoded.iss === cid) {
            peekClientId = cid;
            [peekPlatform] = await store.findPlatforms({ clientId: cid });
          }
        } catch {
          /* malformed assertion handled below after tenant gate */
        }
      }
      const gateCheck = await assertTenantLtiAllowed({
        db,
        gate,
        tenantId: peekPlatform?.tenantId || null,
        reply,
      });
      if (!gateCheck.ok) return;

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

      if (!peekClientId) {
        try {
          const unverified = jose.decodeJwt(b.client_assertion);
          const cid = typeof unverified.sub === "string" ? unverified.sub : "";
          if (!cid || unverified.iss !== cid) {
            return reply.code(401).send({ error: "invalid_client" });
          }
          peekClientId = cid;
        } catch {
          return reply.code(400).send({ error: "invalid_request" });
        }
      }
      const platform = peekPlatform ?? (await store.findPlatforms({ clientId: peekClientId }))[0];
      if (!platform) {
        return reply.code(401).send({ error: "invalid_client" });
      }

      try {
        const jwks = await guardedRemoteJwks(platform.jwksUrl, opts.outboundLookup);
        const { payload } = await jose.jwtVerify(b.client_assertion, jwks, { issuer: peekClientId });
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
        integrationRouteLog.logger.warn({ err, clientId: peekClientId }, "LTI client assertion rejected");
        return reply.code(401).send({ error: "invalid_client" });
      }

      const rawScopes = filterSupportedScopes(String(b.scope ?? ""));
      if (rawScopes.length === 0) {
        return reply.code(400).send({ error: "invalid_scope" });
      }
      const scoreAllowed = !gateCheck.policy || ltiScoreWriteAllowedByPolicy(gateCheck.policy);
      const scopes = scoreAllowed ? rawScopes : rawScopes.filter((s) => s !== AGS_SCORE_SCOPE);
      if (scopes.length === 0) {
        return reply.code(409).send({
          error: "write_capability_disabled",
          code: "write_capability_disabled",
        });
      }
      let accessToken: string;
      try {
        accessToken = await mintLtiAccessToken({
          clientId: peekClientId,
          scopes,
          platformId: platform.id,
          tenantId: platform.tenantId || undefined,
        });
      } catch {
        return reply.code(500).send({ error: "LTI_PRIVATE_KEY not configured" });
      }
      integrationRouteLog.logger.info(
        { event: "lti.token.issued", clientId: peekClientId, scopes },
        "LTI client-credentials token issued",
      );
      return reply.send({
        access_token: accessToken,
        token_type: "Bearer",
        expires_in: 3600,
        scope: scopes.join(" "),
      });
    },
  );

  /**
   * GET /api/lti/nrps/contexts/:contextId/memberships — Names and Role
   * Provisioning Service v2.
   */
  app.get<{ Params: { contextId: string } }>(
    "/api/lti/nrps/contexts/:contextId/memberships",
    async (request, reply) => {
      if (!assertLtiNotKilled(reply)) return;
      const bearerTenantId = await extractBearerTenantId(request.headers);
      const gateCheck = await assertTenantLtiAllowed({
        db,
        gate,
        tenantId: bearerTenantId,
        reply,
      });
      if (!gateCheck.ok) return;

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

  /**
   * GET /api/lti/assignments/:assignmentId — Resolve a bound AIVO LMS
   * assignment for the launched learner or instructor in their own tenant.
   * Enforces tenant isolation, kill switches, tenant feature flags, provider
   * policy, active deployment/connection state, learner consent, and classroom
   * membership/teaching ownership.
   */
  const ASSIGNMENT_VIEW_ROLES = new Set([
    "LEARNER",
    "TEACHER",
    "SCHOOL_ADMIN",
    "DISTRICT_ADMIN",
    "PLATFORM_ADMIN",
  ]);
  const API_PROVIDER_CONNECTOR: Record<string, string> = {
    google_classroom: "google_classroom",
    canvas: "canvas_lms",
    schoology: "schoology",
  };

  if (!app.hasRoute({ method: "GET", url: "/api/lti/assignments/:assignmentId" })) {
    app.get<{ Params: { assignmentId: string }; Querystring: { tenantId?: string } }>(
      "/api/lti/assignments/:assignmentId",
      async (request, reply) => {
        const auth = request.headers.authorization;
        if (typeof auth !== "string" || !auth.startsWith("Bearer ")) {
          return reply.code(401).send({ error: "unauthorized" });
        }
        let claims: { sub?: unknown; role?: unknown; tenantId?: unknown };
        try {
          claims = (await verifyJWT(auth.slice(7))) as {
            sub?: unknown;
            role?: unknown;
            tenantId?: unknown;
          };
        } catch {
          return reply.code(401).send({ error: "unauthorized" });
        }
        const role = String(claims.role ?? "");
        if (!ASSIGNMENT_VIEW_ROLES.has(role) || !isUuid(claims.sub)) {
          return reply.code(403).send({ error: "forbidden" });
        }
        const requestedTenant =
          role === "PLATFORM_ADMIN" && typeof request.query?.tenantId === "string" && request.query.tenantId
            ? request.query.tenantId
            : claims.tenantId;
        if (!isUuid(requestedTenant)) {
          return reply.code(403).send({ error: "forbidden" });
        }
        const tenantId = String(requestedTenant);
        const userId = String(claims.sub);

        if (!isUuid(request.params?.assignmentId)) {
          return reply.code(404).send({ error: "assignment_not_found" });
        }
        if (!db) {
          return reply.code(503).send({ error: "database_unavailable" });
        }

        const [row] = await (db as any)
          .select()
          .from(lmsAssignments)
          .where(and(eq(lmsAssignments.id, request.params.assignmentId), eq(lmsAssignments.tenantId, tenantId)))
          .limit(1);
        if (!row) {
          return reply.code(404).send({ error: "assignment_not_found" });
        }

        if (row.provider === "lti") {
          const gateCheck = await assertTenantLtiAllowed({ db, gate, tenantId, reply });
          if (!gateCheck.ok) return;

          if (row.resourceLinkId) {
            const rlCheck = await isResourceLinkDeploymentActive(
              db,
              row.resourceLinkId,
              tenantId,
              row.platformId,
            );
            if (!rlCheck.ok) {
              return reply.code(409).send({ error: rlCheck.code });
            }
          } else {
            if (row.platformId) {
              const [plat] = await (db as any)
                .select({ id: ltiPlatforms.id })
                .from(ltiPlatforms)
                .where(and(eq(ltiPlatforms.id, row.platformId), eq(ltiPlatforms.tenantId, tenantId)))
                .limit(1);
              if (!plat) {
                return reply.code(409).send({ error: "deployment_inactive" });
              }
              const depRows = await (db as any)
                .select({ label: ltiDeployments.label, registered: ltiDeployments.registered })
                .from(ltiDeployments)
                .where(eq(ltiDeployments.platformId, row.platformId));
              if (
                Array.isArray(depRows) &&
                depRows.length > 0 &&
                depRows.every((d: any) => isDeploymentLabelRevoked(d.label))
              ) {
                return reply.code(409).send({ error: "deployment_inactive" });
              }
            }
            if (role === "LEARNER") {
              return reply.code(409).send({
                error: "assignment_pending_link",
                detail: "Launch this assignment from your LMS course link so AIVO can bind your resource link.",
              });
            }
          }
        } else {
          if (isFeatureKilled("classroomSync") || !(await gate.enabledFor(tenantId, "classroomSync"))) {
            return reply.code(409).send({ error: "feature_disabled", feature: "classroomSync" });
          }
          if (!(await isTenantActive(db, tenantId))) {
            return reply.code(403).send({ error: "tenant_inactive" });
          }
          const connectorId = API_PROVIDER_CONNECTOR[String(row.provider)] ?? String(row.provider);
          const policy = await resolvePublishedProviderPolicy(db, connectorId, tenantId);
          if (policy && !policy.allowed) {
            const rej = providerPolicyRejection(policy);
            return reply.code(rej.status).send(rej.body);
          }
          if (row.connectionId) {
            const [conn] = await (db as any)
              .select({ status: integrationConnections.status })
              .from(integrationConnections)
              .where(
                and(
                  eq(integrationConnections.id, row.connectionId),
                  eq(integrationConnections.tenantId, tenantId),
                ),
              )
              .limit(1);
            if (!conn || (conn.status !== "active" && conn.status !== "authorized")) {
              return reply.code(409).send({ error: "connection_inactive" });
            }
          }
        }

        if (row.status === "archived" && role === "LEARNER") {
          return reply.code(409).send({ error: "assignment_archived" });
        }

        let classroom: { id: string; name: string; teacherId: string | null } | null = null;
        if (row.classroomId) {
          const [c] = await (db as any)
            .select({
              id: classrooms.id,
              name: classrooms.name,
              teacherId: classrooms.teacherId,
            })
            .from(classrooms)
            .where(and(eq(classrooms.id, row.classroomId), eq(classrooms.tenantId, tenantId)))
            .limit(1);
          classroom = c ?? null;
        }

        let learnerId: string | null = null;
        if (role === "LEARNER") {
          const liveConsent = await store.hasLiveStudentDataConsent(tenantId);
          if (!liveConsent) {
            return reply.code(403).send({ error: "consent_basis_missing" });
          }
          if (!row.classroomId) {
            return reply.code(403).send({ error: "not_enrolled_in_classroom" });
          }
          const [enrolled] = await (db as any)
            .select({ learnerId: learners.id })
            .from(classroomEnrollments)
            .innerJoin(learners, eq(learners.id, classroomEnrollments.learnerId))
            .where(
              and(
                eq(classroomEnrollments.classroomId, row.classroomId),
                isNull(classroomEnrollments.removedAt),
                eq(learners.userId, userId),
                eq(learners.tenantId, tenantId),
              ),
            )
            .limit(1);
          if (!enrolled) {
            return reply.code(403).send({ error: "not_enrolled_in_classroom" });
          }
          learnerId = String(enrolled.learnerId);
        } else if (role === "TEACHER") {
          let teaches = row.createdByUserId === userId || classroom?.teacherId === userId;
          if (!teaches && row.classroomId) {
            const [coTeacher] = await (db as any)
              .select({ id: classroomCoTeachers.id })
              .from(classroomCoTeachers)
              .where(
                and(
                  eq(classroomCoTeachers.classroomId, row.classroomId),
                  eq(classroomCoTeachers.userId, userId),
                  eq(classroomCoTeachers.status, "active"),
                ),
              )
              .limit(1);
            teaches = Boolean(coTeacher);
          }
          if (!teaches) {
            return reply.code(403).send({ error: "not_course_teacher" });
          }
        }

        const catalogActivity = resolveCatalogActivity(String(row.activityType), String(row.activityId));
        return reply.send({
          assignment: {
            id: row.id,
            tenantId: row.tenantId,
            provider: row.provider,
            activityType: row.activityType,
            activityId: row.activityId,
            title: row.title,
            gradingMode: row.gradingMode,
            scoreMaximum: Number(row.scoreMaximum),
            status: row.status,
            classroomId: row.classroomId ?? null,
            classroomName: classroom?.name ?? null,
            externalCourseId: row.externalCourseId,
            resourceLinkBound: Boolean(row.resourceLinkId),
            lineitemBound: Boolean(row.lineitemUrl),
          },
          activity: catalogActivity
            ? {
                activityType: catalogActivity.activityType,
                activityId: catalogActivity.activityId,
                title: catalogActivity.title,
                subject: catalogActivity.subject ?? null,
                gradeBand: catalogActivity.gradeBand ?? null,
              }
            : null,
          viewerRole: role,
          learnerId,
        });
      },
    );
  }
}

export function registerLtiRoutes(
  app: FastifyInstance,
  db?: LtiDb,
  opts: {
    store?: LtiRuntimeStore;
    outboundLookup?: OutboundLookup;
    jit?: LtiJitProvisioner;
    gate?: TenantFeatureGate;
  } = {},
): void {
  const store = resolveLtiStore(db, opts.store);
  const jit = resolveJitProvisioner(opts.jit);
  const gate = opts.gate ?? createTenantFeatureGate((db as any) ?? null);
  ensureFormBodyParser(app);

  // IX04: district admin registration-token minting + the manual form's tool
  // configuration (identity-JWT authenticated), and the deep-linking
  // activity catalogue (teacher JWT + deep-link session).
  registerLtiDynamicRegistrationAdminRoutes(app, {
    secret: sessionSecretBytes,
    launchRedirectUri: toolLaunchRedirectUri,
    db,
    gate,
  });
  registerLtiDeepLinkingRoutes(app, store, { secret: sessionSecretBytes, db, gate });

  app.post<{
    Body: { payload: LtiLaunchPayload; productionMode?: boolean; trustedIssuers?: string[] };
  }>("/api/lti/validate", async (request, reply) => {
    if (!assertLtiNotKilled(reply)) return;
    const bearerTenantId = await extractBearerTenantId(request.headers);
    const gateCheck = await assertTenantLtiAllowed({
      db,
      gate,
      tenantId: bearerTenantId,
      reply,
    });
    if (!gateCheck.ok) return;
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

  // GET /api/lti/jwks (AIVO's public tool key set) is registered by
  // registerLtiOidcRoutes only — it serves the LTI keys AIVO signs with
  // unioned with the oidc_signing_keys set (src/lti/tool-jwks.ts).

  function resolveLtiAdminTenant(
    claims: { role: string; tenantId: string },
    requestedTenant: unknown,
    reply: FastifyReply,
  ): string | null {
    const requested = typeof requestedTenant === "string" ? requestedTenant.trim() : "";
    if (claims.role === "PLATFORM_ADMIN") {
      const target = requested || claims.tenantId;
      if (!target || !isUuid(target)) {
        reply.code(400).send({ error: "A valid tenantId UUID is required" });
        return null;
      }
      return target;
    }
    if (requestedTenant !== undefined && requestedTenant !== null && requested !== "") {
      if (requested !== claims.tenantId) {
        reply.code(403).send({ error: "Cannot manage LTI platforms for another tenant" });
        return null;
      }
    }
    if (!claims.tenantId) {
      reply.code(400).send({ error: "Token is missing a tenant" });
      return null;
    }
    return claims.tenantId;
  }

  /**
   * GET /api/lti/platforms — list a tenant's registered LTI platforms.
   * POST /api/lti/platforms — register/update a platform (+ deployments).
   *
   * PLATFORM_ADMIN may specify `?tenantId=` / `body.tenantId` (falling back
   * to claims.tenantId); district admins remain strictly locked to
   * their token's tenant. School admins may read, but not mutate, the registry.
   * NOT feature-gated so operators can configure LMS
   * platforms before enabling AIVO_FEATURE_LTI_13.
   */
  app.get<{ Querystring: { tenantId?: string } }>("/api/lti/platforms", async (request, reply) => {
    const claims = await requirePlatformAdmin(request, reply, true);
    if (!claims) return;
    if (!db) return reply.code(503).send({ error: "LTI registry not available (no database)" });
    const tenantId = resolveLtiAdminTenant(claims, request.query?.tenantId, reply);
    if (!tenantId) return;
    const platforms = await listPlatforms(db, tenantId);
    return { platforms, count: platforms.length, tenantId };
  });

  app.post<{
    Body: {
      tenantId?: string;
      issuer?: string;
      clientId?: string;
      jwksUrl?: string;
      authTokenUrl?: string;
      authLoginUrl?: string;
      label?: string;
      agsEndpoints?: string[];
      deployments?: Array<{ deploymentId: string; label?: string }>;
    };
  }>("/api/lti/platforms", async (request, reply) => {
    const claims = await requirePlatformAdmin(request, reply);
    if (!claims) return;
    if (!db) return reply.code(503).send({ error: "LTI registry not available (no database)" });
    const b = request.body ?? {};
    const tenantId = resolveLtiAdminTenant(claims, b.tenantId, reply);
    if (!tenantId) return;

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
    const agsEndpoints = parseAgsEndpoints(b.agsEndpoints);
    if (agsEndpoints === null) {
      return reply.code(400).send({ error: AGS_ENDPOINTS_ERROR });
    }
    let result: Awaited<ReturnType<typeof registerPlatform>>;
    try {
      result = await registerPlatform(db, {
        tenantId,
        issuer: b.issuer!,
        clientId: b.clientId!,
        jwksUrl: b.jwksUrl!,
        authTokenUrl: b.authTokenUrl!,
        authLoginUrl: b.authLoginUrl!,
        label: typeof b.label === "string" ? b.label : undefined,
        agsEndpoints,
        deployments: Array.isArray(b.deployments)
          ? b.deployments.filter(
              (d) => d && typeof d.deploymentId === "string" && d.deploymentId.trim(),
            )
          : undefined,
      });
    } catch (err) {
      if (err instanceof PlatformOwnedByAnotherTenantError) {
        return reply.code(409).send({
          error: "platform_already_registered",
          code: "lti.platform_tenant_conflict",
        });
      }
      throw err;
    }
    integrationRouteLog.logger.info(
      {
        event: "lti.platform.registered",
        actor: claims.sub,
        tenantId,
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
    Querystring: { tenantId?: string };
    Body: {
      tenantId?: string;
      jwksUrl?: string;
      authTokenUrl?: string;
      authLoginUrl?: string;
      label?: string | null;
      agsEndpoints?: string[];
      deployments?: Array<{ deploymentId: string; label?: string }>;
    };
  }>("/api/lti/platforms/:id", async (request, reply) => {
    const claims = await requirePlatformAdmin(request, reply);
    if (!claims) return;
    if (!db) return reply.code(503).send({ error: "LTI registry not available (no database)" });
    const b = request.body ?? {};
    const tenantId = resolveLtiAdminTenant(claims, b.tenantId ?? request.query?.tenantId, reply);
    if (!tenantId) return;

    let labelPatch: string | null | undefined;
    if (b.label === null) labelPatch = null;
    else if (typeof b.label === "string") labelPatch = b.label;
    const agsEndpoints = parseAgsEndpoints(b.agsEndpoints);
    if (agsEndpoints === null) {
      return reply.code(400).send({ error: AGS_ENDPOINTS_ERROR });
    }
    try {
      const view = await updatePlatform(db, request.params.id, {
        tenantId,
        jwksUrl: typeof b.jwksUrl === "string" ? b.jwksUrl : undefined,
        authTokenUrl: typeof b.authTokenUrl === "string" ? b.authTokenUrl : undefined,
        authLoginUrl: typeof b.authLoginUrl === "string" ? b.authLoginUrl : undefined,
        label: labelPatch,
        agsEndpoints,
        deployments: Array.isArray(b.deployments)
          ? b.deployments.filter(
              (d) => d && typeof d.deploymentId === "string" && d.deploymentId.trim(),
            )
          : undefined,
      });
      integrationRouteLog.logger.info(
        {
          event: "lti.platform.updated",
          actor: claims.sub,
          tenantId,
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
   * Tenant-scoped: returns 404 if the row is not owned by the resolved tenant.
   */
  app.delete<{ Params: { id: string }; Querystring: { tenantId?: string }; Body: { tenantId?: string } }>(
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
    const tenantId = resolveLtiAdminTenant(
      claims,
      request.query?.tenantId ?? request.body?.tenantId,
      reply,
    );
    if (!tenantId) return;

    const ok = await deletePlatform(db, request.params.id, tenantId);
    if (!ok) return reply.code(404).send({ error: "Platform not found" });
    integrationRouteLog.logger.info(
      {
        event: "lti.platform.deleted",
        actor: claims.sub,
        tenantId,
        platformId: request.params.id,
      },
      "LTI platform deleted",
    );
    return reply.code(204).send();
    },
  );

  /**
   * GET /api/lti/posture — content-free LTI 1.3 operational posture
   * summary (platform/deployment counts, launches, NRPS memberships, and
   * AGS passback ledger status counts). Platform operators with read
   * capabilities can inspect fleet or per-tenant posture; district/school
   * admins are strictly tenant-scoped.
   */
  app.get<{ Querystring: { tenantId?: string } }>("/api/lti/posture", async (request, reply) => {
    const auth = request.headers["authorization"];
    if (typeof auth !== "string" || !auth.startsWith("Bearer ")) {
      return reply.code(401).send({ error: "Missing authorization header" });
    }
    let claims: any;
    try {
      claims = await verifyJWT(auth.slice(7));
    } catch {
      return reply.code(401).send({ error: "Invalid token" });
    }
    const isTenantAdmin = claims.role === "DISTRICT_ADMIN" || claims.role === "SCHOOL_ADMIN";
    const hasPlatformRead =
      claims.role === "PLATFORM_ADMIN" ||
      (["tenants.read", "platform.read", "security.read", "compliance.read"] as const).some(
        (cap) => decidePlatformCapability(claims, cap).allowed,
      );
    if (!isTenantAdmin && !hasPlatformRead) {
      return reply.code(403).send({ error: "Insufficient permissions" });
    }

    const requestedTenant = request.query?.tenantId?.trim() || "";
    let tenantFilter: string | null = null;
    if (isTenantAdmin && !hasPlatformRead) {
      if (requestedTenant && requestedTenant !== claims.tenantId) {
        return reply.code(403).send({ error: "Cannot inspect LTI posture for another tenant" });
      }
      if (!claims.tenantId) return reply.code(400).send({ error: "Token is missing a tenant" });
      tenantFilter = String(claims.tenantId);
    } else if (requestedTenant) {
      if (!isUuid(requestedTenant)) {
        return reply.code(400).send({ error: "Invalid tenantId UUID" });
      }
      const canReadTenant =
        decidePlatformCapability(claims, "tenants.read").allowed ||
        decidePlatformCapability(claims, "compliance.read").allowed;
      if (!canReadTenant) {
        return reply.code(403).send({
          error: "forbidden",
          code: "platform.forbidden",
          required_capability: "tenants.read",
          reason: "missing_permission",
        });
      }
      tenantFilter = requestedTenant;
    }

    if (!db) return reply.code(503).send({ error: "LTI registry not available (no database)" });

    if (hasPlatformRead) {
      try {
        await appendAudit(db as any, "audit_events", auditEvents, {
          tenantId: tenantFilter,
          userId: typeof claims.sub === "string" && isUuid(claims.sub) ? claims.sub : null,
          eventType: "platform.lti.posture.read",
          resourceType: "lti_posture",
          resourceId: tenantFilter ?? "fleet",
          details: {
            actorRole: claims.role ?? null,
            scope: tenantFilter ? "tenant" : "fleet",
          },
        });
      } catch {
        return reply.code(503).send({ error: "temporarily_unavailable" });
      }
    }

    const tenantCond = tenantFilter ? sql`p.tenant_id = ${tenantFilter}::uuid` : sql`true`;
    const [platformStatsRaw, deploymentStatsRaw, launchStatsRaw, passbackStatsRaw] = await Promise.all([
      db.execute(sql`
        SELECT
          count(*)::int AS total,
          count(distinct p.tenant_id)::int AS tenants_with_platform
        FROM lti_platforms p
        WHERE ${tenantCond}
      `),
      db.execute(sql`
        SELECT
          count(d.id)::int AS total,
          count(d.id) FILTER (WHERE d.registered IS TRUE)::int AS registered,
          count(d.id) FILTER (WHERE d.registered IS FALSE)::int AS auto_recorded
        FROM lti_deployments d
        INNER JOIN lti_platforms p ON p.id = d.platform_id
        WHERE ${tenantCond}
      `),
      db.execute(sql`
        SELECT
          count(distinct c.id)::int AS contexts,
          count(distinct rl.id)::int AS resource_links,
          count(distinct m.id)::int AS memberships,
          max(m.last_launch_at) AS last_launch_at,
          count(distinct li.id)::int AS lineitems
        FROM lti_platforms p
        LEFT JOIN lti_deployments d ON d.platform_id = p.id
        LEFT JOIN lti_contexts c ON c.deployment_id = d.id
        LEFT JOIN lti_resource_links rl ON rl.context_id = c.id
        LEFT JOIN lti_context_memberships m ON m.context_id = c.id
        LEFT JOIN lti_ags_lineitems li ON li.resource_link_id = rl.id
        WHERE ${tenantCond}
      `),
      db.execute(sql`
        SELECT
          (SELECT count(*)::int FROM lms_assignments a WHERE a.provider = 'lti' ${tenantFilter ? sql`AND a.tenant_id = ${tenantFilter}::uuid` : sql``}) AS assignments,
          count(pa.id)::int AS total,
          count(pa.id) FILTER (WHERE pa.status = 'pending')::int AS pending,
          count(pa.id) FILTER (WHERE pa.status = 'posted')::int AS posted,
          count(pa.id) FILTER (WHERE pa.status = 'failed')::int AS failed,
          count(pa.id) FILTER (WHERE pa.status = 'dead')::int AS dead,
          count(pa.id) FILTER (WHERE pa.status = 'skipped')::int AS skipped
        FROM lms_passback_attempts pa
        ${tenantFilter ? sql`WHERE pa.tenant_id = ${tenantFilter}::uuid` : sql``}
      `),
    ]);

    const firstRow = (r: any) => (Array.isArray(r) ? r[0] : r?.rows?.[0]) ?? {};
    const pRow = firstRow(platformStatsRaw);
    const dRow = firstRow(deploymentStatsRaw);
    const lRow = firstRow(launchStatsRaw);
    const gRow = firstRow(passbackStatsRaw);

    return {
      scope: tenantFilter ? "tenant" : "fleet",
      tenantId: tenantFilter,
      readAt: new Date().toISOString(),
      platforms: {
        total: Number(pRow.total ?? 0),
        tenantsWithPlatform: Number(pRow.tenants_with_platform ?? 0),
      },
      deployments: {
        total: Number(dRow.total ?? 0),
        registered: Number(dRow.registered ?? 0),
        autoRecorded: Number(dRow.auto_recorded ?? 0),
      },
      launches: {
        contexts: Number(lRow.contexts ?? 0),
        resourceLinks: Number(lRow.resource_links ?? 0),
        memberships: Number(lRow.memberships ?? 0),
        lastLaunchAt: lRow.last_launch_at ? new Date(lRow.last_launch_at).toISOString() : null,
      },
      gradePassback: {
        lineitems: Number(lRow.lineitems ?? 0),
        assignments: Number(gRow.assignments ?? 0),
        attempts: {
          total: Number(gRow.total ?? 0),
          pending: Number(gRow.pending ?? 0),
          posted: Number(gRow.posted ?? 0),
          failed: Number(gRow.failed ?? 0),
          dead: Number(gRow.dead ?? 0),
          skipped: Number(gRow.skipped ?? 0),
        },
      },
    };
  });

  /**
   * POST /api/lti/launch
   *
   * Body (application/x-www-form-urlencoded — the platform's real form post):
   *   id_token — the JWT signed by the LTI platform
   *   state    — the single-use signed state minted by /api/lti/login
   *
   * BX11: the platform registration — looked up from the TOKEN'S OWN iss +
   * azp/aud claims — is the sole authority for the JWKS URL, issuer and
   * audience the token is verified against. A body that tries to pin any of
   * them (platform_jwks_url / issuer / audience — the pre-BX11 contract that
   * let anyone with a registered issuer verify a self-signed token against
   * their own key set) is refused with 400 before anything is verified.
   * Accepted signature algorithms are pinned to RS256/ES256.
   *
   * Replay protection: `state` must verify (our HS256 signature), be unexpired
   * and unconsumed; the id_token `nonce` must be one WE issued on the login
   * leg, unconsumed, and younger than the 10-minute TTL. Both are consumed
   * atomically so a second launch with either value is rejected. The state is
   * additionally pinned to the registration (issuer + client_id) resolved
   * from the token, so a state minted for one platform cannot complete a
   * launch for another.
   *
   * Returns 302 into the web app's session-exchange route
   * (/api/integrations/lti/session) carrying a short-lived aivo_lti_session
   * JWT plus the deep-linked path; the web route verifies the token, writes
   * the platform session cookie, and forwards into the learner/teacher
   * surface per role.
   */
  app.post<{
    Body: Record<string, unknown>;
  }>(
    "/api/lti/launch",
    {
      ...audited("lti.launch", {
        entityType: "lti_launch",
        entityId: () => "lti_launch",
      }),
    },
    async (request, reply) => {
    if (!assertLtiNotKilled(reply)) return;
    const body = (request.body ?? {}) as Record<string, unknown>;
    const pinned = ["platform_jwks_url", "issuer", "audience"].filter((k) => body[k] !== undefined);
    let peekPlatform: PlatformLookupRecord | null = null;
    if (pinned.length === 0 && typeof body.id_token === "string" && body.id_token) {
      try {
        const decoded = jose.decodeJwt(body.id_token);
        const peekIss = typeof decoded.iss === "string" ? decoded.iss : "";
        const candidates = tokenClientIdCandidates(decoded);
        if (peekIss && candidates.length > 0) {
          for (const candidate of candidates) {
            const [match] = await store.findPlatforms({ issuer: peekIss, clientId: candidate });
            if (match) {
              peekPlatform = match;
              break;
            }
          }
        }
      } catch {
        /* malformed id_token handled after gate check */
      }
    }
    const gateCheck = await assertTenantLtiAllowed({
      db,
      gate,
      tenantId: peekPlatform?.tenantId || null,
      reply,
    });
    if (!gateCheck.ok) return;

    // The pre-BX11 contract accepted verification material from the caller.
    // Sending any of it is now a hard 400: a client still built against the
    // old contract must fail loudly, never fall through to attacker-pinned
    // verification.
    if (pinned.length > 0) {
      integrationRouteLog.logger.warn({ pinned }, "LTI launch body tried to pin verification material");
      return reply.code(400).send({
        error: "platform_pinning_in_body",
        detail: `the launch body must carry only id_token and state; refused: ${pinned.join(", ")}`,
      });
    }
    const id_token = typeof body.id_token === "string" ? body.id_token : "";
    const state = typeof body.state === "string" ? body.state : "";
    if (!id_token) {
      return reply.code(400).send({ error: "missing_launch_parameters" });
    }

    // ── resolve the REGISTERED platform from the token's own claims ────────
    let unverified: jose.JWTPayload;
    try {
      unverified = jose.decodeJwt(id_token);
    } catch {
      return reply.code(400).send({ error: "malformed_id_token" });
    }
    const tokenIssuer = typeof unverified.iss === "string" ? unverified.iss : "";
    const clientIdCandidates = tokenClientIdCandidates(unverified);
    if (!tokenIssuer || clientIdCandidates.length === 0) {
      return reply.code(401).send({ error: "unregistered_platform" });
    }
    let platform: PlatformLookupRecord | null = peekPlatform;
    if (!platform) {
      for (const candidate of clientIdCandidates) {
        const [match] = await store.findPlatforms({ issuer: tokenIssuer, clientId: candidate });
        if (match) {
          platform = match;
          break;
        }
      }
    }
    if (!platform) {
      integrationRouteLog.logger.warn({ iss: loggableUrl(tokenIssuer) }, "LTI launch for an unregistered platform");
      return reply.code(401).send({ error: "unregistered_platform" });
    }

    // ── verify the signature against the REGISTRATION's JWKS only ──────────
    let claims: LaunchClaims;
    try {
      claims = await verifyLaunchJwt(id_token, platform, opts.outboundLookup);
    } catch (err: any) {
      integrationRouteLog.logger.warn({ err, issuer: platform.issuer }, "LTI launch JWT verify failed");
      return reply.code(401).send({ error: "invalid_id_token" });
    }
    const issuer = platform.issuer;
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
    if (stateClaims.platform_iss !== issuer || stateClaims.client_id !== platform.clientId) {
      return reply.code(401).send({ error: "state_platform_mismatch" });
    }
    const stateConsume = await store.consumeOidcSecret("state", stateClaims.jti);
    if (stateConsume.status === "replayed") {
      integrationRouteLog.logger.warn({ issuer }, "LTI launch replayed state");
      return reply.code(401).send({ error: "state_replayed" });
    }
    if (stateConsume.status !== "ok") {
      return reply.code(401).send({ error: `state_${stateConsume.status}` });
    }

    // ── nonce: issued by us, unconsumed, younger than the TTL ──────────────
    const nonceConsume = await store.consumeOidcSecret("nonce", claims.nonce);
    if (nonceConsume.status === "unknown") {
      integrationRouteLog.logger.warn({ issuer }, "LTI launch with a nonce we never issued");
      return reply.code(401).send({ error: "unknown_nonce" });
    }
    if (nonceConsume.status === "replayed") {
      integrationRouteLog.logger.warn({ issuer }, "LTI launch nonce replay rejected");
      return reply.code(401).send({ error: "nonce_replayed" });
    }
    if (nonceConsume.status === "expired") {
      return reply.code(401).send({ error: "nonce_expired" });
    }
    if (nonceConsume.issuer && nonceConsume.issuer !== issuer) {
      return reply.code(401).send({ error: "nonce_platform_mismatch" });
    }

    if (db && typeof (db as any).select === "function") {
      const depRows = await (db as any)
        .select({ label: ltiDeployments.label })
        .from(ltiDeployments)
        .where(
          and(
            eq(ltiDeployments.platformId, platform.id),
            eq(ltiDeployments.deploymentId, deploymentId),
          ),
        )
        .limit(1);
      if (depRows?.[0] && isDeploymentLabelRevoked(depRows[0].label)) {
        integrationRouteLog.logger.warn({ issuer, deploymentId }, "LTI launch refused: deployment revoked");
        return reply.code(409).send({ error: "deployment_inactive" });
      }
    }

    const roles = claims["https://purl.imsglobal.org/spec/lti/claim/roles"] ?? [];
    const aivoRole: AivoRole = mapLisRolesToAivoRole(roles);
    const messageType = claims["https://purl.imsglobal.org/spec/lti/claim/message_type"];
    // IX04: an LMS launch provisions a TEACHER or a LEARNER only — caregiver
    // accounts are never created from an LMS claim.
    if (aivoRole === "CAREGIVER") {
      return reply.code(403).send({ error: "role_not_supported" });
    }
    if (messageType === "LtiDeepLinkingRequest" && aivoRole !== "TEACHER") {
      return reply.code(403).send({ error: "deep_linking_requires_teacher" });
    }
    const platformSub = typeof claims.sub === "string" ? claims.sub.trim() : "";
    if (!platformSub || platformSub.length > 255) {
      // JIT accounts are keyed by the platform's stable user id; an
      // anonymous launch cannot be linked to an AIVO user.
      return reply.code(400).send({ error: "missing_subject" });
    }
    // The tenant is the VERIFIED registration's — never a claim or body field.
    const launchTenantId = platform.tenantId;
    if (!launchTenantId) {
      return reply.code(403).send({ error: "platform_tenant_unresolved" });
    }
    const context = claims["https://purl.imsglobal.org/spec/lti/claim/context"] ?? {};
    const resourceLink = claims["https://purl.imsglobal.org/spec/lti/claim/resource_link"] ?? {};
    const stateTarget =
      typeof stateClaims.target_link_uri === "string" ? stateClaims.target_link_uri : undefined;
    const rawLinkTarget =
      claims["https://purl.imsglobal.org/spec/lti/claim/target_link_uri"] ?? stateTarget ?? "/";
    // Validate the redirect target against the configured origin allowlist
    // BEFORE issuing a session — a foreign target_link_uri would otherwise
    // leak a freshly-signed AIVO session to an attacker-controlled origin.
    const linkTarget = resolveLaunchTarget(rawLinkTarget);
    if (linkTarget === null) {
      integrationRouteLog.logger.warn(
        { issuer, target: loggableUrl(rawLinkTarget) },
        "LTI launch rejected: target_link_uri not on the allowlist",
      );
      return reply.code(400).send({ error: "invalid_target_link_uri" });
    }

    // IX04 consent gate: no learner session, no learner account and no
    // learner roster row (persistLaunch's NRPS membership) without the
    // district's live student-data consent basis.
    if (aivoRole === "LEARNER") {
      let live: boolean;
      try {
        live = await store.hasLiveStudentDataConsent(launchTenantId);
      } catch (err: any) {
        integrationRouteLog.logger.error({ err }, "LTI consent-basis read failed");
        return reply.code(503).send({ error: "jit_provisioning_unavailable" });
      }
      if (!live) {
        integrationRouteLog.logger.warn({ tenantId: launchTenantId }, "LTI learner launch refused: no consent basis");
        return reply.code(403).send({ error: "consent_basis_missing" });
      }
    }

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
        clientId: platform.clientId,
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
      if (tenantId !== launchTenantId) {
        // persistLaunch resolves the same registration; anything else is a
        // store inconsistency and must never mint a cross-tenant session.
        return reply.code(403).send({ error: "platform_tenant_unresolved" });
      }
    } catch (err) {
      if (err instanceof UnregisteredPlatformError) {
        integrationRouteLog.logger.warn(
          { issuer, clientId: platform.clientId },
          "LTI launch from unregistered platform",
        );
        return reply.code(403).send({ error: "unregistered_platform" });
      }
      if (err instanceof UnregisteredDeploymentError) {
        integrationRouteLog.logger.warn({ issuer, deploymentId }, "LTI launch for an unregistered deployment");
        return reply.code(401).send({ error: "unregistered_deployment" });
      }
      throw err;
    }

    // ── IX04 just-in-time AIVO account (contract §G2) ─────────────────────
    // TEACHER: link-user → course-link; LEARNER: course-link → link-user →
    // enroll. Any identity/tenant failure fails the launch closed — no
    // session is minted for a half-provisioned user.
    const contextId = typeof context.id === "string" && context.id ? context.id : null;
    const rosterSourcedId = claims[LIS_CLAIM]?.person_sourcedid;
    const provisioned = await runLaunchJit({
      provisioner: jit,
      tenantId: launchTenantId,
      issuer,
      role: aivoRole,
      platformSub,
      email: typeof claims.email === "string" ? claims.email : undefined,
      name: typeof claims.name === "string" ? claims.name : undefined,
      rosterSourcedId: typeof rosterSourcedId === "string" ? rosterSourcedId : undefined,
      context: contextId ? { id: contextId, title: context.title } : undefined,
      contextDbId,
      classroomSchoolId: (classroomId) => store.classroomSchoolId(launchTenantId, classroomId),
    });
    if (!provisioned.ok) {
      integrationRouteLog.logger.warn(
        { issuer, tenantId: launchTenantId, role: aivoRole, error: provisioned.error },
        "LTI launch refused: JIT provisioning failed",
      );
      return reply.code(provisioned.status).send({ error: provisioned.error });
    }
    if (provisioned.warnings.length > 0) {
      // e.g. classroom_unresolved: a multi-school tenant where neither the
      // teacher's roster record nor a single active school names the
      // course's school. The session still mints (no classroom); the course
      // is not assignable until it is linked.
      integrationRouteLog.logger.warn(
        { issuer, tenantId: launchTenantId, role: aivoRole, warnings: provisioned.warnings },
        "LTI launch provisioned without a classroom",
      );
    }

    // ── IX04 assignment binding (contract §G4) ────────────────────────────
    // Only a launch carrying AIVO custom params (and, to become gradable, a
    // line item on the registration's origins) touches lms_assignments.
    let assignmentId: string | null = null;
    if (resourceLinkDbId && contextId) {
      const parsed = parseLaunchAssignmentClaims(claims as Record<string, unknown>);
      const scoreWriteAllowed = !gateCheck.policy || ltiScoreWriteAllowedByPolicy(gateCheck.policy);
      let lineitemAllowed = false;
      if (parsed.lineitem && scoreWriteAllowed) {
        lineitemAllowed = await isAllowedAgsLineitemUrl(
          parsed.lineitem,
          {
            platformId: platform.id,
            tenantId: launchTenantId,
            issuer: platform.issuer,
            clientId: platform.clientId,
            authTokenUrl: platform.authTokenUrl,
            jwksUrl: platform.jwksUrl,
            authLoginUrl: platform.authLoginUrl,
            agsEndpoints: platform.agsEndpoints ?? [],
          },
          opts.outboundLookup,
        );
        if (!lineitemAllowed) {
          integrationRouteLog.logger.warn({ issuer }, "LTI launch line item is not on the registration's origins — ignored");
        }
      } else if (parsed.lineitem && !scoreWriteAllowed) {
        integrationRouteLog.logger.warn({ issuer, tenantId: launchTenantId }, "LTI launch line item ignored: provider policy disables score write");
      }
      const plan = planLaunchAssignment(parsed, {
        lineitemAllowed,
        resourceLinkTitle: typeof resourceLink.title === "string" ? resourceLink.title : null,
      });
      try {
        if (plan.kind !== "none") {
          const applied = await store.applyLaunchAssignment(
            {
              tenantId: launchTenantId,
              platformId: platform.id,
              issuer,
              contextId,
              resourceLinkRowId: resourceLinkDbId,
              classroomId: provisioned.classroomId,
            },
            plan,
          );
          assignmentId = applied?.assignmentId ?? null;
        }
        if (parsed.lineitem && lineitemAllowed) {
          await store.trackAgsLineitem({
            resourceLinkRowId: resourceLinkDbId,
            lineitemUrl: parsed.lineitem,
            scoreMaximum: parsed.scoreMaximum,
            ...(typeof resourceLink.title === "string" ? { label: resourceLink.title } : {}),
          });
        }
      } catch (err: any) {
        integrationRouteLog.logger.error({ err }, "LTI assignment binding failed");
        return reply.code(503).send({ error: "assignment_binding_unavailable" });
      }
    }

    // A deep-linking launch carries the platform's return URL and opaque
    // `data` passthrough. Capture them into a short-lived signed deep-link
    // session: /api/lti/deeplinking/select accepts ONLY this token as its
    // authority for which platform/deployment the response is signed for
    // (BX11 — the select endpoint previously signed anything, unauthenticated).
    // IX04: it also names the tenant, platform, LTI context, AIVO classroom
    // and AIVO teacher the selection's assignments are created for.
    let deepLinkSession: string | undefined;
    if (messageType === "LtiDeepLinkingRequest") {
      const dlSettings =
        (claims["https://purl.imsglobal.org/spec/lti-dl/claim/deep_linking_settings"] as
          | { deep_link_return_url?: string; data?: string }
          | undefined) ?? {};
      deepLinkSession = await new jose.SignJWT({
        use: DEEP_LINK_TOKEN_USE,
        platform_iss: issuer,
        client_id: platform.clientId,
        deployment_id: deploymentId,
        return_url: dlSettings.deep_link_return_url,
        ...(typeof dlSettings.data === "string" ? { dl_data: dlSettings.data } : {}),
        sub: platformSub,
        tenant_id: launchTenantId,
        platform_id: platform.id,
        ...(contextId ? { context_id: contextId } : {}),
        ...(contextDbId ? { context_db_id: contextDbId } : {}),
        ...(provisioned.classroomId ? { classroom_id: provisioned.classroomId } : {}),
        aivo_user_id: provisioned.userId,
      })
        .setProtectedHeader({ alg: "HS256" })
        .setJti(randomUUID())
        .setIssuedAt()
        .setExpirationTime("30m")
        .sign(sessionSecretBytes());
    }

    // Issue a short-lived AIVO session token and hand the browser to the web
    // app's session-exchange route, which verifies it, writes the platform
    // session cookie, and forwards into the role's surface at `next`.
    // IX04: `sub` is the AIVO user id (the platform's id travels as
    // lti.platformSub); `resourceLinkDbId` / `assignmentId` let the lesson
    // runtime attribute work to the LMS assignment.
    const session = await new jose.SignJWT({
      sub: provisioned.userId,
      ...(provisioned.learnerId ? { learnerId: provisioned.learnerId } : {}),
      email: claims.email,
      name: claims.name,
      role: aivoRole,
      tenantId: launchTenantId,
      lti: {
        issuer,
        deploymentId,
        contextId: context.id,
        contextTitle: context.title,
        contextDbId,
        resourceLinkId: resourceLink.id,
        resourceLinkDbId,
        platformSub,
        classroomId: provisioned.classroomId,
        ...(assignmentId ? { assignmentId } : {}),
        ...(provisioned.warnings.length > 0 ? { warnings: provisioned.warnings } : {}),
      },
    })
      .setProtectedHeader({ alg: "HS256" })
      .setIssuedAt()
      .setExpirationTime("5m")
      .sign(sessionSecretBytes());

    const exchangeUrl =
      process.env.LTI_WEB_SESSION_EXCHANGE_URL ?? `${webAppBaseUrl()}/api/integrations/lti/session`;
    const sep = exchangeUrl.includes("?") ? "&" : "?";
    const deepLinkParam = deepLinkSession
      ? `&aivo_lti_deep_link=${encodeURIComponent(deepLinkSession)}`
      : "";
    reply.redirect(
      `${exchangeUrl}${sep}aivo_lti_session=${encodeURIComponent(session)}&next=${encodeURIComponent(
        toForwardPath(linkTarget),
      )}${deepLinkParam}`,
    );
    },
  );

  /**
   * POST /api/lti/deeplinking/select
   */
  app.post<{
    Body: {
      deep_link_session?: string;
      content_items?: Array<{ type?: string; url?: string; title?: string; lineItem?: unknown; custom?: unknown }>;
      /** IX04: AIVO activity selections — the server builds the content items. */
      selections?: unknown;
      deployment_id?: string;
      issuer?: string;
      audience?: string;
    };
  }>(
    "/api/lti/deeplinking/select",
    async (request, reply) => {
    if (!assertLtiNotKilled(reply)) return;
    const b = request.body ?? {};
    const dl =
      typeof b.deep_link_session === "string" && b.deep_link_session
        ? await verifyDeepLinkSession(b.deep_link_session, sessionSecretBytes())
        : null;
    const candidateTenant = dl?.tenantId ?? (await extractBearerTenantId(request.headers));
    const gateCheck = await assertTenantLtiAllowed({
      db,
      gate,
      tenantId: candidateTenant,
      reply,
    });
    if (!gateCheck.ok) return;

    // The pre-BX11 contract took the signing target from the body. Refuse it
    // outright so no caller silently falls back to self-addressed signing.
    const pinned = (["deployment_id", "issuer", "audience"] as const).filter(
      (k) => b[k] !== undefined,
    );
    if (pinned.length > 0) {
      return reply.code(400).send({
        error: "platform_pinning_in_body",
        detail: `deep-link selection takes its platform from deep_link_session; refused: ${pinned.join(", ")}`,
      });
    }
    if (typeof b.deep_link_session !== "string" || !b.deep_link_session) {
      return reply.code(401).send({ error: "missing_deep_link_session" });
    }
    if (!dl) {
      return reply.code(401).send({ error: "invalid_deep_link_session" });
    }
    if (db && dl.platformId && dl.deploymentId) {
      const active = await isNamedDeploymentActiveForPlatform(db, dl.platformId, dl.deploymentId);
      if (!active) {
        return reply.code(409).send({ error: "deployment_inactive" });
      }
    }
    if (b.selections !== undefined && b.content_items !== undefined) {
      return reply.code(400).send({
        error: "ambiguous_selection",
        detail: "send either selections (AIVO activities) or content_items, not both",
      });
    }
    let contentItems: Array<Record<string, unknown>>;
    if (b.selections !== undefined) {
      // IX04: AIVO activity selections — assignments are created and the
      // content items (URL, lineItem, custom params) are built server-side.
      const built = await handleDeepLinkSelections(request.headers, dl, b.selections, reply, {
        store,
        appBaseUrl: webAppBaseUrl,
        resolveLaunchTarget: (raw) => resolveLaunchTarget(raw),
        hasSigningKey: async () => !!(await getCurrentLtiSigningKey()),
      });
      if (!built) return;
      contentItems = built;
    } else {
      const raw = Array.isArray(b.content_items) ? b.content_items : null;
      if (!raw || raw.length === 0) {
        return reply.code(400).send({ error: "missing_parameters" });
      }
      // Only AIVO activity items are signed: LTI resource links whose URL is the
      // AIVO launch target (or a path within the app). A foreign URL in a signed
      // response would let this endpoint vouch for arbitrary content.
      for (const item of raw) {
        if (!item || item.type !== "ltiResourceLink") {
          return reply.code(400).send({ error: "invalid_content_item", detail: "only ltiResourceLink items are signed" });
        }
        if (item.url !== undefined) {
          const resolved = typeof item.url === "string" ? resolveLaunchTarget(item.url) : null;
          if (resolved === null) {
            return reply.code(400).send({ error: "invalid_content_item", detail: "content item url is not an AIVO activity" });
          }
        }
        // IX04: an item naming an activity that could never post a grade (a
        // skill check, until a server-scored one ships) is not signed either:
        // with a lineItem the LMS would create a column that stays empty.
        const custom =
          item.custom && typeof item.custom === "object" ? (item.custom as Record<string, unknown>) : null;
        const unassignable = custom
          ? unassignableActivityReason(custom.aivo_activity_type, custom.aivo_activity_id)
          : null;
        if (unassignable) {
          return reply.code(400).send({ error: "invalid_content_item", detail: "content item names an activity that cannot be assigned", reason: unassignable });
        }
      }
      contentItems = raw as Array<Record<string, unknown>>;
    }
    const signing = await getCurrentLtiSigningKey();
    if (!signing) {
      return reply.code(500).send({ error: "LTI_PRIVATE_KEY not configured" });
    }
    const jwt = await new jose.SignJWT({
      "https://purl.imsglobal.org/spec/lti/claim/deployment_id": dl.deploymentId,
      "https://purl.imsglobal.org/spec/lti/claim/message_type": "LtiDeepLinkingResponse",
      "https://purl.imsglobal.org/spec/lti/claim/version": "1.3.0",
      "https://purl.imsglobal.org/spec/lti-dl/claim/content_items": contentItems,
      ...(typeof dl.dlData === "string"
        ? { "https://purl.imsglobal.org/spec/lti-dl/claim/data": dl.dlData }
        : {}),
    })
      .setProtectedHeader({ alg: "RS256", kid: signing.kid })
      .setIssuer(dl.clientId)
      .setAudience(dl.platformIss)
      .setIssuedAt()
      .setExpirationTime("5m")
      .sign(signing.key);
    reply.send({
      jwt,
      ...(typeof dl.returnUrl === "string" ? { return_url: dl.returnUrl } : {}),
    });
    },
  );

  /**
   * POST /api/lti/ags/score
   */
  app.post<{
    Body: {
      lineitem_url?: string;
      access_token?: string;
      score: number;
      max_score: number;
      user_id: string;
      activity_progress?: string;
      grading_progress?: string;
      timestamp?: string;
      resource_link_db_id?: string;
      platform_issuer?: string;
      tenant_id?: string;
      lineitem_label?: string;
      comment?: string;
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
    if (!assertLtiNotKilled(reply)) return;
    const rawBody = (request.body ?? {}) as Record<string, unknown>;
    let preAuthTenantId = await extractBearerTenantId(request.headers);
    if (
      !preAuthTenantId &&
      matchesLegacyInternalSecret(
        request.headers["x-service-token"],
        process.env.INTERNAL_SERVICE_TOKEN ?? "",
      )
    ) {
      if (isUuid(rawBody.tenant_id)) {
        preAuthTenantId = String(rawBody.tenant_id);
      } else if (db && isUuid(rawBody.resource_link_db_id)) {
        const peekTarget = await resolvePlatformForResourceLink(db, String(rawBody.resource_link_db_id));
        preAuthTenantId = peekTarget?.tenantId ?? null;
      }
    }
    const preGate = await assertTenantLtiAllowed({
      db,
      gate,
      tenantId: preAuthTenantId,
      reply,
      requireScoreWrite: true,
    });
    if (!preGate.ok) return;

    const caller = await requireAgsScoreAccess(request, reply);
    if (!caller) return;
    const {
      lineitem_url: bodyLineitemUrl,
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
      comment,
    } = request.body ?? ({} as any);
    if (
      (bodyLineitemUrl !== undefined && (typeof bodyLineitemUrl !== "string" || !bodyLineitemUrl)) ||
      (!bodyLineitemUrl && !resource_link_db_id) ||
      typeof score !== "number" ||
      !user_id
    ) {
      return reply.code(400).send({ error: "missing_parameters" });
    }
    if (comment !== undefined && (typeof comment !== "string" || comment.length > MAX_AGS_COMMENT)) {
      return reply.code(400).send({
        error: "invalid_comment",
        detail: `comment must be a string of at most ${MAX_AGS_COMMENT} characters`,
      });
    }
    // A caller-held bearer is accepted from trusted internal services only;
    // a JWT or LTI-bearer caller never chooses the credential that is sent.
    if (access_token && caller.sub !== "internal-service") {
      return reply.code(403).send({
        error: "access_token_not_allowed",
        code: "lti.access_token_requires_service_token",
      });
    }

    // Resolve the platform registration (pinned to the caller's tenant)
    // BEFORE anything is minted or sent: it is the authority for which
    // origins may receive this platform's bearer.
    if (!db || (!resource_link_db_id && !platform_issuer)) {
      return reply.code(400).send({
        error: "missing_parameters",
        detail: "resource_link_db_id or platform_issuer is required",
      });
    }
    // JWT callers are pinned to their token tenant; only the internal
    // service caller (tenantId "") may name a tenant explicitly.
    const issuerTenant = caller.tenantId || tenant_id || "";
    let platform = resource_link_db_id
      ? await resolvePlatformForResourceLink(db, resource_link_db_id)
      : issuerTenant
        ? await resolvePlatformByIssuer(db, issuerTenant, platform_issuer!)
        : null;
    if (platform && caller.tenantId && platform.tenantId !== caller.tenantId) platform = null;
    if (platform && caller.sub.startsWith("lti-platform:") && caller.sub !== `lti-platform:${platform.clientId}`) {
      platform = null;
    }
    if (!platform) {
      return reply.code(404).send({ error: "platform_not_registered" });
    }
    if (platform.tenantId !== preAuthTenantId) {
      const resolvedGate = await assertTenantLtiAllowed({
        db,
        gate,
        tenantId: platform.tenantId,
        reply,
        requireScoreWrite: true,
      });
      if (!resolvedGate.ok) return;
    }
    if (resource_link_db_id) {
      if (!(await isDeploymentActiveForPlatform(db, platform.platformId, platform))) {
        return reply.code(409).send({ error: "deployment_inactive" });
      }
    } else if (typeof (db as any).select === "function") {
      const depRows = await (db as any)
        .select({ label: ltiDeployments.label, registered: ltiDeployments.registered })
        .from(ltiDeployments)
        .where(eq(ltiDeployments.platformId, platform.platformId));
      if (
        Array.isArray(depRows) &&
        depRows.length > 0 &&
        depRows.every((d: any) => isDeploymentLabelRevoked(d.label))
      ) {
        return reply.code(409).send({ error: "deployment_inactive" });
      }
    }

    // IX04: the line item may be resolved server-side from what the launch
    // stored for this resource link (tenant-scoped by the resolved platform).
    let lineitem_url: string | null = bodyLineitemUrl ?? null;
    if (!lineitem_url && resource_link_db_id) {
      try {
        lineitem_url = await resolveStoredLineitemUrl(db, {
          tenantId: platform.tenantId,
          resourceLinkDbId: resource_link_db_id,
        });
      } catch (err: any) {
        integrationRouteLog.logger.warn({ err }, "AGS stored line item lookup failed");
        lineitem_url = null;
      }
    }
    if (!lineitem_url) {
      return reply.code(400).send({
        error: "missing_parameters",
        detail: "lineitem_url is required when no line item is stored for the resource link",
      });
    }
    if (typeof (db as any).select === "function") {
      const assignmentRows = await (db as any)
        .select({
          id: lmsAssignments.id,
          provider: lmsAssignments.provider,
          resourceLinkId: lmsAssignments.resourceLinkId,
        })
        .from(lmsAssignments)
        .where(
          and(
            eq(lmsAssignments.tenantId, platform.tenantId),
            eq(lmsAssignments.provider, "lti"),
            eq(lmsAssignments.lineitemUrl, lineitem_url),
          ),
        )
        .limit(1);
      if (
        Array.isArray(assignmentRows) &&
        assignmentRows[0]?.id &&
        assignmentRows[0]?.provider === "lti"
      ) {
        if (!assignmentRows[0].resourceLinkId) {
          return reply.code(409).send({ error: "resource_link_missing" });
        }
        const rlCheck = await isResourceLinkDeploymentActive(
          db,
          assignmentRows[0].resourceLinkId,
          platform.tenantId,
          platform.platformId,
        );
        if (!rlCheck.ok) {
          return reply.code(409).send({ error: rlCheck.code });
        }
      }
    }
    if (!(await isAllowedAgsLineitemUrl(lineitem_url, platform, opts.outboundLookup))) {
      integrationRouteLog.logger.warn(
        { platformId: platform.platformId, tenantId: platform.tenantId },
        "AGS score refused: lineitem_url is not https on the registered platform origin",
      );
      return reply.code(422).send({
        error: "lineitem_origin_mismatch",
        code: "lti.lineitem_origin_mismatch",
      });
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
        integrationRouteLog.logger.warn({ err }, "AGS idempotency read failed — posting anyway");
      }
    }

    // Server-side token mint (the tool owns the key + platform registry).
    let bearer = access_token;
    if (!bearer) {
      // The client assertion is a credential too: never POST it to a token
      // endpoint that is not a public https address.
      try {
        await assertSafeOutboundUrl(platform.authTokenUrl, { requireHttps: true, lookup: opts.outboundLookup });
      } catch {
        return reply.code(422).send({ error: "platform_token_url_unsafe", code: "lti.token_url_unsafe" });
      }
      try {
        bearer = await mintAgsAccessToken(platform);
      } catch (err: any) {
        integrationRouteLog.logger.error({ err }, "AGS token mint failed");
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
        integrationRouteLog.logger.warn({ err }, "AGS lineitem persistence failed");
      }
    }

    // agsScoresUrl appends /scores to the PATH, keeping any query string the
    // platform put on the line item URL (Canvas's ?type_id=…) — naive string
    // concatenation broke those URLs.
    const url = agsScoresUrl(lineitem_url);
    let res: Response;
    try {
      res = await fetch(url, {
        method: "POST",
        // A redirect could carry the bearer off the verified origin.
        redirect: "error",
        signal: AbortSignal.timeout(15_000),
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
          ...(typeof comment === "string" && comment ? { comment } : {}),
        }),
      });
    } catch (err: any) {
      integrationRouteLog.logger.warn({ err }, "AGS score POST failed");
      return reply.code(502).send({ error: "platform_unreachable" });
    }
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
        integrationRouteLog.logger.warn({ err }, "AGS idempotency write failed");
      }
    }
    reply.send(body);
    },
  );
}
