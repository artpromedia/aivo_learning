/**
 * Per-learner relationship check for every engagement-svc route that takes a
 * learnerId from params or body (XP, streaks, badges, currency, shop, quests,
 * challenges, SEL check-ins, breaks, siblings, lesson plans, events).
 *
 * Decided by the canonical `resolveLearnerAccess` (@aivo/db, ADR 0011):
 *   - the learner themselves (learners.userId, or a LEARNER token in the
 *     learner's tenant presenting the learners-row id as sub or as the
 *     verified learnerId claim — the web PIN session)
 *   - a guardian (learners.parentId or an ACCEPTED/ACTIVE learner_parents seat)
 *   - an ACCEPTED caregiver / teacher / therapist grant or legacy link, or an
 *     active therapist caseload
 *   - a school admin / SPED lead assigned to the learner's school
 *   - a district/sponsor admin with an `x-support-reason` (read only, audited)
 *   - PLATFORM_ADMIN (and the SERVICE principal) — platform scope
 * Same-tenant membership alone is never a relationship; cross-tenant is
 * always denied.
 *
 * Every denial — unknown learner, other tenant, no relationship, a
 * relationship the route does not admit — is the same 404
 * `{ error: "not_found" }`, so the route is not an existence oracle.
 *
 * Returns the canonical learners.id + tenant on success; sends the response
 * and returns null on denial. Callers must `return` immediately on null.
 */
import type { FastifyReply } from "fastify";
import { eq, or } from "drizzle-orm";
import { learners, resolveLearnerAccess, type LearnerRelationship } from "@aivo/db";
import type { AuthUser } from "../auth.js";
import { emitEngagementAudit } from "./audit.js";

export type LearnerAccessAction = "read" | "write";

export type LearnerAccessVia = LearnerRelationship | "platform_admin";

export interface LearnerOwnership {
  learnerId: string;
  tenantId: string;
  /** Highest-authority relationship the caller holds with the learner. */
  relationship: LearnerAccessVia;
  /** The caller is the learner (claims.sub === learners.userId, or a learner
   *  session presenting the learners-row id — isLearnerSessionSelf). */
  isSelf: boolean;
}

export interface LearnerAccessOptions {
  action: LearnerAccessAction;
  /**
   * Narrow the relationships this route admits (PLATFORM_ADMIN and SERVICE
   * always pass). Omitted: every relationship the action allows.
   */
  relationships?: readonly LearnerRelationship[];
}

/** Admin drilldown (support-reason based) is read-only. */
const WRITE_RELATIONSHIPS: readonly LearnerRelationship[] = [
  "self",
  "guardian",
  "caregiver",
  "teacher",
  "therapist",
  "case_manager",
];

const ADMIN_DRILLDOWN: readonly LearnerRelationship[] = ["district_admin", "sponsor_admin"];

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const LEARNER_NOT_FOUND_BODY = Object.freeze({ error: "not_found" });

function supportReasonFrom(reply: FastifyReply): string | undefined {
  const header = reply.request?.headers?.["x-support-reason"];
  const value = Array.isArray(header) ? header[0] : header;
  if (typeof value !== "string" || value.trim().length === 0) return undefined;
  return value.trim().slice(0, 500);
}

/**
 * The learner themself presenting the learners-ROW id. A web PIN session
 * (apps/web signInLearner) is minted `sub` = learners.id with no learnerId
 * claim; identity-svc learner tokens carry `sub` = users.id (the resolver's
 * own "self") and the row id in the verified `learnerId` claim. Only a
 * LEARNER token, only in the learner's tenant, only for that learner's row.
 */
function isLearnerSessionSelf(
  claims: AuthUser,
  role: string,
  learner: { id: string; tenantId: string },
): boolean {
  if (role !== "LEARNER") return false;
  if (!claims.tenantId || claims.tenantId !== learner.tenantId) return false;
  return claims.sub === learner.id || (typeof claims.learnerId === "string" && claims.learnerId === learner.id);
}

export async function requireLearnerAccess(
  db: ReturnType<typeof import("@aivo/db").createDb>,
  reply: FastifyReply,
  claims: AuthUser,
  rawLearnerId: string | undefined | null,
  options: LearnerAccessOptions,
): Promise<LearnerOwnership | null> {
  if (!rawLearnerId || typeof rawLearnerId !== "string") {
    reply.status(400).send({ error: "learnerId required" });
    return null;
  }
  const denied = () => {
    reply.status(404).send(LEARNER_NOT_FOUND_BODY);
    return null;
  };
  if (!UUID_RE.test(rawLearnerId)) return denied();

  // Accept learners.id or learners.userId — the frontend often passes user.id
  // because the auth provider does not expose learners.id.
  const [learner] = await db
    .select({ id: learners.id, userId: learners.userId, tenantId: learners.tenantId })
    .from(learners)
    .where(or(eq(learners.id, rawLearnerId), eq(learners.userId, rawLearnerId)))
    .limit(1);
  if (!learner) return denied();

  const role = String(claims.role || "").toUpperCase();
  const sessionSelf = isLearnerSessionSelf(claims, role, learner);
  const isSelf = claims.sub === learner.userId || sessionSelf;
  if (role === "PLATFORM_ADMIN" || role === "SERVICE") {
    return {
      learnerId: learner.id,
      tenantId: learner.tenantId,
      relationship: "platform_admin",
      isSelf,
    };
  }

  if (sessionSelf) {
    const admitted = options.relationships ?? null;
    if (admitted !== null && !admitted.includes("self")) return denied();
    return { learnerId: learner.id, tenantId: learner.tenantId, relationship: "self", isSelf: true };
  }

  const supportReason = supportReasonFrom(reply);
  const decision = await resolveLearnerAccess(db, {
    actorId: claims.sub,
    // JWT roles are UPPERCASE; the resolver matches lowercase role strings.
    actorRole: role ? role.toLowerCase() : undefined,
    actorTenantId: claims.tenantId,
    learnerId: learner.id,
    supportReason,
  });
  if (!decision.allow || !decision.relationship) return denied();

  const admitted = options.relationships ?? null;
  const usable = decision.relationships.filter(
    (r) =>
      (options.action === "read" || WRITE_RELATIONSHIPS.includes(r)) &&
      (admitted === null || admitted.includes(r)),
  );
  if (usable.length === 0) return denied();

  const relationship = usable.includes(decision.relationship) ? decision.relationship : usable[0];
  if (ADMIN_DRILLDOWN.includes(relationship) && reply.request) {
    await emitEngagementAudit({
      db,
      request: reply.request,
      eventType: "ENGAGEMENT_SUPPORT_ACCESS_READ",
      tenantId: learner.tenantId,
      learnerId: learner.id,
      actor: { sub: claims.sub, role: claims.role },
      resourceType: "learner_scope",
      details: { route: reply.request.routeOptions?.url ?? null, relationship, supportReason },
    });
  }

  return { learnerId: learner.id, tenantId: learner.tenantId, relationship, isSelf };
}
