/**
 * Per-learner ownership scope check for homework-svc routes.
 *
 * Routes that take a learnerId or sessionId from untrusted input MUST
 * verify the caller is authorized to act for that learner before
 * touching the homework state. Without this guard, any authenticated
 * user could start sessions, drive OCR pipelines, or read recent
 * sessions for another family's child.
 *
 * Authorized callers (mirrors engagement-svc/learner-access):
 *   - the learner themselves (sub === learners.userId)
 *   - the learner's parent of record (learners.parentId === sub)
 *   - tenant-scoped roles in the learner's tenant (TEACHER, CAREGIVER,
 *     THERAPIST, DISTRICT_ADMIN, SPED_LEAD), or PLATFORM_ADMIN
 */
import type { FastifyRequest, FastifyReply } from "fastify";
import { eq, or } from "drizzle-orm";
import { learners } from "@aivo/db";

const TENANT_SCOPED_ROLES = new Set([
  "teacher",
  "caregiver",
  "therapist",
  "district_admin",
  "sped_lead",
  "admin",
  "school_admin",
  "TEACHER",
  "CAREGIVER",
  "THERAPIST",
  "DISTRICT_ADMIN",
  "SPED_LEAD",
  "ADMIN",
]);

export interface LearnerOwnership {
  learnerId: string;
  tenantId: string;
}

export interface Claims {
  sub?: string;
  role?: string;
  tenantId?: string;
}

export function readClaims(request: FastifyRequest): Claims {
  const ctx = request.enterpriseContext;
  if (ctx) {
    return {
      sub: ctx.actorId,
      role: ctx.actorRole ?? ctx.tenant?.role,
      tenantId: ctx.tenant?.tenantId,
    };
  }
  // Fallback for routes that still set req.auth/user explicitly.
  const fallback = (request as any).auth ?? (request as any).user ?? {};
  return {
    sub: typeof fallback.sub === "string" ? fallback.sub : undefined,
    role: typeof fallback.role === "string" ? fallback.role : undefined,
    tenantId: typeof fallback.tenantId === "string" ? fallback.tenantId : undefined,
  };
}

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
  // 503 so the homework flow does not silently drop the scope check.
  if (!db) {
    reply.code(503).send({ error: "Learner ownership lookup unavailable" });
    return null;
  }
  const [learner] = await db
    .select({
      id: learners.id,
      userId: learners.userId,
      parentId: learners.parentId,
      tenantId: learners.tenantId,
    })
    .from(learners)
    .where(or(eq(learners.id, rawLearnerId), eq(learners.userId, rawLearnerId)))
    .limit(1);
  if (!learner) {
    reply.code(404).send({ error: "learner_not_found" });
    return null;
  }
  if (isAllowed(claims, learner)) {
    return { learnerId: learner.id, tenantId: learner.tenantId };
  }
  reply.code(403).send({ error: "Forbidden" });
  return null;
}

function isAllowed(
  claims: Claims,
  learner: { id: string; userId: string; parentId: string; tenantId: string },
): boolean {
  const role = String(claims.role || "").toLowerCase();
  if (role === "platform_admin" || role === "service") return true;
  // Learner device sessions mint sub = learners.id (profile id); account-backed
  // learners carry learners.userId. Accept either — see the scratch-pad 403
  // incident (learning-svc scratch-pad-access.ts) for the failure mode.
  if (claims.sub === learner.userId || claims.sub === learner.id) return true;
  if (claims.sub === learner.parentId) return true;
  if (
    claims.tenantId &&
    learner.tenantId &&
    claims.tenantId === learner.tenantId &&
    TENANT_SCOPED_ROLES.has(claims.role || "")
  ) {
    return true;
  }
  return false;
}
