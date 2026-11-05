import { FastifyRequest, FastifyReply, FastifyInstance } from "fastify";
import { and, eq } from "drizzle-orm";
import { learners, resolveLearnerAccess, type LearnerRelationship } from "@aivo/db";
import { emitLessonAudit } from "./audit.js";
import { BEARER_AUDIENCE } from "./bearer-audience.js";
import { learnersInCallerClasses } from "../services/classroom/authority.js";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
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

const INTERNAL_SERVICE_TOKEN = process.env.INTERNAL_SERVICE_TOKEN || "";
if (process.env.NODE_ENV === "production" && !INTERNAL_SERVICE_TOKEN) {
  throw new Error(
    "learning-svc: INTERNAL_SERVICE_TOKEN must be set in production (shared secret for inter-service calls).",
  );
}

/** This service's audience in signed service tokens (`aud: "aivo:learning-svc"`). */
export const LEARNING_SERVICE_AUDIENCE = "learning-svc";

/** A service principal: transport identity only, never authority over a child. */
export interface ServicePrincipal {
  sub: "service";
  role: "service";
  /**
   * The verified tenant claim of a signed service token, or "" (the legacy
   * shared secret carries no verified tenant; learner gates read the
   * delegated x-tenant-id themselves and log it as unverified).
   */
  tenantId: string;
  /** Verified caller name (signed token only). */
  serviceName?: string;
  /** True only when the caller and tenant come from a verified signed service token. */
  tenantVerified?: boolean;
}

declare module "fastify" {
  interface FastifyRequest {
    auth?: JWTPayload | ServicePrincipal;
  }
}

export type ServiceCallerResolution =
  | { kind: "none" }
  | { kind: "invalid"; reason: string }
  | {
      kind: "service";
      /** Caller name: verified (signed) or the stated x-internal-service (legacy). */
      serviceName: string | null;
      /** Tenant scope: the verified claim (signed) or the stated x-tenant-id (legacy). */
      tenantId: string | null;
      tenantVerified: boolean;
    };

function firstHeader(raw: unknown): string | undefined {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : undefined;
}

/** A credential header as presented (never trimmed: secrets compare exactly). */
function credentialHeader(raw: unknown): string | undefined {
  return typeof raw === "string" && raw.length > 0 ? raw : undefined;
}

/**
 * Resolve an internal service caller (SEC-2). A signed service token
 * (`x-aivo-service-token`) is verified first and is then the ONLY source of
 * the caller and tenant: an x-tenant-id that disagrees with its claim makes
 * the request invalid. Without one, the legacy x-service-token is accepted
 * only in AIVO_SERVICE_AUTH_MODE=accept, compared in constant time, with the
 * caller-stated headers (unverified). Enforce mode refuses the legacy secret.
 */
export function resolveServiceCaller(
  request: FastifyRequest,
  options: { expectedLegacyToken?: string; logRolloutGap?: boolean } = {},
): ServiceCallerResolution {
  const headers = request.headers as Record<string, unknown>;
  let rolloutGap: string | null = null;
  if (credentialHeader(headers[SIGNED_SERVICE_TOKEN_HEADER])) {
    const resolved = resolveServiceIdentity(headers, { audience: LEARNING_SERVICE_AUDIENCE, legacyFallback: false });
    if (resolved.kind === "service") {
      return {
        kind: "service",
        serviceName: resolved.identity.serviceName,
        tenantId: resolved.identity.tenantId ?? null,
        tenantVerified: true,
      };
    }
    const reason = resolved.kind === "invalid" ? resolved.reason : "service_token_invalid";
    // Key distribution: this receiver cannot verify the caller's signed token
    // YET (its key is not in SERVICE_PUBLIC_KEYS_JSON). In accept mode only,
    // the legacy secret sent alongside decides, exactly as it would alone.
    if (!isSignedTokenRolloutGap(reason) || serviceAuthMode() !== "accept") return { kind: "invalid", reason };
    rolloutGap = reason;
    if (options.logRolloutGap !== false) {
      request.log?.warn?.(
        { event: SERVICE_TOKEN_UNVERIFIABLE_EVENT, reason, route: request.url },
        "signed service token cannot be verified here yet; falling back to the legacy service secret",
      );
    }
  }
  const presented = credentialHeader(headers["x-service-token"]);
  if (!presented) return rolloutGap ? { kind: "invalid", reason: rolloutGap } : { kind: "none" };
  if (serviceAuthMode() === "enforce") return { kind: "invalid", reason: "legacy_service_token_refused" };
  if (!matchesLegacyInternalSecret(presented, options.expectedLegacyToken ?? expectedInternalServiceToken())) {
    return { kind: "invalid", reason: "service_token_mismatch" };
  }
  return {
    kind: "service",
    serviceName: firstHeader(headers["x-internal-service"]) ?? null,
    tenantId: firstHeader(headers["x-tenant-id"]) ?? null,
    tenantVerified: false,
  };
}

