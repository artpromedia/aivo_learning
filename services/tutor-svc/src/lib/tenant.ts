import { FastifyRequest, FastifyReply, FastifyInstance } from "fastify";
import { eq } from "drizzle-orm";
import { learners, users } from "@aivo/db";
import {
  verifyJWT,
  JWTPayload,
  checkActiveRole,
  ACTIVE_ROLE_HEADER,
  FORBIDDEN_ROLE_CODE,
  ACTIVE_ROLE_SPOOFING_EVENT,
  SIGNED_SERVICE_TOKEN_HEADER,
  SERVICE_TENANT_HEADER_UNVERIFIED_EVENT,
  SERVICE_TOKEN_UNVERIFIABLE_EVENT,
  isSignedTokenRolloutGap,
  matchesLegacyInternalSecret,
  resolveServiceIdentity,
  serviceAuthMode,
} from "@aivo/security";
import { testHelpersEnabled } from "../routes/test-helpers.js";
import { BEARER_AUDIENCE } from "./bearer-audience.js";

const INTERNAL_SERVICE_TOKEN = process.env.INTERNAL_SERVICE_TOKEN || "";
if (process.env.NODE_ENV === "production" && !INTERNAL_SERVICE_TOKEN) {
  throw new Error(
    "tutor-svc: INTERNAL_SERVICE_TOKEN must be set in production (shared secret for inter-service calls).",
  );
}

/** This service's audience in signed service tokens (`aud: "aivo:tutor-svc"`). */
export const TUTOR_SERVICE_AUDIENCE = "tutor-svc";

/** A service principal: transport identity only, never authority over a child. */
export interface ServicePrincipal {
  sub: "service";
  role: "service";
  /** Tenant scope: the signed claim when `tenantVerified`, else the caller-stated x-tenant-id. */
  tenantId: string;
  serviceName?: string;
  /** True only when caller and tenant come from a verified signed service token. */
  tenantVerified: boolean;
}

declare module "fastify" {
  interface FastifyRequest {
    auth?: JWTPayload | ServicePrincipal;
  }
}

export type ServicePrincipalResult =
  | { kind: "none" }
  | { kind: "invalid"; reason: string }
  | { kind: "service"; principal: ServicePrincipal };

