/**
 * Shared Fastify auth + request-context hook for enterprise services.
 *
 * Each new service registers `registerEnterpriseAuthHook(app)` on its
 * Fastify instance to:
 *   - parse the `Authorization: Bearer <jwt>` header (or `access_token`
 *     cookie) and verify it,
 *   - attach `RequestContext` to `request.enterpriseContext`,
 *   - reject the request with 401 when no token is present and the
 *     route is not in the allowlist (`/healthz` etc.).
 *
 * Verification is loaded dynamically from `@aivo/security` so this
 * package keeps `@aivo/security` as an optional peer — services that
 * already depend on it get full JWT verification; services that don't
 * (or run in tests) get a permissive path that still constructs a
 * RequestContext from x-actor-* headers when present.
 */

import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
// The audience map is a dependency-free module (no jose, no AWS SDK), so it
// is imported statically even though the verifier itself stays dynamic.
import { bearerAudiences } from "@aivo/security/audience";
import {
  createRequestContext,
  type RequestContext,
} from "./request-context.js";
import {
  ALL_TENANT_ROLES,
  type TenantContext,
  type TenantRole,
} from "./tenant-context.js";
import {
  decideImpersonatedRequest,
  isImpersonation,
  type ImpersonationClaimView,
  type ImpWriteAllowlist,
} from "./impersonation-guard.js";

// Derived from the canonical list so the runtime allowlist can never drift
// from the TenantRole union again (caregiver/nonprofit_admin/foundation_admin
// previously fell through here and lost their tenant context entirely).
const TENANT_ROLES = new Set<TenantRole>(ALL_TENANT_ROLES);

function coerceRole(value: unknown): TenantRole | undefined {
  if (typeof value !== "string") return undefined;
  // identity-svc mints roles in UPPER_CASE ("DISTRICT_ADMIN"); normalize so
  // those tokens get a tenant context too (Sprint B4 — audit-svc tenant
  // scoping depends on it).
  const normalized = value.toLowerCase() as TenantRole;
  return TENANT_ROLES.has(normalized) ? normalized : undefined;
}

declare module "fastify" {
  interface FastifyRequest {
    enterpriseContext?: RequestContext;
  }
}

/** Structural mirror of @aivo/security's resolveServiceIdentity result. */
export type ServiceIdentityResolution =
  | { kind: "none" }
  | { kind: "invalid"; reason: string }
  | {
      kind: "service";
      identity: {
        role: "service";
        serviceName: string;
        actorId: string;
        tenantId?: string;
        credential?: "signed_token" | "legacy_secret";
        tenantVerified?: boolean;
        signedTokenUnverifiable?: string;
        correlationId?: string;
        causationId?: string;
        idempotencyKey?: string;
      };
    };

export type ServiceIdentityResolver = (
  headers: Record<string, unknown>,
  options: { audience: string },
) => ServiceIdentityResolution;

export interface EnterpriseAuthOptions {
  /** Service name written into `RequestContext.sourceService`. */
  sourceService: string;
  /**
   * Audience(s) the default verifier accepts on user bearer tokens (red team
   * 2026-11-04, SEC-2), passed to @aivo/security `verifyJWT`. Defaults to
   * `bearerAudiences(sourceService)`: the service's own audience, the
   * customer plane, and the platform plane when the platform console calls
   * the service.
   */
  audience?: string | readonly string[];
  /** Routes the hook skips (e.g. `/healthz`, `/metrics`). */
  skipPaths?: string[];
  /**
   * Optional sync override of the JWT verifier. Used by tests and by
   * services that do not pull in @aivo/security.
   */
  verify?: (
    token: string,
    request?: { method: string; path: string; service: string },
  ) => Promise<Record<string, unknown> | null>;
  /**
   * Optional override of the internal-service identity resolver (tests).
   * Defaults to @aivo/security's `resolveServiceIdentity`, loaded
   * dynamically so the dependency stays optional.
   */
  resolveService?: ServiceIdentityResolver;
  /**
   * When true, requests with no token are still allowed through but
   * with an unauthenticated RequestContext. Defaults to false (401).
   */
  allowUnauthenticated?: boolean;
  /**
   * This service's impersonation write allowlist (Sprint 9). When a request
   * arrives under an impersonation token (`imp === true`), writes are blocked
   * unless `imp_writes_ok` is set AND (method, path) is on this allowlist.
   * Omitted ⇒ no write is ever allowed under impersonation (deny-by-default).
   */
  impWriteAllowlist?: ImpWriteAllowlist;
  /**
   * Audit sink for impersonated requests. Receives one event per request
   * under impersonation. Wire this to the service's audit emitter; if omitted
   * the guard still enforces, it just doesn't emit.
   */
  onImpersonatedRequest?: (event: ImpersonatedRequestAuditEvent) => void;
}