/** Structured warning for a service tenant taken from an unverified header. */
export function logUnverifiedServiceTenant(
  request: FastifyRequest,
  caller: { serviceName: string | null; tenantId: string | null },
): void {
  request.log?.warn?.(
    {
      event: SERVICE_TENANT_HEADER_UNVERIFIED_EVENT,
      service: caller.serviceName ?? "unknown",
      tenantId: caller.tenantId,
      route: request.url,
    },
    "service caller tenant taken from an unverified x-tenant-id header (legacy service secret)",
  );
}

/**
 * The x-service-token value the global auth hook accepts. ONE resolution,
 * shared by the hook and by in-process internal callers that go through it
 * (the unclaimed-completion sweeper's `app.inject`), so such a caller can
 * never present a token the hook does not expect: INTERNAL_SERVICE_TOKEN
 * when set, otherwise the dev fallback outside production ("" in
 * production, where module load already refuses a missing token).
 */
export function expectedInternalServiceToken(): string {
  const configured = process.env.INTERNAL_SERVICE_TOKEN || INTERNAL_SERVICE_TOKEN;
  return configured || (process.env.NODE_ENV === "production" ? "" : "aivo-internal-dev-token");
}

/**
 * Global authentication: every request must carry either a valid JWT
 * (Bearer header / access_token cookie) or a matching x-service-token
 * header for trusted internal callers (brain-svc, tutor-svc, etc).
 *
 * Skips healthcheck and swagger paths so probes / docs remain reachable.
 * In production INTERNAL_SERVICE_TOKEN must be set; in dev a fallback
 * keeps local hacking unblocked.
 */
