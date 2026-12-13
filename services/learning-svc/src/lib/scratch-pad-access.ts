/**
 * Per-learner ownership scope for scratch pad routes.
 *
 * Scratch pad artifacts are sensitive learner work, so access follows the
 * canonical learner relationship resolver rather than tenant membership.
 */
import type { FastifyRequest, FastifyReply } from "fastify";
import { eq, or } from "drizzle-orm";
import {
  learners,
  resolveLearnerAccess,
  type LearnerRelationship,
} from "@aivo/db";
import { emitLessonAudit } from "./audit.js";
import { learnersInCallerClasses } from "../services/classroom/authority.js";

const SUPPORT_ACTOR_ROLES = new Set([
  "school_admin",
  "sped_lead",
  "district_admin",
  "sponsor_admin",
  "nonprofit_admin",
  "foundation_admin",
  "platform_admin",
  "platform_support",
]);

const SUPPORT_RELATIONSHIPS = new Set<LearnerRelationship>([
  "school_admin",
  "sped_lead",
  "district_admin",
  "sponsor_admin",
  "platform_support",
]);

const SCRATCH_PAD_RELATIONSHIP: Partial<Record<LearnerRelationship, ScratchPadRelationship>> = {
  self: "learner",
  guardian: "parent",
  caregiver: "caregiver",
  teacher: "teacher",
  therapist: "therapist",
  case_manager: "staff",
  school_admin: "admin",
  sped_lead: "admin",
  district_admin: "admin",
  sponsor_admin: "admin",
  platform_support: "admin",
  service: "service",
};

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
  supportReason?: string;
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
      schoolId: learners.schoolId,
      districtId: learners.districtId,
      districtReleasedAt: learners.districtReleasedAt,
    })
    .from(learners)
    .where(or(eq(learners.id, rawLearnerId), eq(learners.userId, rawLearnerId)))
    .limit(1);
  if (!learner) {
    reply.code(404).send({ error: "learner_not_found" });
    return null;
  }
  const role = String(claims.role || "").toLowerCase();
  const supportReasonHeader = request.headers["x-support-reason"];
  const supportReason = Array.isArray(supportReasonHeader)
    ? supportReasonHeader[0]?.trim()
    : supportReasonHeader?.trim();
  let relationship: ScratchPadRelationship | undefined;

  if (role === "service") {
    relationship = "service";
  } else if (claims.sub === learner.userId || claims.sub === learner.id) {
    relationship = "learner";
  } else {
    const decision = await resolveLearnerAccess(db, {
      actorId: claims.sub,
      actorRole: role || undefined,
      actorTenantId: claims.tenantId,
      learnerId: learner.id,
      supportReason: supportReason || undefined,
    });

    if (
      (SUPPORT_ACTOR_ROLES.has(role) ||
        (decision.relationship && SUPPORT_RELATIONSHIPS.has(decision.relationship))) &&
      !supportReason
    ) {
      reply.code(403).send({ error: "support_reason_required" });
      return null;
    }

    if (
      !decision.allow &&
      decision.reason === "no_active_relationship" &&
      decision.learner &&
      role === "teacher"
    ) {
      const viaClass = await learnersInCallerClasses(
        db,
        {
          sub: claims.sub,
          role: role.toUpperCase(),
          tenantId: claims.tenantId ?? null,
          isService: false,
          serviceName: null,
        },
        [learner.id],
      ).catch(() => new Set<string>());
      if (viaClass.has(learner.id)) relationship = "teacher";
    }

    if (!relationship && decision.allow && decision.relationship) {
      relationship = SCRATCH_PAD_RELATIONSHIP[decision.relationship];
    }

    if (!relationship) {
      reply.code(403).send({ error: "Forbidden" });
      return null;
    }

    if (SUPPORT_RELATIONSHIPS.has(decision.relationship!)) {
      await emitLessonAudit({
        db,
        request,
        eventType: "LEARNER_SUPPORT_ACCESS",
        tenantId: learner.tenantId,
        learnerId: learner.id,
        resourceType: "learner_scope",
        resourceId: learner.id,
        details: {
          route: request.url,
          method: request.method,
          action: "scratch_pad_access",
          supportReason,
          relationship: decision.relationship,
        },
      });
    }
  }
  return {
    learnerId: learner.id,
    tenantId: learner.tenantId,
    actorId: claims.sub,
    actorRole: role || "unknown",
    relationship,
    ...(supportReason ? { supportReason } : {}),
  };
}

/** True when the actor may leave feedback / review artifacts (adults only). */
export function isReviewer(access: ScratchPadAccess): boolean {
  return access.relationship !== "learner";
}
