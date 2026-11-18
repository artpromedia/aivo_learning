/**
 * IX04 §G1 — LTI 1.3 Dynamic Registration (IMS LTI Dynamic Registration 1.0)
 * plus the manual form's tool configuration.
 *
 * A district admin registers the district's LMS ONCE; every teacher in the
 * tenant then launches through that single registration.
 *
 *   POST /api/lti/dynamic-registration/tokens   (secured; DISTRICT_ADMIN |
 *        PLATFORM_ADMIN; tenant from the verified JWT) → a single-use,
 *        tenant-bound registration URL the admin pastes into the LMS.
 *   GET  /api/lti/register?aivo_registration=…&openid_configuration=…
 *        &registration_token=…   (public; the LMS opens it in a window/
 *        iframe) → fetch the platform's OpenID configuration, POST AIVO's
 *        tool registration to its registration_endpoint, store the returned
 *        client_id against the TOKEN's tenant, then postMessage
 *        {subject:"org.imslti.dr.put"} to close the LMS dialog.
 *   GET  /api/lti/tool-configuration  (secured; DISTRICT_ADMIN |
 *        SCHOOL_ADMIN | PLATFORM_ADMIN) → the values the manual
 *        registration form (FX11) shows; it then POSTs /api/lti/platforms.
 *
 * Security (BX11 posture): the tenant is the one the signed registration
 * token names — never a request parameter. The token is HS256
 * (LTI_SESSION_SECRET), `use: lti_dynreg`, 7-day expiry, and its jti is
 * consumed BEFORE any outbound call (a replay is refused). Every platform
 * URL — the openid configuration and each endpoint it names — must be
 * https and pass assertSafeOutboundUrl (only off-production, a loopback
 * http platform is accepted for local stubs). Platform responses are never
 * echoed: failures render a page carrying a machine code only.
 */
import { randomUUID } from "node:crypto";
import type { FastifyInstance, FastifyReply } from "fastify";
import * as jose from "jose";
import { verifyJWT } from "@aivo/security";
import { assertSafeOutboundUrl, type OutboundLookup } from "@aivo/security/outbound-url";
import { audited } from "@aivo/audit-client";
import { createTenantFeatureGate, type TenantFeatureGate } from "../lib/tenant-feature-gate.js";
import { assertLtiNotKilled, assertTenantLtiAllowed } from "../lti/tenant-runtime-gate.js";
import { PlatformOwnedByAnotherTenantError } from "../lti/persistence.js";
import type { LtiRuntimeStore } from "../lti/store.js";
import { isUuid } from "../lti/jit.js";
import { integrationRouteLog } from "../lib/route-log.js";

export const DYNREG_TOKEN_USE = "lti_dynreg";
export const DYNREG_ROUTE = "lti.dynreg";
const DYNREG_TTL_SECONDS = 7 * 24 * 60 * 60;
const FETCH_TIMEOUT_MS = 10_000;
const MAX_RESPONSE_BYTES = 256 * 1024;
const MAX_LABEL = 200;

export const AIVO_TOOL_NAME = "AIVO Learning";
export const AIVO_TOOL_SCOPES = [
  "https://purl.imsglobal.org/spec/lti-ags/scope/lineitem",
  "https://purl.imsglobal.org/spec/lti-ags/scope/score",
  "https://purl.imsglobal.org/spec/lti-ags/scope/result.readonly",
  "https://purl.imsglobal.org/spec/lti-nrps/scope/contextmembership.readonly",
];

const TOKEN_ROLES = new Set(["DISTRICT_ADMIN", "PLATFORM_ADMIN"]);
const TOOL_CONFIG_ROLES = new Set(["DISTRICT_ADMIN", "SCHOOL_ADMIN", "PLATFORM_ADMIN"]);

export type DynRegFailure =
  | "registration_token_invalid"
  | "registration_token_used"
  | "openid_configuration_invalid"
  | "platform_registration_failed"
  | "platform_owned_by_another_tenant";

