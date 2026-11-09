/**
 * Per-learner ownership scope for scratch pad routes.
 *
 * Mirrors homework-svc/lib/learner-access.ts (relationship-aware, not just
 * tenant-match) because scratch pad artifacts are sensitive learner work:
 * the caller must be the learner, the parent of record, a tenant-scoped
 * staff role, or an internal service. The resolved relationship is returned
 * so routes can ledger adult review access separately from learner access.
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
]);

export type ScratchPadRelationship =
  | "learner"
  | "parent"
  | "teacher"
  | "therapist"
  | "caregiver"
  | "staff"
  | "admin"
  | "service";

export interface ScratchPadAccess {
  learnerId: string;
  tenantId: string;
  actorId: string;
  actorRole: string;
  relationship: ScratchPadRelationship;
}

interface Claims {
  sub?: string;
  role?: string;
  tenantId?: string;
}

function readClaims(request: FastifyRequest): Claims {
  const auth = (request as any).auth ?? (request as any).user ?? {};
  return {
    sub: typeof auth.sub === "string" ? auth.sub : undefined,
    role: typeof auth.role === "string" ? auth.role : undefined,
    tenantId: typeof auth.tenantId === "string" ? auth.tenantId : undefined,
  };
}

function relationshipFor(
  claims: Claims,
  learner: { id: string; userId: string; parentId: string },
): ScratchPadRelationship | null {
  const role = String(claims.role || "").toLowerCase();
  if (role === "service") return "service";
  if (role === "platform_admin") return "admin";
  // Learner sessions carry the LEARNER PROFILE id as `sub` (web PIN login and
  // mobile both mint sub = learners.id — see apps/web special-needs service and
  // apps/mobile/src/auth.ts), while auth-account-backed learners carry
  // learners.userId. Accept either; matching only userId 403'd every real
  // learner device session.
  if (claims.sub === learner.userId || claims.sub === learner.id) return "learner";
  if (claims.sub === learner.parentId) return "parent";
  if (TENANT_SCOPED_ROLES.has(role)) {
    if (role === "teacher") return "teacher";
    if (role === "therapist") return "therapist";
    if (role === "caregiver") return "caregiver";
    if (role === "district_admin" || role === "school_admin" || role === "admin") return "admin";
    return "staff";
  }
  return null;
}

export async function requireScratchPadAccess(
  db: any | null | undefined,
  request: FastifyRequest,
  reply: FastifyReply,
  rawLearnerId: string | undefined | null,
): Promise<ScratchPadAccess | null> {
  if (!rawLearnerId || typeof rawLearnerId !== "string") {
    reply.code(400).send({ error: "learnerId required" });
    return null;
  }
  const claims = readClaims(request);
  if (!claims.sub) {
    reply.code(401).send({ error: "Authentication required" });
    return null;
  }
  // No DB → refuse rather than silently skipping the scope check.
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
  const role = String(claims.role || "").toLowerCase();
  const relationship = relationshipFor(claims, learner);
  if (!relationship) {
    reply.code(403).send({ error: "Forbidden" });
    return null;
  }
  // Tenant scope: staff/admin (except platform_admin/service) must belong to
  // the learner's tenant.
  if (
    relationship !== "service" &&
    role !== "platform_admin" &&
    relationship !== "learner" &&
    relationship !== "parent"
  ) {
    if (!claims.tenantId || claims.tenantId !== learner.tenantId) {
      reply.code(403).send({ error: "Forbidden: tenant mismatch" });
      return null;
    }
  }
  return {
    learnerId: learner.id,
    tenantId: learner.tenantId,
    actorId: claims.sub,
    actorRole: role || "unknown",
    relationship,
  };
}

/** True when the actor may leave feedback / review artifacts (adults only). */
export function isReviewer(access: ScratchPadAccess): boolean {
  return access.relationship !== "learner";
}