export function registerAuthHook(app: FastifyInstance): void {
  // Resolved once at registration, as before: the legacy secret this hook accepts.
  const expectedServiceToken = expectedInternalServiceToken();

  app.addHook("onRequest", async (req: FastifyRequest, reply: FastifyReply) => {
    const url = req.url || "";
    if (
      req.method === "OPTIONS" ||
      url === "/" ||
      url.startsWith("/health") ||
      url.startsWith("/docs") ||
      url.startsWith("/json")
    ) {
      return;
    }

    // Test-only fixture routes (routes/test-helpers.ts): they enforce their
    // own constant-time x-fixture-auth secret and re-check this exact env
    // gate per request, so the JWT/service-token requirement is skipped for
    // them ONLY while test mode is fully enabled. In production this branch
    // can never match (NODE_ENV guard), and when test mode is off the routes
    // are not registered at all.
    if (
      url.startsWith("/api/__test__/") &&
      process.env.LEARNING_TEST_MODE === "1" &&
      process.env.NODE_ENV !== "production" &&
      !!process.env.FIXTURE_AUTH_TOKEN
    ) {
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

    // A verified user bearer won above; its tenant is the JWT claim and no
    // header can replace it. Otherwise: an internal service caller.
    const service = resolveServiceCaller(req, { expectedLegacyToken: expectedServiceToken });
    if (service.kind === "service") {
      req.auth = service.tenantVerified
        ? {
            sub: "service",
            role: "service",
            tenantId: service.tenantId ?? "",
            serviceName: service.serviceName ?? undefined,
            tenantVerified: true,
          }
        : { sub: "service", role: "service", tenantId: "" };
      return;
    }

    reply.code(401).send({ error: "Authentication required" });
  });
}

/**
 * The verified user principal (bearer, else the access_token cookie). The
 * token must carry learning-svc's audience (BEARER_AUDIENCE) when it carries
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

/**
 * Tenant from verified claims (JWT) or, for a service caller, from the
 * learner row it names. Never from a client-supplied header.
 */
export async function resolveTenantId(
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

export type LearnerAccessAction = "read" | "write";

export interface LearnerAccess {
  tenantId: string;
  relationship: LearnerRelationship;
}

export type LearnerAccessCheck =
  | { ok: true; access: LearnerAccess }
  | { ok: false; status: 401 | 404; unavailable?: true };

/**
 * Relationships that may change a learner's state. Platform support access
 * (cross-tenant, granted by an x-support-reason alone) is read-only; scoped
 * school admins and in-tenant district / sponsor admins (themselves gated on
 * an x-support-reason) keep the curriculum-governance writes routes allow
 * them, e.g. district-managed objective pins.
 */
const WRITE_RELATIONSHIPS: ReadonlySet<LearnerRelationship> = new Set<LearnerRelationship>([
  "self",
  "guardian",
  "caregiver",
  "teacher",
  "therapist",
  "case_manager",
  "school_admin",
  "sped_lead",
  "district_admin",
  "sponsor_admin",
  "service",
]);

/** Tenant-authority access decided by the support reason, not a link to the child. */
const SUPPORT_DRILLDOWN: ReadonlySet<LearnerRelationship> = new Set<LearnerRelationship>([
  "platform_support",
  "district_admin",
  "sponsor_admin",
]);

function headerValue(request: FastifyRequest, name: string): string | null {
  const raw = request.headers[name];
  const value = Array.isArray(raw) ? raw[0] : raw;
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
}

/**
 * Relationship-checked learner authorization without sending a reply.
 *
 * Allowed callers (ADR 0011 — same-tenant membership is never a
 * relationship):
 *  - a named internal service: a verified signed service token (caller and
 *    delegated tenant from its claims), or in accept mode x-internal-service
 *    + a matching x-service-token compared in constant time, whose stated
 *    x-tenant-id is logged as unverified. A delegated tenant, when present,
 *    must be the learner's tenant.
 *  - a learner PIN / device session naming this learner (`learnerId` claim or
 *    `sub`), tenant-bound — the shared resolver cannot see that "self".
 *  - any active relationship `resolveLearnerAccess` finds: self, guardian,
 *    co-parent seat, ACCEPTED caregiver / teacher / therapist grant or link,
 *    caseload assignment, scoped school admin; district / platform admins
 *    only with an x-support-reason (audited).
 *  - a teacher who leads or co-teaches a class the learner is actively
 *    enrolled in.
 * `action: "write"` additionally refuses platform support access.
 */
export async function checkLearnerAccess(
  request: FastifyRequest,
  db: any,
  learnerId: string,
  action: LearnerAccessAction = "read",
): Promise<LearnerAccessCheck> {
  const auth = await extractAuth(request);

  if (!auth?.sub) {
    // The global hook already logged a signed-token rollout gap for this request.
    const caller = resolveServiceCaller(request, { logRolloutGap: false });
    if (caller.kind !== "service" || !caller.serviceName) return { ok: false, status: 401 };
    const service = caller.serviceName;
    let learnerTenantId: string | null = null;
    try {
      const [row] = await db
        .select({ tenantId: learners.tenantId })
        .from(learners)
        .where(eq(learners.id, learnerId));
      learnerTenantId = row?.tenantId ?? null;
    } catch {
      learnerTenantId = null;
    }
    if (!learnerTenantId) return { ok: false, status: 404 };
    const delegatedTenant = caller.tenantId;
    if (delegatedTenant && !caller.tenantVerified) logUnverifiedServiceTenant(request, caller);
    if (delegatedTenant && delegatedTenant !== learnerTenantId) {
      request.log?.warn?.(
        { event: "learning.service_learner_access", service, learnerId, decision: "deny", reason: "tenant_scope_mismatch" },
        "service caller named a learner outside its delegated tenant",
      );
      return { ok: false, status: 404 };
    }
    return { ok: true, access: { tenantId: learnerTenantId, relationship: "service" } };
  }

  const role = String(auth.role ?? "").toUpperCase();
  if (role === "SERVICE") return { ok: false, status: 404 };
  if (!UUID_RE.test(learnerId)) return { ok: false, status: 404 };

  const claimLearnerId = (auth as { learnerId?: unknown }).learnerId;
  if (role === "LEARNER" && auth.tenantId && (claimLearnerId === learnerId || auth.sub === learnerId)) {
    try {
      const [row] = await db
        .select({ tenantId: learners.tenantId })
        .from(learners)
        .where(and(eq(learners.id, learnerId), eq(learners.tenantId, auth.tenantId)));
      if (row?.tenantId) return { ok: true, access: { tenantId: row.tenantId, relationship: "self" } };
    } catch {}
    return { ok: false, status: 404 };
  }

  const supportReason = headerValue(request, "x-support-reason") ?? undefined;
  let decision: Awaited<ReturnType<typeof resolveLearnerAccess>>;
  try {
    decision = await resolveLearnerAccess(db, {
      actorId: auth.sub,
      actorRole: role.toLowerCase() || undefined,
      actorTenantId: auth.tenantId || undefined,
      learnerId,
      supportReason,
    });
  } catch (err) {
    request.log?.warn?.({ err: (err as Error).message, learnerId }, "learner access resolution failed");
    // `unavailable` lets typed callers (requireLearnerAccessTyped) answer
    // 503 instead; the legacy guard below still answers 404.
    return { ok: false, status: 404, unavailable: true };
  }
  if (!decision.allow && decision.reason === "no_active_relationship" && decision.learner && role !== "LEARNER") {
    // A teacher who leads or co-teaches a class the learner is actively
    // enrolled in (same rule the assignment roster check uses).
    const viaClass = await learnersInCallerClasses(
      db,
      { sub: auth.sub, role, tenantId: auth.tenantId ?? null, isService: false, serviceName: null },
      [learnerId],
    ).catch(() => new Set<string>());
    if (viaClass.has(learnerId)) {
      return { ok: true, access: { tenantId: decision.learner.tenantId, relationship: "teacher" } };
    }
  }
  if (!decision.allow || !decision.learner || !decision.relationship) return { ok: false, status: 404 };

  const relationships = decision.relationships;
  const relationship =
    action === "write"
      ? relationships.find((r) => WRITE_RELATIONSHIPS.has(r))
      : decision.relationship;
  if (!relationship) return { ok: false, status: 404 };

  if (SUPPORT_DRILLDOWN.has(relationship)) {
    await emitLessonAudit({
      db,
      request,
      eventType: "LEARNER_SUPPORT_ACCESS",
      tenantId: decision.learner.tenantId,
      learnerId,
      resourceType: "learner_scope",
      resourceId: learnerId,
      details: { route: request.url, method: request.method, action, supportReason: supportReason ?? null, relationship },
    });
  }
  return { ok: true, access: { tenantId: decision.learner.tenantId, relationship } };
}

/**
 * Guard for routes that mutate or expose learner-scoped state. Pass
 * `"write"` from every POST / PUT / PATCH / DELETE handler.
 *
 * Unauthenticated → 401. Every denial (unknown learner, other tenant, no
 * relationship, read-only relationship on a write) → 404
 * `{ error: "not_found" }`, so the response is never an existence oracle.
 * Returns null after replying; callers `return` immediately.
 */
/**
 * Redesign addendum C1/C8: the same decision as `requireLearnerAccess`, but
 * every outcome is typed — 401 `unauthenticated`, 404 `learner_not_found`
 * (still never an existence oracle: unknown, foreign and unrelated answer
 * alike) and 503 `temporarily_unavailable` when the decision could not be
 * made (never a 404 that reads as "no such learner").
 */
export async function requireLearnerAccessTyped(
  request: FastifyRequest,
  reply: any,
  db: any,
  learnerId: string,
  action: LearnerAccessAction = "read",
): Promise<LearnerAccess | null> {
  const result = await checkLearnerAccess(request, db, learnerId, action);
  if (result.ok) return result.access;
  if (result.status === 401) {
    reply.code(401).send({ error: "Authentication required", code: "unauthenticated" });
  } else if (result.unavailable) {
    reply.code(503).send({ error: "temporarily_unavailable", code: "temporarily_unavailable", retryable: true });
  } else {
    reply.code(404).send({ error: "not_found", code: "learner_not_found" });
  }
  return null;
}

export async function requireLearnerAccess(
  request: FastifyRequest,
  reply: any,
  db: any,
  learnerId: string,
  action: LearnerAccessAction = "read",
): Promise<LearnerAccess | null> {
  const result = await checkLearnerAccess(request, db, learnerId, action);
  if (result.ok) return result.access;
  if (result.status === 401) {
    reply.code(401).send({ error: "Authentication required" });
  } else {
    reply.code(404).send({ error: "not_found" });
  }
  return null;
}