export interface DynamicRegistrationOptions {
  /** Signing secret bytes for the registration token (LTI_SESSION_SECRET). */
  secret: () => Uint8Array;
  /** The tool's launch redirect URI (toolLaunchRedirectUri()). */
  launchRedirectUri: () => string;
  /** Optional database handle for tenant/provider policy checks. */
  db?: any;
  /** Shared tenant feature gate. */
  gate?: TenantFeatureGate;
  /** Outbound fetch (tests stub the platform). */
  fetchImpl?: typeof fetch;
  /** DNS resolver for the SSRF guard (tests). */
  outboundLookup?: OutboundLookup;
}

function isProdLike(): boolean {
  return process.env.NODE_ENV === "production" || process.env.NODE_ENV === "staging";
}

function appUrl(): string {
  return (process.env.APP_URL ?? "http://localhost:5000").replace(/\/+$/, "");
}

/** Base the LMS reaches the tool's protocol endpoints on. */
export function toolPublicBase(): string {
  const explicit = (process.env.INTEGRATION_PUBLIC_URL ?? "").trim();
  return (explicit || appUrl()).replace(/\/+$/, "");
}

/** The tool configuration both registration paths advertise. */
export function toolConfiguration(launchRedirectUri: string) {
  const base = toolPublicBase();
  const app = appUrl();
  return {
    toolName: AIVO_TOOL_NAME,
    loginUrl: `${base}/api/lti/login`,
    launchUrl: launchRedirectUri,
    redirectUris: [launchRedirectUri],
    jwksUrl: `${base}/api/lti/jwks`,
    deepLinkUrl: `${app}/lti/deep-link`,
    targetLinkUri: `${app}/lti/launch`,
    scopes: [...AIVO_TOOL_SCOPES],
    dynamicRegistration: { tokenEndpoint: "/api/lti/dynamic-registration/tokens" },
  };
}

/** The IMS DR client registration body AIVO POSTs to the platform. */
export function buildToolRegistrationRequest(launchRedirectUri: string): Record<string, unknown> {
  const base = toolPublicBase();
  const app = appUrl();
  let domain = "";
  try {
    domain = new URL(app).host;
  } catch {
    domain = "";
  }
  return {
    application_type: "web",
    response_types: ["id_token"],
    grant_types: ["implicit", "client_credentials"],
    initiate_login_uri: `${base}/api/lti/login`,
    redirect_uris: [launchRedirectUri],
    client_name: AIVO_TOOL_NAME,
    jwks_uri: `${base}/api/lti/jwks`,
    token_endpoint_auth_method: "private_key_jwt",
    scope: AIVO_TOOL_SCOPES.join(" "),
    "https://purl.imsglobal.org/spec/lti-tool-configuration": {
      domain,
      target_link_uri: `${app}/lti/launch`,
      claims: ["iss", "sub", "name", "email"],
      messages: [
        { type: "LtiResourceLinkRequest" },
        { type: "LtiDeepLinkingRequest", target_link_uri: `${app}/lti/deep-link` },
      ],
    },
  };
}

async function requireRole(
  headers: Record<string, unknown>,
  reply: FastifyReply,
  roles: Set<string>,
): Promise<{ sub: string; role: string; tenantId: string } | null> {
  const auth = headers["authorization"];
  if (typeof auth !== "string" || !auth.startsWith("Bearer ")) {
    reply.code(401).send({ error: "Missing authorization header" });
    return null;
  }
  try {
    const payload = (await verifyJWT(auth.slice(7))) as { sub: string; role: string; tenantId?: string };
    if (!roles.has(payload.role)) {
      reply.code(403).send({ error: "Admin access required" });
      return null;
    }
    return { sub: payload.sub, role: payload.role, tenantId: payload.tenantId ?? "" };
  } catch {
    reply.code(401).send({ error: "Invalid token" });
    return null;
  }
}

function isLoopbackHost(hostname: string): boolean {
  const h = hostname.replace(/^\[|\]$/g, "");
  return h === "localhost" || h === "127.0.0.1" || h === "::1";
}

/**
 * A platform URL the tool may call: https + the public-address SSRF guard.
 * Off-production only, a loopback http(s) URL is accepted so local stub
 * platforms can register; production/staging never take that branch.
 */
export async function assertPlatformUrl(raw: unknown, lookup?: OutboundLookup): Promise<string> {
  if (typeof raw !== "string" || !raw) throw new Error("missing url");
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("invalid url");
  }
  if (url.username || url.password) throw new Error("credentials in url");
  if (!isProdLike() && isLoopbackHost(url.hostname) && (url.protocol === "http:" || url.protocol === "https:")) {
    return url.toString();
  }
  await assertSafeOutboundUrl(url.toString(), { requireHttps: true, lookup });
  return url.toString();
}

