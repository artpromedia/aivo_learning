/**
 * Shared learner / tenant scope helpers for tutor-svc routes.
 *
 * `loadAuthorizedLearner` is the single ownership gate for every
 * learner-touching route (chat, agent session, EF, tutor-session plan,
 * surface scoring, recommendation candidates). Human callers are resolved
 * through the platform's canonical relationship resolver
 * (`resolveLearnerAccess`, packages/db/src/learner-access.ts) — the same
 * policy family-svc, recommendation-svc and iep-svc enforce: an ACTIVE
 * relationship or nothing. Same-tenant membership alone is never a
 * relationship, cross-tenant is denied outright, and district/platform
 * admins get child-level reads only with an explicit, audited
 * `x-support-reason` (the platform-wide drilldown convention).
 *
 * Service principals are transport identities, not authority over any
 * child: a service caller must present the canonical service-call headers
 * (`x-internal-service`, `x-tenant-id` — @aivo/security service-client)
 * naming itself and the tenant scope it is acting in, and that scope must
 * cover the learner it names. Every service decision is logged.
 */
import type { FastifyRequest, FastifyReply } from "fastify";
import { eq } from "drizzle-orm";
import { learners, resolveLearnerAccess } from "@aivo/db";
import { emitTutorAudit } from "./audit.js";
import { tutorRouteLog } from "./route-log.js";

export interface AuthorizedLearner {
  id: string;
  tenantId: string;
  parentId: string | null;
  userId: string | null;
  [key: string]: unknown;
}

/** Audited need-to-know reason for admin child-level reads (same
 *  `x-support-reason` header iep-svc and recommendation-svc read). */
export function supportReasonFrom(req: FastifyRequest): string | undefined {
  const header = req.headers["x-support-reason"];
  const value = Array.isArray(header) ? header[0] : header;
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : undefined;
}

export type ServiceDelegationReason =
  | "delegated"
  | "service_name_missing"
  | "tenant_scope_missing"
  | "tenant_scope_mismatch";

export interface ServiceDelegation {
  allowed: boolean;
  serviceName: string | null;
  reason: ServiceDelegationReason;
}

function headerString(req: FastifyRequest, name: string): string | null {
  const raw = req.headers[name];
  const value = Array.isArray(raw) ? raw[0] : raw;
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : null;
}

/**
 * Delegation check for a service-token caller acting on one learner. The
 * shared secret authenticates the transport only; authority over the child
 * requires the caller to name itself (`x-internal-service`) and the tenant
 * scope it acts in (`x-tenant-id`, mirrored onto `auth.tenantId` by the
 * auth hook), and that scope must be the learner's tenant.
 */
export function checkServiceDelegation(
  req: FastifyRequest,
  learnerTenantId: string,
): ServiceDelegation {
  const auth = (req as any).auth ?? {};
  const serviceName =
    (typeof auth.serviceName === "string" && auth.serviceName.trim()) ||
    headerString(req, "x-internal-service");
  const delegatedTenant =
    (typeof auth.tenantId === "string" && auth.tenantId.trim()) ||
    headerString(req, "x-tenant-id");
  if (!serviceName) {
    return { allowed: false, serviceName: null, reason: "service_name_missing" };
  }
  if (!delegatedTenant) {
    return { allowed: false, serviceName, reason: "tenant_scope_missing" };
  }
  if (delegatedTenant !== learnerTenantId) {
    return { allowed: false, serviceName, reason: "tenant_scope_mismatch" };
  }
  return { allowed: true, serviceName, reason: "delegated" };
}

/** The route template (or the path without its query string) for a log line. */
function routeOf(req: FastifyRequest): string {
  return req.routeOptions?.url ?? req.url.split("?")[0];
}

/** One structured line per service-principal learner decision — attribution
 *  only (service, learner, route, verdict), never learner content. */
export function logServiceLearnerDecision(
  req: FastifyRequest,
  delegation: ServiceDelegation,
  learnerId: string,
): void {
  const line = {
    event: "tutor.service_learner_access",
    service: delegation.serviceName ?? "unknown",
    learnerId,
    route: routeOf(req),
    decision: delegation.allowed ? "allow" : "deny",
    reason: delegation.reason,
  };
  if (delegation.allowed) {
    tutorRouteLog.logger.info(line, "service-principal learner access");
  } else {
    tutorRouteLog.logger.warn(line, "service-principal learner access denied");
  }
}

