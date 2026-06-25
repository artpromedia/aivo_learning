/**
 * Per-learner ownership scope check for engagement-svc routes.
 *
 * The XP / streak / quest / challenge ledgers all key off a learnerId
 * lifted from request body or params. Without this guard, any
 * authenticated user could read or mutate another learner's economy
 * state. Routes that take a learnerId from untrusted input MUST call
 * `verifyLearnerAccess` before reading or writing the ledger.
 *
 * Authorized callers:
 *   - the learner themselves (claims.sub === learners.userId)
 *   - the learner's parent of record (learners.parentId === claims.sub)
 *   - admin / service callers in the learner's tenant (TEACHER,
 *     CAREGIVER, THERAPIST, DISTRICT_ADMIN, SPED_LEAD), or PLATFORM_ADMIN
 *
 * Returns the canonical `learners.id` on success; sends 403/404 and
 * returns null on denial. Callers should `return` immediately when null.
 */
import type { FastifyReply } from "fastify";
import { eq, or } from "drizzle-orm";
import { learners } from "@aivo/db";
import type { AuthUser } from "../auth.js";

const TENANT_SCOPED_ROLES = new Set([
  "TEACHER",
  "CAREGIVER",
  "THERAPIST",
  "DISTRICT_ADMIN",
  "SPED_LEAD",
  "ADMIN",
  "teacher",
  "caregiver",
  "therapist",
  "district_admin",
  "sped_lead",
  "admin",
]);

export interface LearnerOwnership {
  learnerId: string;
  tenantId: string;
}

export async function requireLearnerAccess(
  db: ReturnType<typeof import("@aivo/db").createDb>,
  reply: FastifyReply,
  claims: AuthUser,
  rawLearnerId: string | undefined | null,
): Promise<LearnerOwnership | null> {
  if (!rawLearnerId || typeof rawLearnerId !== "string") {
    reply.status(400).send({ error: "learnerId required" });
    return null;
  }
  // Resolve either learners.id or learners.userId — the frontend often passes
  // user.id directly because the auth provider does not expose learners.id.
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
    reply.status(404).send({ error: "learner_not_found" });
    return null;
  }
  if (isAllowed(claims, learner)) {
    return { learnerId: learner.id, tenantId: learner.tenantId };
  }
  reply.status(403).send({ error: "Forbidden" });
  return null;
}

function isAllowed(
  claims: AuthUser,
  learner: { userId: string; parentId: string; tenantId: string },
): boolean {
  const role = String(claims.role || "").toUpperCase();
  if (role === "PLATFORM_ADMIN" || role === "SERVICE") return true;
  if (claims.sub === learner.userId) return true;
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
