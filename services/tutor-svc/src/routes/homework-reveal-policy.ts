/**
 * LJ-D3 (HW-03): the adult setting that turns the worked-solution reveal on
 * for one learner. Off by default (lib/homework-reveal-policy.ts).
 *
 *   GET /api/tutors/homework/learner/:learnerId/reveal-policy
 *   PUT /api/tutors/homework/learner/:learnerId/reveal-policy  { enabled }
 *
 * Only the learner's parent (the owning parent account) or a teacher with a
 * live link to the learner may read or set it. A learner token never can,
 * and neither can an admin drilldown: the decision is the family's or the
 * teacher's. A learner reads only whether it is on, through
 * GET /api/tutors/homework/capabilities. Every change is audited.
 *
 * Registered by registerHomeworkRoutes (./homework.ts).
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { eq } from "drizzle-orm";
import { learners, resolveTeacherLink } from "@aivo/db";
import type { JWTPayload } from "@aivo/security";
import { emitTutorAudit } from "../lib/audit.js";
import type { HomeworkRevealPolicySetter } from "../lib/homework-contracts.js";
import { homeworkRevealPolicyView, loadHomeworkRevealPolicy, writeHomeworkRevealPolicy } from "../lib/homework-reveal-policy.js";
import { solutionRevealRequirement } from "../lib/homework-solution-reveal.js";
import { getTutorsHomeworkRevealPolicySchema, putTutorsHomeworkRevealPolicySchema } from "./schemas.js";

export interface HomeworkRevealPolicyRouteDeps {
  extractAuth(request: FastifyRequest): Promise<JWTPayload | null>;
}

type AdultDecision =
  | { allow: true; role: HomeworkRevealPolicySetter; tenantId: string | null }
  | { allow: false; status: 403 | 404; code: string };

/** The parent or a linked teacher, and nobody else (never the learner, never an admin). */
export async function authorizeRevealPolicyAdult(db: any, learnerId: string, authUser: JWTPayload): Promise<AdultDecision> {
  const role = String(authUser.role ?? "").toUpperCase();
  if (authUser.sub === learnerId || authUser.learnerId === learnerId || role === "LEARNER") {
    return { allow: false, status: 403, code: "reveal_policy_adult_only" };
  }
  const [learner] = await db
    .select({ parentId: learners.parentId, tenantId: learners.tenantId, userId: learners.userId })
    .from(learners)
    .where(eq(learners.id, learnerId));
  if (!learner) return { allow: false, status: 404, code: "learner_not_found" };
  if (learner.userId && learner.userId === authUser.sub) return { allow: false, status: 403, code: "reveal_policy_adult_only" };
  if (role === "TEACHER") {
    try {
      const link = await resolveTeacherLink(db, { sub: authUser.sub, tenantId: String(authUser.tenantId ?? "") }, learnerId);
      return link.allow ? { allow: true, role: "teacher", tenantId: learner.tenantId ?? null } : { allow: false, status: 403, code: "reveal_policy_adult_only" };
    } catch {
      return { allow: false, status: 403, code: "reveal_policy_adult_only" };
    }
  }
  if (role === "PARENT" && learner.parentId && learner.parentId === authUser.sub) {
    return { allow: true, role: "parent", tenantId: learner.tenantId ?? null };
  }
  return { allow: false, status: 403, code: "reveal_policy_adult_only" };
}

const refused = (reply: FastifyReply, decision: Extract<AdultDecision, { allow: false }>) =>
  reply.code(decision.status).send({
    error: decision.status === 404 ? "Learner not found" : "Only the learner's parent or teacher can change this setting",
    code: decision.code,
  });

export function registerHomeworkRevealPolicyRoutes(app: FastifyInstance, db: any, deps: HomeworkRevealPolicyRouteDeps) {
  app.get("/api/tutors/homework/learner/:learnerId/reveal-policy", { schema: getTutorsHomeworkRevealPolicySchema }, async (request, reply) => {
    const authUser = await deps.extractAuth(request);
    if (!authUser) return reply.code(401).send({ error: "Authentication required" });
    const { learnerId } = request.params as { learnerId: string };
    const decision = await authorizeRevealPolicyAdult(db, learnerId, authUser);
    if (!decision.allow) return refused(reply as FastifyReply, decision);
    const policy = await loadHomeworkRevealPolicy(db, { learnerId, tenantId: decision.tenantId });
    return { learnerId, revealPolicy: homeworkRevealPolicyView(policy, solutionRevealRequirement()) };
  });

  app.put("/api/tutors/homework/learner/:learnerId/reveal-policy", { schema: putTutorsHomeworkRevealPolicySchema }, async (request, reply) => {
    const authUser = await deps.extractAuth(request);
    if (!authUser) return reply.code(401).send({ error: "Authentication required" });
    const { learnerId } = request.params as { learnerId: string };
    const { enabled } = (request.body ?? {}) as { enabled?: unknown };
    if (typeof enabled !== "boolean") return reply.code(400).send({ error: "enabled must be true or false", code: "invalid_reveal_policy" });
    const decision = await authorizeRevealPolicyAdult(db, learnerId, authUser);
    if (!decision.allow) return refused(reply as FastifyReply, decision);
    if (!decision.tenantId) return reply.code(404).send({ error: "Learner not found", code: "learner_not_found" });
    const written = await writeHomeworkRevealPolicy(db, {
      learnerId,
      tenantId: decision.tenantId,
      enabled,
      setByUserId: authUser.sub,
      setByRole: decision.role,
    });
    if (!written.ok) {
      return reply.code(503).send({
        error: "This setting can't be saved yet. Worked solutions stay off.",
        code: "reveal_policy_storage_unavailable",
        retryable: true,
      });
    }
    await emitTutorAudit({
      db,
      request,
      eventType: "TUTOR_HOMEWORK_REVEAL_POLICY_CHANGED",
      tenantId: decision.tenantId,
      learnerId,
      sessionId: null,
      details: { enabled, setByRole: decision.role },
    });
    return { learnerId, revealPolicy: homeworkRevealPolicyView(written.policy, solutionRevealRequirement()) };
  });
}