async function readBoundedJson(res: Response): Promise<Record<string, unknown> | null> {
  const text = await res.text().catch(() => "");
  if (!text || text.length > MAX_RESPONSE_BYTES) return null;
  try {
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

function sendPage(reply: FastifyReply, status: number, outcome: { ok: true } | { ok: false; code: DynRegFailure }) {
  const title = outcome.ok ? "AIVO is registered" : "AIVO registration failed";
  const body = outcome.ok
    ? "<p>AIVO Learning is now registered with your LMS for your district. You can close this window.</p>"
    : `<p>Registration could not be completed.</p><p>Code: <code>${escapeHtml(outcome.code)}</code></p>`;
  // Spec §3.6: the tool signals completion to the platform window.
  const script = outcome.ok
    ? `<script>(window.opener || window.parent).postMessage({subject:"org.imslti.dr.put"}, "*");</script>`
    : "";
  reply
    .code(status)
    .header("content-type", "text/html; charset=utf-8")
    .header("cache-control", "no-store")
    .header("x-content-type-options", "nosniff")
    .send(
      `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${title}</title></head><body><h1>${title}</h1>${body}${script}</body></html>`,
    );
}

/** Secured-scope admin legs: registration-token minting + tool configuration. */
export function registerLtiDynamicRegistrationAdminRoutes(
  app: FastifyInstance,
  opts: DynamicRegistrationOptions,
): void {
  const gate = opts.gate ?? createTenantFeatureGate(opts.db ?? null);

  app.post<{ Body: { label?: unknown; tenantId?: unknown } }>(
    "/api/lti/dynamic-registration/tokens",
    {
      ...audited("lti.dynreg.token_minted", {
        entityType: "lti_registration",
        entityId: () => "lti_dynamic_registration",
      }),
    },
    async (request, reply) => {
      if (!assertLtiNotKilled(reply)) return;
      const claims = await requireRole(request.headers, reply, TOKEN_ROLES);
      if (!claims) return;
      const requestedTenant = request.body?.tenantId;
      let targetTenantId = claims.tenantId;
      if (requestedTenant !== undefined && requestedTenant !== null && requestedTenant !== "") {
        if (typeof requestedTenant !== "string" || !isUuid(requestedTenant)) {
          return reply.code(400).send({ error: "invalid_request", field: "tenantId" });
        }
        if (claims.role !== "PLATFORM_ADMIN" && requestedTenant !== claims.tenantId) {
          return reply.code(403).send({ error: "Cannot manage LTI registration for another tenant" });
        }
        targetTenantId = requestedTenant;
      }
      if (!isUuid(targetTenantId)) return reply.code(400).send({ error: "Token is missing a tenant" });
      const gateCheck = await assertTenantLtiAllowed({
        db: opts.db,
        gate,
        tenantId: targetTenantId,
        reply,
      });
      if (!gateCheck.ok) return;
      const rawLabel = request.body?.label;
      if (rawLabel !== undefined && (typeof rawLabel !== "string" || rawLabel.length > MAX_LABEL)) {
        return reply.code(400).send({ error: "invalid_request", field: "label" });
      }
      const label = typeof rawLabel === "string" && rawLabel.trim() ? rawLabel.trim() : undefined;
      const exp = Math.floor(Date.now() / 1000) + DYNREG_TTL_SECONDS;
      const token = await new jose.SignJWT({
        use: DYNREG_TOKEN_USE,
        tenant_id: targetTenantId,
        ...(label ? { label } : {}),
      })
        .setProtectedHeader({ alg: "HS256" })
        .setJti(randomUUID())
        .setIssuedAt()
        .setExpirationTime(exp)
        .sign(opts.secret());
      integrationRouteLog.logger.info(
        { event: "lti.dynreg.token_minted", actor: claims.sub, tenantId: targetTenantId },
        "LTI dynamic-registration token minted",
      );
      return reply.code(201).send({
        registrationUrl: `${toolPublicBase()}/api/lti/register?aivo_registration=${encodeURIComponent(token)}`,
        expiresAt: new Date(exp * 1000).toISOString(),
        tenantId: targetTenantId,
      });
    },
  );

  app.get("/api/lti/tool-configuration", async (request, reply) => {
    if (!assertLtiNotKilled(reply)) return;
    const claims = await requireRole(request.headers, reply, TOOL_CONFIG_ROLES);
    if (!claims) return;
    const gateCheck = await assertTenantLtiAllowed({
      db: opts.db,
      gate,
      tenantId: claims.tenantId || null,
      reply,
    });
    if (!gateCheck.ok) return;
    return reply.send(toolConfiguration(opts.launchRedirectUri()));
  });
}

interface OpenIdConfiguration {
  issuer: string;
  authorizationEndpoint: string;
  tokenEndpoint: string;
  jwksUri: string;
  registrationEndpoint: string;
}

/** `configUrl` starts with `issuer` and the match ends on a URL boundary. */
export function servedUnderIssuer(configUrl: string, issuer: string): boolean {
  if (!configUrl.startsWith(issuer)) return false;
  if (issuer.endsWith("/")) return true;
  const next = configUrl.charAt(issuer.length);
  return next === "" || next === "/" || next === "?" || next === "#";
}

async function loadOpenIdConfiguration(
  rawUrl: unknown,
  opts: DynamicRegistrationOptions,
): Promise<OpenIdConfiguration | null> {
  let configUrl: string;
  try {
    configUrl = await assertPlatformUrl(rawUrl, opts.outboundLookup);
  } catch {
    return null;
  }
  const fetchImpl = opts.fetchImpl ?? fetch;
  let res: Response;
  try {
    res = await fetchImpl(configUrl, {
      method: "GET",
      redirect: "error",
      headers: { accept: "application/json" },
      signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
    });
  } catch {
    return null;
  }
  if (!res.ok) return null;
  const config = await readBoundedJson(res);
  if (!config) return null;
  const fields = {
    issuer: config.issuer,
    authorizationEndpoint: config.authorization_endpoint,
    tokenEndpoint: config.token_endpoint,
    jwksUri: config.jwks_uri,
    registrationEndpoint: config.registration_endpoint,
  };
  try {
    await assertPlatformUrl(fields.issuer, opts.outboundLookup);
    // The configuration must be served from under the issuer it names (on a
    // path boundary: "https://lms.example" never vouches for
    // "https://lms.example.attacker.net/...").
    if (typeof fields.issuer !== "string" || !servedUnderIssuer(configUrl, fields.issuer)) return null;
    return {
      issuer: fields.issuer,
      authorizationEndpoint: await assertPlatformUrl(fields.authorizationEndpoint, opts.outboundLookup),
      tokenEndpoint: await assertPlatformUrl(fields.tokenEndpoint, opts.outboundLookup),
      jwksUri: await assertPlatformUrl(fields.jwksUri, opts.outboundLookup),
      registrationEndpoint: await assertPlatformUrl(fields.registrationEndpoint, opts.outboundLookup),
    };
  } catch {
    return null;
  }
}

/** Public leg: the LMS opens GET /api/lti/register (outer app). */
export function registerLtiDynamicRegistrationPublicRoutes(
  app: FastifyInstance,
  store: LtiRuntimeStore,
  opts: DynamicRegistrationOptions,
): void {
  const gate = opts.gate ?? createTenantFeatureGate(opts.db ?? null);

  app.get<{
    Querystring: { aivo_registration?: string; openid_configuration?: string; registration_token?: string };
  }>(
    "/api/lti/register",
    {
      ...audited("lti.dynreg.registered", {
        entityType: "lti_registration",
        entityId: () => "lti_dynamic_registration",
      }),
    },
    async (request, reply) => {
      if (!assertLtiNotKilled(reply)) return;
      const q = request.query ?? {};
      // ── the signed, tenant-bound, single-use registration token ──────────
      let tenantId: string;
      let label: string | undefined;
      let jti: string;
      let expiresAt: Date;
      try {
        const { payload } = await jose.jwtVerify(String(q.aivo_registration ?? ""), opts.secret(), {
          algorithms: ["HS256"],
        });
        if (
          payload.use !== DYNREG_TOKEN_USE ||
          !isUuid(payload.tenant_id) ||
          typeof payload.jti !== "string" ||
          typeof payload.exp !== "number"
        ) {
          const gateCheck = await assertTenantLtiAllowed({ db: opts.db, gate, tenantId: null, reply });
          if (!gateCheck.ok) return;
          return sendPage(reply, 401, { ok: false, code: "registration_token_invalid" });
        }
        tenantId = payload.tenant_id;
        label = typeof payload.label === "string" ? payload.label.slice(0, MAX_LABEL) : undefined;
        jti = payload.jti;
        expiresAt = new Date(payload.exp * 1000);
      } catch {
        const gateCheck = await assertTenantLtiAllowed({ db: opts.db, gate, tenantId: null, reply });
        if (!gateCheck.ok) return;
        return sendPage(reply, 401, { ok: false, code: "registration_token_invalid" });
      }
      const gateCheck = await assertTenantLtiAllowed({ db: opts.db, gate, tenantId, reply });
      if (!gateCheck.ok) return;
      // Consumed BEFORE any outbound call: a leaked URL registers at most once.
      const fresh = await store.consumeSingleUseKey({ tenantId, route: DYNREG_ROUTE, key: jti, expiresAt });
      if (!fresh) {
        integrationRouteLog.logger.warn({ tenantId }, "LTI dynamic registration token replayed");
        return sendPage(reply, 409, { ok: false, code: "registration_token_used" });
      }

      // ── the platform's OpenID configuration (SSRF-guarded) ────────────────
      const config = await loadOpenIdConfiguration(q.openid_configuration, opts);
      if (!config) {
        return sendPage(reply, 400, { ok: false, code: "openid_configuration_invalid" });
      }

      // ── POST AIVO's registration to the platform ──────────────────────────
      const fetchImpl = opts.fetchImpl ?? fetch;
      const registrationToken =
        typeof q.registration_token === "string" && q.registration_token ? q.registration_token : null;
      let registration: Record<string, unknown> | null = null;
      try {
        const res = await fetchImpl(config.registrationEndpoint, {
          method: "POST",
          redirect: "error",
          signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
          headers: {
            "content-type": "application/json",
            accept: "application/json",
            ...(registrationToken ? { authorization: `Bearer ${registrationToken}` } : {}),
          },
          body: JSON.stringify(buildToolRegistrationRequest(opts.launchRedirectUri())),
        });
        if (res.ok) registration = await readBoundedJson(res);
        else integrationRouteLog.logger.warn({ tenantId, status: res.status }, "LTI platform refused the registration");
      } catch {
        registration = null;
      }
      const clientId = registration?.client_id;
      if (typeof clientId !== "string" || !clientId.trim() || clientId.length > 255) {
        return sendPage(reply, 502, { ok: false, code: "platform_registration_failed" });
      }
      const toolConfig = registration?.["https://purl.imsglobal.org/spec/lti-tool-configuration"] as
        | { deployment_id?: unknown }
        | undefined;
      const deploymentId =
        typeof toolConfig?.deployment_id === "string" && toolConfig.deployment_id.trim()
          ? toolConfig.deployment_id.trim().slice(0, 255)
          : null;

      try {
        const result = await store.registerTenantPlatform({
          tenantId,
          issuer: config.issuer,
          clientId: clientId.trim(),
          jwksUrl: config.jwksUri,
          authTokenUrl: config.tokenEndpoint,
          authLoginUrl: config.authorizationEndpoint,
          label,
          deployments: deploymentId ? [{ deploymentId }] : [],
        });
        integrationRouteLog.logger.info(
          {
            event: "lti.dynreg.registered",
            tenantId,
            platformId: result.platformId,
            issuer: config.issuer,
            deploymentCount: result.deploymentIds.length,
          },
          "LTI platform registered via dynamic registration",
        );
      } catch (err) {
        if (err instanceof PlatformOwnedByAnotherTenantError) {
          return sendPage(reply, 409, { ok: false, code: "platform_owned_by_another_tenant" });
        }
        integrationRouteLog.logger.error({ err, tenantId }, "LTI dynamic registration persist failed");
        return sendPage(reply, 503, { ok: false, code: "platform_registration_failed" });
      }
      return sendPage(reply, 200, { ok: true });
    },
  );
}