function firstHeader(raw: unknown): string | undefined {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

/**
 * Resolve an internal service caller (SEC-2).
 *
 * A signed service token (`x-aivo-service-token`) is verified first; the
 * caller and the tenant then come ONLY from its verified claims, and an
 * `x-tenant-id` header that disagrees makes the request invalid. Without
 * one, the legacy shared secret (`x-service-token`) is accepted only in
 * AIVO_SERVICE_AUTH_MODE=accept, compared in constant time; its tenant is
 * the caller-stated x-tenant-id, which is logged as unverified
 * (`service_tenant_header_unverified`). In enforce mode the legacy secret is
 * refused.
 */
export function resolveServicePrincipal(
  req: FastifyRequest,
  options: { expectedLegacyToken?: string; logUnverifiedTenant?: boolean } = {},
): ServicePrincipalResult {
  const headers = req.headers as Record<string, unknown>;
  let rolloutGap: string | null = null;
  if (firstHeader(headers[SIGNED_SERVICE_TOKEN_HEADER])) {
    const resolved = resolveServiceIdentity(headers, { audience: TUTOR_SERVICE_AUDIENCE, legacyFallback: false });
    if (resolved.kind === "service") {
      return {
        kind: "service",
        principal: {
          sub: "service",
          role: "service",
          tenantId: resolved.identity.tenantId ?? "",
          serviceName: resolved.identity.serviceName,
          tenantVerified: true,
        },
      };
    }
    const reason = resolved.kind === "invalid" ? resolved.reason : "service_token_invalid";
    // Key distribution: this receiver cannot verify the caller's signed token
    // YET (its key is not in SERVICE_PUBLIC_KEYS_JSON). In accept mode only,
    // the legacy secret sent alongside decides, exactly as it would alone.
    if (!isSignedTokenRolloutGap(reason) || serviceAuthMode() !== "accept") return { kind: "invalid", reason };
    rolloutGap = reason;
    req.log?.warn?.(
      { event: SERVICE_TOKEN_UNVERIFIABLE_EVENT, reason, route: req.url },
      "signed service token cannot be verified here yet; falling back to the legacy service secret",
    );
  }

  const serviceToken = firstHeader(headers["x-service-token"]);
  if (!serviceToken) return rolloutGap ? { kind: "invalid", reason: rolloutGap } : { kind: "none" };
  if (serviceAuthMode() === "enforce") return { kind: "invalid", reason: "legacy_service_token_refused" };
  const expected =
    options.expectedLegacyToken ??
    (INTERNAL_SERVICE_TOKEN || (process.env.NODE_ENV === "production" ? "" : "aivo-internal-dev-token"));
  if (!matchesLegacyInternalSecret(serviceToken, expected)) {
    return { kind: "invalid", reason: "service_token_mismatch" };
  }
  // The shared secret authenticates the transport only. Delegation context
  // rides the canonical service-call headers (@aivo/security
  // service-client): the caller names itself (x-internal-service) and the
  // tenant scope it acts in (x-tenant-id). Learner-scoped gates
  // (lib/scope.ts checkServiceDelegation) enforce both — a bare service
  // token is not authority over any child. Neither header is verified on
  // this legacy path, so a stated tenant is logged.
  const nameHeader = firstHeader(headers["x-internal-service"])?.trim();
  const tenantHeader = firstHeader(headers["x-tenant-id"])?.trim() ?? "";
  if (tenantHeader && options.logUnverifiedTenant !== false) {
    req.log?.warn?.(
      {
        event: SERVICE_TENANT_HEADER_UNVERIFIED_EVENT,
        service: nameHeader || "unknown",
        tenantId: tenantHeader,
        route: req.url,
      },
      "service caller tenant taken from an unverified x-tenant-id header (legacy service secret)",
    );
  }
  return {
    kind: "service",
    principal: {
      sub: "service",
      role: "service",
      tenantId: tenantHeader,
      serviceName: nameHeader || undefined,
      tenantVerified: false,
    },
  };
}

/**
 * Global authentication for tutor-svc. See learning-svc/lib/tenant.ts
 * for the full policy. A verified user bearer / cookie wins, and its tenant
 * is the JWT claim (x-tenant-id is never consulted for it); otherwise a
 * service caller is resolved by resolveServicePrincipal.
 */
export function registerAuthHook(app: FastifyInstance): void {
  // Resolved once at registration, as before: the legacy secret this hook accepts.
  const expectedServiceToken =
    INTERNAL_SERVICE_TOKEN ||
    (process.env.NODE_ENV === "production" ? "" : "aivo-internal-dev-token");

  app.addHook("onRequest", async (req: FastifyRequest, reply: FastifyReply) => {
    const url = req.url || "";
    // No "/docs" or "/json" prefix bypass (SEC-2): the API docs are served
    // only outside production and sit behind the same auth as every route,
    // and a prefix match would exempt any future route that starts with it.
    if (
      req.method === "OPTIONS" ||
      url === "/" ||
      url.startsWith("/health") ||
      url === "/api/tutors/version"
    ) {
      return;
    }

    // Test-only fixture helpers (routes/test-helpers.ts) authenticate with
    // the x-fixture-auth shared secret checked inside each handler, not a
    // JWT. The exemption exists only while the gated module is registered
    // (TUTOR_TEST_MODE=1 outside production with FIXTURE_AUTH_TOKEN set);
    // otherwise /api/__test__/* stays behind the normal auth wall.
    if (url.startsWith("/api/__test__/") && testHelpersEnabled()) {
      return;
    }

    const auth = await extractAuth(req);
    if (auth?.sub) {
      // ADR 0020 — x-aivo-active-role is a hint, never a grant. Reject (and
      // audit) a header naming a role the token does not grant.
      const activeRole = checkActiveRole(auth.role, req.headers[ACTIVE_ROLE_HEADER], {
        availableRoles: (auth as { availableRoles?: string[] }).availableRoles,
      });
      if (!activeRole.ok) {
        req.log?.warn?.(
          {
            event: ACTIVE_ROLE_SPOOFING_EVENT,
            userId: auth.sub,
            tenantId: auth.tenantId,
            requested: activeRole.requested,
            granted: activeRole.granted,
          },
          "rejected x-aivo-active-role header (token does not grant the requested role)",
        );
        reply.code(403).send({ error: "Forbidden role", code: FORBIDDEN_ROLE_CODE });
        return;
      }
      req.auth = auth;
      return;
    }

    const service = resolveServicePrincipal(req, { expectedLegacyToken: expectedServiceToken });
    if (service.kind === "service") {
      req.auth = service.principal;
      return;
    }

    reply.code(401).send({ error: "Authentication required" });
  });
}

/**
 * The verified user principal (bearer, else the access_token cookie). The
 * token must carry tutor-svc's audience (BEARER_AUDIENCE) when it carries
 * one at all; AIVO_JWT_AUDIENCE_MODE=enforce also refuses tokens without one.
 */
export async function extractAuth(request: FastifyRequest): Promise<JWTPayload | null> {
  const authHeader = request.headers.authorization;
  if (authHeader?.startsWith("Bearer ")) {
    try {
      return await verifyJWT(authHeader.slice(7), { audience: BEARER_AUDIENCE });
    } catch {
      return null;
    }
  }
  const cookieHeader = request.headers.cookie || "";
  const match = cookieHeader.match(/access_token=([^;]+)/);
  if (match) {
    try {
      return await verifyJWT(match[1], { audience: BEARER_AUDIENCE });
    } catch {
      return null;
    }
  }
  return null;
}

export async function resolveTenantIdForLearner(
  request: FastifyRequest,
  db: any,
  learnerId?: string | null,
): Promise<string | null> {
  const auth = await extractAuth(request);
  if (auth?.tenantId) return auth.tenantId;

  if (learnerId) {
    try {
      const [row] = await db
        .select({ tenantId: learners.tenantId })
        .from(learners)
        .where(eq(learners.id, learnerId));
      if (row?.tenantId) return row.tenantId;
    } catch {}
  }
  return null;
}

export async function resolveTenantIdForUser(
  request: FastifyRequest,
  db: any,
  userId?: string | null,
  _bodyTenantIdIgnored?: string | null,
): Promise<string | null> {
  const auth = await extractAuth(request);
  if (auth?.tenantId) return auth.tenantId;

  if (userId) {
    try {
      const [row] = await db
        .select({ tenantId: users.tenantId })
        .from(users)
        .where(eq(users.id, userId));
      if (row?.tenantId) return row.tenantId;
    } catch {}
  }
  return null;
}
