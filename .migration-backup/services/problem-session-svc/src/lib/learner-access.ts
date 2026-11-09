/**
 * Per-learner ownership scope check for problem-session-svc routes.
 *
 * Routes that take a learnerId, tenantId, or sessionId from untrusted
 * input MUST verify the caller is authorized to act for that learner
 * before reading or mutating the session ledger. Without this guard,
 * any authenticated user could fabricate sessions attributed to another
 * family's child or read another learner's recent session history.
 *
 * Mirrors homework-svc/lib/learner-access.ts (ADR 0011 — same-tenant
 * membership is never a relationship). Authorized callers:
 *   - a verified internal service (x-service-token resolved by the
 *     enterprise auth hook, which sets `serviceName`); a delegated tenant
 *     scope, when present, must be the learner's tenant
 *   - the learner (learners.userId) and the parent of record,
 *     tenant-matched
 *   - every other relationship through the canonical resolver
 *     (`resolveLearnerAccess`): co-parent seats, ACCEPTED caregiver /
 *     teacher / therapist grants and links, caseload assignments, scoped
 *     school admins, and district / platform admins with an explicit
 *     `x-support-reason`
 *
 * A missing learner and an unauthorized caller get the same 403 body so the
 * response is not an existence oracle.
 */
import type { FastifyRequest, FastifyReply } from "fastify";
import { eq, or } from "drizzle-orm";
import { learners, resolveLearnerAccess } from "@aivo/db";

export interface LearnerOwnership {
  learnerId: string;
  tenantId: string;
}

export interface Claims {
  sub?: string;
  role?: string;
  tenantId?: string;
  /** Set only when the enterprise hook verified an x-service-token. */
  serviceName?: string;
}

interface LearnerRow {
  id: string;
  userId: string;
  parentId: string;
  tenantId: string;
}

export function readClaims(request: FastifyRequest): Claims {
  const ctx = request.enterpriseContext;
  if (ctx) {
    return {
      sub: ctx.actorId,
      role: ctx.actorRole ?? ctx.tenant?.role,
      tenantId: ctx.tenant?.tenantId,
      serviceName: ctx.actorRole === "service" && ctx.serviceName ? ctx.serviceName : undefined,
    };
  }
  // Fallback for tests / routes that still set req.auth or req.user
  // explicitly. Never a service identity: that only comes from the verified
  // token path above.
  const fallback = (request as any).auth ?? (request as any).user ?? {};
  return {
    sub: typeof fallback.sub === "string" ? fallback.sub : undefined,
    role: typeof fallback.role === "string" ? fallback.role : undefined,
    tenantId: typeof fallback.tenantId === "string" ? fallback.tenantId : undefined,
  };
}

function supportReasonFrom(request: FastifyRequest): string | undefined {
  const header = request.headers["x-support-reason"];
  const value = Array.isArray(header) ? header[0] : header;
  return typeof value === "string" && value.trim().length > 0 ? value.trim() : undefined;
}

function forbidden(reply: FastifyReply): null {
  reply.code(403).send({ error: "Forbidden" });
  return null;
}

const LEARNER_COLUMNS = {
  id: learners.id,
  userId: learners.userId,
  parentId: learners.parentId,
  tenantId: learners.tenantId,
};

export async function requireLearnerAccess(
  db: any | null | undefined,
  request: FastifyRequest,
  reply: FastifyReply,
  rawLearnerId: string | undefined | null,
): Promise<LearnerOwnership | null> {
  if (!rawLearnerId || typeof rawLearnerId !== "string") {
    reply.code(400).send({ error: "learnerId required" });
    return null;
  }
  const claims = readClaims(request);
  if (!claims.sub) {
    reply.code(401).send({ error: "Authentication required" });
    return null;
  }
  // No DB → we cannot enforce tenant scoping. Tests and in-memory dev get a
  // 503 so the problem-session flow does not silently drop the scope check.
  if (!db) {
    reply.code(503).send({ error: "Learner ownership lookup unavailable" });
    return null;
  }
  const [learner] = await db
    .select(LEARNER_COLUMNS)
    .from(learners)
    .where(or(eq(learners.id, rawLearnerId), eq(learners.userId, rawLearnerId)))
    .limit(1);
  if (!learner) return forbidden(reply);
  if (await isAllowed(db, request, claims, learner)) {
    return { learnerId: learner.id, tenantId: learner.tenantId };
  }
  return forbidden(reply);
}

/**
 * Scope check for routes addressed by problemSessionId (not learnerId).
 * Loads the session, then applies the same caller ↔ learner ownership
 * predicate so callers from another tenant cannot mutate a session that
 * does not belong to them.
 */
export async function requireSessionAccess(
  db: any | null | undefined,
  request: FastifyRequest,
  reply: FastifyReply,
  session: { tenantId: string; learnerId: string } | null | undefined,
): Promise<LearnerOwnership | null> {
  if (!session) {
    reply.code(404).send({ error: "Not found" });
    return null;
  }
  const claims = readClaims(request);
  if (!claims.sub) {
    reply.code(401).send({ error: "Authentication required" });
    return null;
  }
  if (!db) {
    reply.code(503).send({ error: "Learner ownership lookup unavailable" });
    return null;
  }
  const [learner] = await db
    .select(LEARNER_COLUMNS)
    .from(learners)
    .where(eq(learners.id, session.learnerId))
    .limit(1);
  // A session pointing at a learner the directory no longer knows about
  // answers exactly like an unauthorized caller.
  if (!learner) return forbidden(reply);
  if (await isAllowed(db, request, claims, learner)) {
    return { learnerId: learner.id, tenantId: learner.tenantId };
  }
  return forbidden(reply);
}

async function isAllowed(
  db: any,
  request: FastifyRequest,
  claims: Claims,
  learner: LearnerRow,
): Promise<boolean> {
  if (claims.serviceName) {
    return !claims.tenantId || claims.tenantId === learner.tenantId;
  }
  const role = String(claims.role || "").toLowerCase();
  if (role === "service") return false;
  const sameTenant = !!claims.tenantId && claims.tenantId === learner.tenantId;
  // Cross-tenant is denied before any relationship query (the resolver's own
  // first rule); only platform support access spans tenants.
  if (!sameTenant && role !== "platform_admin") return false;
  if (sameTenant && (claims.sub === learner.userId || claims.sub === learner.parentId)) return true;
  const decision = await resolveLearnerAccess(db, {
    actorId: claims.sub!,
    actorRole: role || undefined,
    actorTenantId: claims.tenantId,
    learnerId: learner.id,
    supportReason: supportReasonFrom(request),
  });
  return decision.allow;
}
