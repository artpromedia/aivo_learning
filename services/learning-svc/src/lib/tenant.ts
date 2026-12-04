import { createHash, timingSafeEqual } from "node:crypto";
import { FastifyRequest, FastifyReply, FastifyInstance } from "fastify";
import { and, eq } from "drizzle-orm";
import { learners, resolveLearnerAccess, type LearnerRelationship } from "@aivo/db";
import { emitLessonAudit } from "./audit.js";
import { learnersInCallerClasses } from "../services/classroom/authority.js";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
import {
  verifyJWT,
  JWTPayload,
  checkActiveRole,
  ACTIVE_ROLE_HEADER,
  FORBIDDEN_ROLE_CODE,
  ACTIVE_ROLE_SPOOFING_EVENT,
  matchesLegacyInternalSecret,
  isServedApiDocsUrl,
  internalSenderSecret,
} from "@aivo/security";
import { learningRouteLog } from "./route-log.js";

const INTERNAL_SERVICE_TOKEN = process.env.INTERNAL_SERVICE_TOKEN || "";
if (process.env.NODE_ENV === "production" && !INTERNAL_SERVICE_TOKEN) {
  throw new Error(
    "learning-svc: INTERNAL_SERVICE_TOKEN must be set in production (shared secret for inter-service calls).",
  );
}

declare module "fastify" {
  interface FastifyRequest {
    auth?: JWTPayload | { sub: string; role: "service"; tenantId: string };
  }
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
  return configured || internalSenderSecret("INTERNAL_SERVICE_TOKEN");
}

/** Shortest AIVO_METRICS_SCRAPE_TOKEN the hook accepts; a shorter one never matches. */
export const METRICS_SCRAPE_TOKEN_MIN_LENGTH = 32;

/**
 * Prometheus scrape credential (2026-12-04). Prometheus cannot send
 * x-service-token, and the inter-service token must not live in the
 * monitoring stack, so GET /metrics alone also accepts a dedicated token,
 * AIVO_METRICS_SCRAPE_TOKEN, presented as "Authorization: Bearer <token>"
 * (the ServiceMonitor's `authorization`). It opens no other path and carries
 * no identity. Unset, or shorter than METRICS_SCRAPE_TOKEN_MIN_LENGTH, it
 * never matches and /metrics needs a JWT or service token as before.
 */
export function metricsScrapeAuthorized(
  authorization: unknown,
  expected: string = process.env.AIVO_METRICS_SCRAPE_TOKEN ?? "",
): boolean {
  if (expected.length < METRICS_SCRAPE_TOKEN_MIN_LENGTH) return false;
  if (typeof authorization !== "string" || !authorization.startsWith("Bearer ")) return false;
  const presented = createHash("sha256").update(authorization.slice("Bearer ".length)).digest();
  return timingSafeEqual(presented, createHash("sha256").update(expected).digest());
}

/**
 * Global authentication: every request must carry either a valid JWT
 * (Bearer header / access_token cookie) or a matching x-service-token
 * header for trusted internal callers (brain-svc, tutor-svc, etc).
 *
 * Skips healthcheck paths, and /docs only while the docs are served
 * (isServedApiDocsUrl), so probes / local docs remain reachable.
 * In production INTERNAL_SERVICE_TOKEN must be set; in dev a fallback
 * keeps local hacking unblocked.
 */
export function registerAuthHook(app: FastifyInstance): void {
  const expectedServiceToken = expectedInternalServiceToken();

  app.addHook("onRequest", async (req: FastifyRequest, reply: FastifyReply) => {
    const url = req.url || "";
    // Probes hit "/" and "/health" exactly (query ignored). A prefix match
    // also let any route merely starting with /health (e.g. /health-report)
    // through without a credential: the same class as the /docs bypass (X11).
    const path = url.split("?", 1)[0];
    if (
      req.method === "OPTIONS" ||
      path === "/" ||
      path === "/health" ||
      path === "/ready" ||
      path === "/api/learning/ready"
    ) {
      return;
    }

    // API docs (X11): exempt only /docs itself and paths under it, and only
    // while learning-svc actually serves them (development/test, or staging
    // with LEARNING_SVC_DOCS_ENABLED=1). The old "/docs" / "/json" prefix
    // bypass let any route starting with either prefix (e.g. /docs-export,
    // /json-import) skip authentication.
    if (isServedApiDocsUrl(url, "learning-svc")) {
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

    // Prometheus: the dedicated scrape token opens GET /metrics and nothing
    // else. Any other credential on /metrics falls through to the checks below.
    if (req.method === "GET" && path === "/metrics" && metricsScrapeAuthorized(req.headers.authorization)) {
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
        learningRouteLog.logger.warn(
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

    const serviceToken = req.headers["x-service-token"];
    // Constant-time compare; an unset token never matches (SEC-2).
    if (matchesLegacyInternalSecret(serviceToken, expectedServiceToken)) {
      req.auth = { sub: "service", role: "service", tenantId: "" };
      return;
    }

    reply.code(401).send({ error: "Authentication required" });
  });
}

export async function extractAuth(request: FastifyRequest): Promise<JWTPayload | null> {
  const authHeader = request.headers.authorization;
  if (authHeader?.startsWith("Bearer ")) {
    try {
      return await verifyJWT(authHeader.slice(7));
    } catch {
      return null;
    }
  }
  const cookieHeader = request.headers.cookie || "";
  const match = cookieHeader.match(/access_token=([^;]+)/);
  if (match) {
    try {
      return await verifyJWT(match[1]);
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

function serviceTokenMatches(presented: string | null): boolean {
  const expected = expectedInternalServiceToken();
  // Constant time over SHA-256 digests, so the secret's length is not revealed either.
  return matchesLegacyInternalSecret(presented, expected);
}

/** The named internal caller, when the request carries a valid service token. */
function internalServiceName(request: FastifyRequest): string | null {
  const name = headerValue(request, "x-internal-service");
  if (!name) return null;
  return serviceTokenMatches(headerValue(request, "x-service-token")) ? name : null;
}

/**
 * Relationship-checked learner authorization without sending a reply.
 *
 * Allowed callers (ADR 0011 — same-tenant membership is never a
 * relationship):
 *  - a named internal service (x-internal-service + a matching
 *    x-service-token, compared in constant time). A delegated x-tenant-id,
 *    when present, must be the learner's tenant.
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
    const service = internalServiceName(request);
    if (!service) return { ok: false, status: 401 };
    let learnerTenantId: string | null = null;
    try {
      const [row] = await db
        .select({ tenantId: learners.tenantId })
        .from(learners)
        .where(eq(learners.id, learnerId));
      learnerTenantId = row?.tenantId ?? null;
    } catch {
      return { ok: false, status: 404, unavailable: true };
    }
    if (!learnerTenantId) return { ok: false, status: 404 };
    const delegatedTenant = headerValue(request, "x-tenant-id");
    if (delegatedTenant && delegatedTenant !== learnerTenantId) {
      learningRouteLog.logger.warn(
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
    learningRouteLog.logger.warn({ err, learnerId }, "learner access resolution failed");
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
