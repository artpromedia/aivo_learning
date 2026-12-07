/**
 * DV11 (TM8): a learner aged 14 or over reads their own transition plan in
 * plain terms: their postsecondary goals, the services that support them,
 * their courses of study and their own recorded words. Assessments, agency
 * invitations and notices stay with the team and family. Under 14, with no
 * date of birth, or with no active plan, the answer says so; nothing is
 * filled in. FORCE RLS on the sped tables: reads run in `withTenantContext`.
 */
import type { FastifyInstance } from "fastify";
import { getOwnTransitionPlanSchema } from "./schemas.js";
import { learners, spedIepPlans, spedTransitionPlans, withTenantContext } from "@aivo/db";
import { and, desc, eq, isNotNull } from "drizzle-orm";
import { authenticateRequest } from "../auth.js";

export const TRANSITION_READ_MIN_AGE = 14;

export function ageOn(dateOfBirth: string, today: Date): number {
  const [y, m, d] = dateOfBirth.split("-").map(Number);
  let age = today.getUTCFullYear() - y!;
  if (today.getUTCMonth() + 1 < m! || (today.getUTCMonth() + 1 === m! && today.getUTCDate() < d!)) age -= 1;
  return age;
}

export async function registerLearnerTransitionRoutes(app: FastifyInstance) {
  const db = (app as unknown as { db: any }).db;

  app.get("/api/family/learner/me/transition-plan", { schema: getOwnTransitionPlanSchema }, async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;
    if (String(claims.role).toUpperCase() !== "LEARNER" || !claims.tenantId) return reply.code(403).send({ error: "Learner access required" });
    const [learner] = await db
      .select({ id: learners.id, tenantId: learners.tenantId, dateOfBirth: learners.dateOfBirth })
      .from(learners)
      .where(and(eq(learners.userId, claims.sub), eq(learners.tenantId, claims.tenantId)))
      .limit(1);
    if (!learner) return reply.code(404).send({ error: "learner_not_found" });
    if (!learner.dateOfBirth) return reply.code(404).send({ error: "not_available", reason: "age_unknown" });
    if (ageOn(learner.dateOfBirth, new Date()) < TRANSITION_READ_MIN_AGE) return reply.code(404).send({ error: "not_available", reason: "under_14" });
    const plan = await withTenantContext(db, learner.tenantId, async (tx: any) => {
      const [head] = await tx
        .select({ activeVersionId: spedIepPlans.activeVersionId })
        .from(spedIepPlans)
        .where(and(eq(spedIepPlans.tenantId, learner.tenantId), eq(spedIepPlans.learnerId, learner.id), isNotNull(spedIepPlans.activeVersionId)))
        .orderBy(desc(spedIepPlans.updatedAt))
        .limit(1);
      if (!head?.activeVersionId) return null;
      const [row] = await tx
        .select({
          postsecondaryGoals: spedTransitionPlans.postsecondaryGoals,
          transitionServices: spedTransitionPlans.transitionServices,
          coursesOfStudy: spedTransitionPlans.coursesOfStudy,
          learnerVoiceText: spedTransitionPlans.learnerVoiceText,
        })
        .from(spedTransitionPlans)
        .where(and(eq(spedTransitionPlans.tenantId, learner.tenantId), eq(spedTransitionPlans.versionId, head.activeVersionId)))
        .limit(1);
      return row ?? null;
    });
    if (!plan) return reply.code(404).send({ error: "not_available", reason: "no_transition_plan" });
    reply.header("cache-control", "private, no-store");
    return {
      myGoals: (plan.postsecondaryGoals as Array<{ area?: string; goal?: string }>).map((g) => ({ area: g.area ?? null, goal: g.goal ?? "" })),
      supports: (plan.transitionServices as Array<{ service?: string; timeline?: string }>).map((s) => ({ service: s.service ?? "", timeline: s.timeline ?? null })),
      courses: plan.coursesOfStudy,
      myWords: plan.learnerVoiceText ?? null,
    };
  });
}