/**
 * Resolve the learner row and gate by caller relationship.
 *
 * Returns the learner row when the caller is allowed; otherwise sends the
 * appropriate 401/403/404 on `reply` and returns null. Callers must
 * short-circuit on null.
 *
 * Permitted callers:
 *   - service-token callers with a valid delegation (named service +
 *     tenant scope covering the learner)
 *   - the learner (learners.userId), a guardian (learners.parentId or an
 *     ACCEPTED/ACTIVE learner_parents seat), and ACCEPTED
 *     caregiver/teacher/therapist links or grants — via the canonical
 *     resolver, always tenant-matched
 *   - DISTRICT_ADMIN (own tenant) / PLATFORM_ADMIN with an explicit
 *     audited `x-support-reason`; without one, 403 `admin_requires_reason`
 */
export async function loadAuthorizedLearner(
  db: any,
  req: FastifyRequest,
  reply: FastifyReply,
  learnerId: string,
): Promise<AuthorizedLearner | null> {
  const auth = (req as any).auth;
  if (!auth?.sub) {
    reply.code(401).send({ error: "Unauthorized" });
    return null;
  }
  const [learner] = await db
    .select()
    .from(learners)
    .where(eq(learners.id, learnerId));
  if (!learner) {
    reply.code(404).send({ error: "Learner not found" });
    return null;
  }

  if (auth.role === "service") {
    const delegation = checkServiceDelegation(req, learner.tenantId);
    logServiceLearnerDecision(req, delegation, learnerId);
    if (delegation.allowed) return learner;
    reply.code(403).send({ error: "Forbidden", code: delegation.reason });
    return null;
  }

  const supportReason = supportReasonFrom(req);
  const decision = await resolveLearnerAccess(db, {
    actorId: auth.sub,
    // JWT roles are UPPERCASE (userRoleEnum); the resolver matches its own
    // lowercase strings — same bridge iep-svc's authz adapter uses.
    actorRole: typeof auth.role === "string" ? auth.role.toLowerCase() : undefined,
    actorTenantId: auth.tenantId,
    learnerId,
    supportReason,
    // A learner acting for themselves arrives with either identity: the web
    // BFF mints sub = learners.id (PIN login); identity-svc mints sub = the
    // learner's users.id. The resolver accepts both as "self" for a LEARNER
    // role in the learner's tenant only, by the token's subject and never by
    // its learnerId claim. tutor-svc's routes use auth.sub only as
    // attribution (audit userId, rate-limit subject), never as a users FK.
    learnerSession: true,
  });
  if (decision.allow) {
    // Tenant-authority access decided by the supportReason (platform
    // support, or a district/sponsor admin with no real relationship to
    // the child) is a drilldown; a teacher who is also an admin resolved
    // through their actual link and is not.
    const adminDrilldown =
      decision.reason === "granted_support_access" ||
      decision.relationship === "district_admin" ||
      decision.relationship === "sponsor_admin";
    if (adminDrilldown) {
      // Admin drilldown onto one child's tutor data — durable audit row,
      // mirroring iep-svc's IEP_DRILLDOWN_READ convention.
      await emitTutorAudit({
        db,
        request: req,
        eventType: "TUTOR_SUPPORT_ACCESS_READ",
        tenantId: learner.tenantId ?? null,
        learnerId,
        sessionId: null,
        resourceType: "learner_scope",
        details: { route: req.url, supportReason, relationship: decision.relationship },
      });
    }
    return learner;
  }
  reply.code(403).send({ error: "Forbidden", code: decision.reason });
  return null;
}

/** Is the caller a trusted service-to-service principal? */
export function isServiceCaller(req: FastifyRequest): boolean {
  return (req as any).auth?.role === "service";
}

/**
 * Gate for the compute-style routes that keep their service pre-gate
 * (plan generation / surface scoring over caller-supplied payloads,
 * pre-authorized upstream by the BFF): the service caller must still be
 * attributable — a named `x-internal-service` — before acting for the
 * learnerId it names, and the access is logged. Full tenant-scope
 * delegation for these routes lands with the surface-submit follow-up.
 * Sends the 403 itself; callers short-circuit on false.
 */
export function requireNamedServiceCaller(
  req: FastifyRequest,
  reply: FastifyReply,
  learnerId: string,
): boolean {
  const auth = (req as any).auth ?? {};
  const serviceName =
    (typeof auth.serviceName === "string" && auth.serviceName.trim()) ||
    headerString(req, "x-internal-service");
  const line = {
    event: "tutor.service_learner_access",
    service: serviceName ?? "unknown",
    learnerId,
    route: routeOf(req),
    decision: serviceName ? "allow" : "deny",
    reason: serviceName ? "named_service" : "service_name_missing",
  };
  if (!serviceName) {
    tutorRouteLog.logger.warn(line, "anonymous service caller denied");
    reply.code(403).send({ error: "Forbidden", code: "service_name_missing" });
    return false;
  }
  tutorRouteLog.logger.info(line, "service-principal learner access");
  return true;
}