export interface ImpersonatedRequestAuditEvent {
  action:
    | "auth.impersonation.request"
    | "auth.impersonation.write_allowed"
    | "auth.impersonation.write_blocked"
    | "auth.impersonation.expired";
  actorId: string | undefined;
  subjectId: string | undefined;
  sessionId: string | undefined;
  reason: string | undefined;
  method: string;
  path: string;
  ip: string | undefined;
  userAgent: string | undefined;
}

function readBearer(request: FastifyRequest): string | undefined {
  const authHeader = request.headers["authorization"];
  if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
    return authHeader.slice(7).trim();
  }
  const cookieHeader = request.headers["cookie"];
  if (typeof cookieHeader === "string") {
    const match = cookieHeader.match(/(?:^|;\s*)access_token=([^;]+)/);
    if (match) return decodeURIComponent(match[1]);
  }
  return undefined;
}

async function loadServiceIdentityResolver(): Promise<ServiceIdentityResolver | null> {
  try {
    const moduleName = "@aivo/security";
    const mod = (await import(moduleName)) as {
      resolveServiceIdentity?: ServiceIdentityResolver;
    };
    if (typeof mod.resolveServiceIdentity === "function") {
      return mod.resolveServiceIdentity;
    }
  } catch {
    // @aivo/security not present — services must pass `resolveService` to
    // accept internal callers; otherwise a presented token is rejected.
  }
  return null;
}

/**
 * The audience(s) the default verifier passes to `verifyJWT`: the explicit
 * `audience` option, else `bearerAudiences(sourceService)`, which throws for
 * a service missing from @aivo/security's BEARER_VERIFYING_SERVICES.
 */
export function enterpriseAuthAudience(options: EnterpriseAuthOptions): string | readonly string[] {
  return options.audience ?? bearerAudiences(options.sourceService);
}

async function loadSecurityVerifier(audience: string | readonly string[]): Promise<
  | ((
      token: string,
      request?: { method: string; path: string; service: string },
    ) => Promise<Record<string, unknown>>)
  | null
> {
  try {
    // Use a dynamic import so the dep stays optional. Some services run in
    // restricted environments (tests, smoke containers) without security
    // keys and we want them to fall back to the header-based path.
    const moduleName = "@aivo/security";
    const mod = (await import(moduleName)) as {
      verifyJWT?: <T>(token: string, opts?: unknown) => Promise<T>;
    };
    const verifyJWT = mod.verifyJWT;
    if (typeof verifyJWT === "function") {
      return async (
        token: string,
        context?: { method: string; path: string; service: string },
      ) => {
        const result = await verifyJWT<Record<string, unknown>>(token, {
          impersonationRequest: context,
          audience,
        });
        return (result ?? {}) as Record<string, unknown>;
      };
    }
  } catch {
    // @aivo/security not present or key material missing — fall back.
  }
  return null;
}

/**
 * Paths that must be reachable without authentication on every service so
 * that platform tooling (k8s probes, Prometheus scrapers, ingress health
 * checks) works uniformly. Services may pass `skipPaths` to override, but
 * the default covers the standard set.
 */
export const DEFAULT_PUBLIC_PATHS: readonly string[] = [
  "/health",
  "/healthz",
  "/livez",
  "/readyz",
  "/metrics",
];

