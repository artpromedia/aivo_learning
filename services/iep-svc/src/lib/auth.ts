/**
 * Shared JWT preHandler — the boundary where `request.auth` (verified
 * claims: sub/tenantId/role) is established for every route in this
 * service. Mirrors assessment-svc's `routes/iep.ts` `authenticate` idiom.
 * Tenant/role for every downstream authz decision comes from THIS claims
 * object — never from a request param or body field.
 *
 * SEC-2: the Ed-Fi SEDM export (integration-svc) reads these routes with a
 * signed service token instead of a user-style JWT it can no longer mint.
 * Without a user bearer, `authenticate` maps a verified token whose caller
 * is integration-svc to the district export principal — `DISTRICT_ADMIN` in
 * the token's signed tenant, GET only — the same principal the old minted
 * token carried, so every downstream authz and audit rule (including the
 * `x-support-reason` drilldown gate) is unchanged. While
 * AIVO_SERVICE_AUTH_MODE=accept the legacy shared secret is still accepted
 * for that principal (constant time; its stated tenant is logged as
 * unverified); enforce mode accepts only the signed token.
 */
import {
  SERVICE_TENANT_HEADER_UNVERIFIED_EVENT,
  SERVICE_TOKEN_UNVERIFIABLE_EVENT,
  SIGNED_SERVICE_TOKEN_HEADER,
  isSignedTokenRolloutGap,
  matchesInternalServiceToken,
  resolveServiceIdentity,
  serviceAuthMode,
  verifyJWT,
} from "@aivo/security";
import type { FastifyReply, FastifyRequest } from "fastify";
import type { AuthClaims } from "./authz.js";
import { BEARER_AUDIENCE } from "./bearer-audience.js";

declare module "fastify" {
  interface FastifyRequest {
    auth?: AuthClaims;
  }
}

/** This service's audience in signed service tokens (`aud: "aivo:iep-svc"`). */
export const IEP_SERVICE_AUDIENCE = "iep-svc";

/** The only caller that may read as the district export principal. */
export const EDFI_SEDM_EXPORT_CALLER = "integration-svc";

/** The principal the Ed-Fi SEDM export reads as (same `sub` its old token used). */
export function edfiSedmExportPrincipal(tenantId: string): AuthClaims {
  return { sub: "system:integration-svc:edfi-sedm-61", tenantId, role: "DISTRICT_ADMIN" };
}

const READ_METHODS = new Set(["GET", "HEAD"]);

function header(req: FastifyRequest, name: string): string | undefined {
  const raw = req.headers[name];
  const value = Array.isArray(raw) ? raw[0] : raw;
  return typeof value === "string" && value.length > 0 ? value : undefined;
}

type ServiceAuthResult = { kind: "none" } | { kind: "refused"; reason: string } | { kind: "export"; claims: AuthClaims };

/** The district export principal from a service credential, when one is presented. */
function resolveExportService(req: FastifyRequest): ServiceAuthResult {
  const hasSigned = !!header(req, SIGNED_SERVICE_TOKEN_HEADER);
  const hasLegacy = !!header(req, "x-service-token");
  if (!hasSigned && !hasLegacy) return { kind: "none" };
  if (!READ_METHODS.has(req.method)) return { kind: "refused", reason: "service_export_read_only" };

  if (hasSigned) {
    const resolved = resolveServiceIdentity(req.headers as Record<string, unknown>, {
      audience: IEP_SERVICE_AUDIENCE,
      legacyFallback: false,
    });
    if (resolved.kind === "service") {
      if (resolved.identity.serviceName !== EDFI_SEDM_EXPORT_CALLER) {
        return { kind: "refused", reason: "service_caller_not_allowed" };
      }
      if (!resolved.identity.tenantId) return { kind: "refused", reason: "service_tenant_missing" };
      return { kind: "export", claims: edfiSedmExportPrincipal(resolved.identity.tenantId) };
    }
    const reason = resolved.kind === "invalid" ? resolved.reason : "service_token_invalid";
    // Key distribution: integration-svc's key is not published here yet. In
    // accept mode only, the legacy secret sent alongside decides below.
    if (!isSignedTokenRolloutGap(reason) || serviceAuthMode() !== "accept" || !hasLegacy) {
      return { kind: "refused", reason };
    }
    req.log?.warn?.(
      { event: SERVICE_TOKEN_UNVERIFIABLE_EVENT, reason, route: req.url },
      "signed service token cannot be verified here yet; falling back to the legacy service secret",
    );
  }

  // Legacy shared secret: accept mode only, constant time.
  if (serviceAuthMode() !== "accept") return { kind: "refused", reason: "legacy_service_token_refused" };
  if (!matchesInternalServiceToken(header(req, "x-service-token"))) {
    return { kind: "refused", reason: "service_token_mismatch" };
  }
  const caller = header(req, "x-internal-service");
  if (caller !== EDFI_SEDM_EXPORT_CALLER) return { kind: "refused", reason: "service_caller_not_allowed" };
  const tenantId = header(req, "x-tenant-id")?.trim();
  if (!tenantId) return { kind: "refused", reason: "service_tenant_missing" };
  req.log?.warn?.(
    { event: SERVICE_TENANT_HEADER_UNVERIFIED_EVENT, service: caller, tenantId, route: req.url },
    "service caller tenant taken from an unverified x-tenant-id header (legacy service secret)",
  );
  return { kind: "export", claims: edfiSedmExportPrincipal(tenantId) };
}

export async function authenticate(req: FastifyRequest, reply: FastifyReply): Promise<void> {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    // No user bearer: the only other principal is the Ed-Fi export service.
    const service = resolveExportService(req);
    if (service.kind === "export") {
      req.auth = service.claims;
      return;
    }
    await reply.status(401).send({ error: "Unauthorized" });
    return;
  }
  try {
    req.auth = await verifyJWT<AuthClaims>(header.slice(7), { audience: BEARER_AUDIENCE });
  } catch {
    await reply.status(401).send({ error: "Invalid token" });
  }
}

/** The support-reason drilldown header for admin child-level reads. */
export function supportReasonFrom(req: FastifyRequest): string | undefined {
  const header = req.headers["x-support-reason"];
  const value = Array.isArray(header) ? header[0] : header;
  return value && value.trim().length > 0 ? value.trim() : undefined;
}