export function registerEnterpriseAuthHook(
  app: FastifyInstance,
  options: EnterpriseAuthOptions,
): void {
  const skip = new Set(options.skipPaths ?? DEFAULT_PUBLIC_PATHS);
  // Resolved at registration so a service missing from the audience map
  // fails at boot, not on its first authenticated request.
  const audience = options.verify ? undefined : enterpriseAuthAudience(options);
  let cachedVerifier:
    | ((token: string) => Promise<Record<string, unknown> | null>)
    | null = null;
  let cachedServiceResolver: ServiceIdentityResolver | null = null;

  app.addHook(
    "onRequest",
    async (request: FastifyRequest, reply: FastifyReply) => {
      if (skip.has(request.url.split("?")[0])) {
        return;
      }

      // ── First-class SERVICE identity ────────────────────────────────────
      // A verified service credential (a signed `x-aivo-service-token`, or
      // the legacy `x-service-token` while AIVO_SERVICE_AUTH_MODE=accept)
      // yields actorRole "service" with the caller's service name — NEVER
      // platform_admin. With a signed token the caller and tenant come only
      // from its verified claims. A presented but invalid credential is
      // rejected outright; it must not fall through to a weaker auth path.
      const presentedServiceToken = request.headers["x-service-token"];
      const presentedSignedToken = request.headers["x-aivo-service-token"];
      if (
        (typeof presentedServiceToken === "string" &&
          presentedServiceToken.length > 0) ||
        (typeof presentedSignedToken === "string" &&
          presentedSignedToken.length > 0)
      ) {
        const resolver =
          options.resolveService ??
          cachedServiceResolver ??
          (await loadServiceIdentityResolver());
        if (resolver && !options.resolveService)
          cachedServiceResolver = resolver;
        if (!resolver) {
          return reply
            .code(503)
            .send({ error: "Service identity resolver unavailable" });
        }
        const resolved = resolver(request.headers as Record<string, unknown>, {
          audience: options.sourceService,
        });
        if (resolved.kind === "invalid") {
          return reply.code(401).send({
            error: "Invalid service credential",
            reason: resolved.reason,
          });
        }
        if (resolved.kind === "service") {
          const identity = resolved.identity;
          if (identity.signedTokenUnverifiable) {
            // Key distribution (accept mode): the caller signed, but its key is
            // not published here yet; the legacy secret decided.
            request.log?.warn?.(
              { event: "service_token_unverifiable", reason: identity.signedTokenUnverifiable, service: identity.serviceName },
              "signed service token cannot be verified here yet; the legacy service secret was used",
            );
          }
          const tenant: TenantContext | undefined = identity.tenantId
            ? { tenantId: identity.tenantId, role: "service" }
            : undefined;
          request.enterpriseContext = createRequestContext({
            actorId: identity.actorId,
            actorRole: "service",
            tenant,
            sourceService: options.sourceService,
            correlationId: identity.correlationId,
          });
          request.enterpriseContext.serviceName = identity.serviceName;
          request.enterpriseContext.causationId = identity.causationId;
          request.enterpriseContext.idempotencyKey = identity.idempotencyKey;
          return;
        }
      }

      const token = readBearer(request);
      let claims: Record<string, unknown> | null = null;

      if (token) {
        const verifier =
          options.verify ??
          cachedVerifier ??
          (await loadSecurityVerifier(audience ?? enterpriseAuthAudience(options)));
        if (verifier && !options.verify) cachedVerifier = verifier;
        if (verifier) {
          try {
            claims = await verifier(token, {
              method: request.method,
              path: request.url.split("?")[0],
              service: options.sourceService,
            });
          } catch {
            return reply.code(401).send({ error: "Invalid token" });
          }
        } else if (process.env.NODE_ENV === "production") {
          // No verifier available in production is a hard failure.
          return reply.code(503).send({ error: "Auth verifier unavailable" });
        }
      }

      if (!claims && !options.allowUnauthenticated) {
        // Allow services to use x-actor-* headers for service-to-service
        // calls in dev. In production, require a token.
        const actorId = request.headers["x-actor-id"];
        const actorRole = coerceRole(request.headers["x-actor-role"]);
        const tenantId = request.headers["x-tenant-id"];
        if (
          process.env.NODE_ENV !== "production" &&
          typeof actorId === "string" &&
          typeof tenantId === "string" &&
          actorRole
        ) {
          const tenant: TenantContext = { tenantId, role: actorRole };
          request.enterpriseContext = createRequestContext({
            actorId,
            actorRole,
            tenant,
            sourceService: options.sourceService,
          });
          return;
        }
        return reply.code(401).send({ error: "Authentication required" });
      }

      const role = coerceRole(claims?.role);
      const tenantId =
        typeof claims?.tenantId === "string" ? claims.tenantId : undefined;
      const actorId = typeof claims?.sub === "string" ? claims.sub : undefined;
      // Stable login-session id (ninth red-team round): forwarded to
      // step-up verify-internal as callerSid so the grant's session binding
      // is enforced fleet-wide.
      const authSessionId =
        typeof claims?.sid === "string" ? claims.sid : undefined;
      const tenant: TenantContext | undefined =
        tenantId && role ? { tenantId, role } : undefined;

      // ── Impersonation enforcement (Sprint 9) ────────────────────────────────
      // For impersonation tokens, reads use the impersonated user's roles (the
      // `sub`/`role` claims above already are the subject's), and writes are
      // denied unless explicitly permitted + allowlisted. Every impersonated
      // request is audited.
      if (claims && isImpersonation(claims as ImpersonationClaimView)) {
        const impClaims = claims as ImpersonationClaimView;
        const method = request.method ?? "GET";
        const path = request.url.split("?")[0];
        const decision = decideImpersonatedRequest(
          impClaims,
          method,
          path,
          options.impWriteAllowlist,
        );
        const baseEvent = {
          actorId: impClaims.act,
          subjectId: impClaims.sub,
          sessionId: impClaims.imp_sid,
          reason: impClaims.imp_reason,
          method,
          path,
          ip: request.ip,
          userAgent:
            typeof request.headers["user-agent"] === "string"
              ? (request.headers["user-agent"] as string)
              : undefined,
        };
        // Always record that the request was made under impersonation.
        options.onImpersonatedRequest?.({
          action: "auth.impersonation.request",
          ...baseEvent,
        });

        if (decision.kind === "expired") {
          options.onImpersonatedRequest?.({
            action: "auth.impersonation.expired",
            ...baseEvent,
          });
          return reply
            .code(401)
            .send({ error: "Impersonation session expired" });
        }
        if (decision.kind === "write_blocked") {
          options.onImpersonatedRequest?.({
            action: "auth.impersonation.write_blocked",
            ...baseEvent,
          });
          return reply.code(403).send({
            error: "Write blocked under impersonation",
            reason: decision.reason,
          });
        }
        if (decision.kind === "write_allowed") {
          options.onImpersonatedRequest?.({
            action: "auth.impersonation.write_allowed",
            ...baseEvent,
          });
        }
        // Tag the context so downstream handlers/audit know the real actor.
        request.enterpriseContext = createRequestContext({
          actorId,
          actorRole: role,
          tenant,
          sourceService: options.sourceService,
          correlationId:
            typeof request.headers["x-correlation-id"] === "string"
              ? (request.headers["x-correlation-id"] as string)
              : undefined,
        });
        request.enterpriseContext.impersonatorId = impClaims.act;
        request.enterpriseContext.impersonationSessionId = impClaims.imp_sid;
        return;
      }

      request.enterpriseContext = createRequestContext({
        actorId,
        actorRole: role,
        tenant,
        authSessionId,
        authRole: typeof claims?.role === "string" ? claims.role : undefined,
        sourceService: options.sourceService,
        correlationId:
          typeof request.headers["x-correlation-id"] === "string"
            ? (request.headers["x-correlation-id"] as string)
            : undefined,
      });
    },
  );
}
