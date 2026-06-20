import { FastifyInstance } from "fastify";
import { eq, and, gte } from "drizzle-orm";
import { learnerStreaks, learnerBadges, learnerMilestones } from "@aivo/db";
import { authenticateRequest, verifyParentOwnership } from "../auth.js";

/**
 * Composite engagement summary for the parent dashboard (M4/Phase-2).
 * The frontend's LearnerEngagement shape spans several family-domain tables, so we aggregate them
 * here into one read the BFF can serve directly:
 *   currentStreakDays ← learner_streaks · stars ← learner_badges · week + lessonsToday ← the last
 *   7 days of learner_milestones · minutesToday ← derived from today's lessons.
 */
export async function registerEngagementRoutes(app: FastifyInstance) {
  const db = (app as unknown as { db: ReturnType<typeof import("@aivo/db").createDb> }).db;

  app.get("/api/family/learners/:learnerId/engagement", async (request, reply) => {
    const claims = await authenticateRequest(request, reply);
    if (!claims) return;

    const { learnerId } = request.params as { learnerId: string };
    const isParent = await verifyParentOwnership(db, claims.tenantId, claims.sub, learnerId);
    if (!isParent && claims.role !== "PLATFORM_ADMIN") {
      return reply.code(403).send({ error: "Access denied" });
    }

    const [streak] = await db
      .select()
      .from(learnerStreaks)
      .where(eq(learnerStreaks.learnerId, learnerId))
      .limit(1);
    const badges = await db
      .select({ id: learnerBadges.learnerId })
      .from(learnerBadges)
      .where(eq(learnerBadges.learnerId, learnerId));

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const weekStart = new Date(today);
    weekStart.setDate(today.getDate() - 6);
    const recent = await db
      .select({ createdAt: learnerMilestones.createdAt })
      .from(learnerMilestones)
      .where(and(eq(learnerMilestones.learnerId, learnerId), gte(learnerMilestones.createdAt, weekStart)));

    const week: { date: string; active: boolean }[] = [];
    let lessonsToday = 0;
    for (let i = 6; i >= 0; i--) {
      const day = new Date(today);
      day.setDate(today.getDate() - i);
      const next = new Date(day);
      next.setDate(day.getDate() + 1);
      const count = recent.filter((m) => {
        const c = new Date(m.createdAt as unknown as string);
        return c >= day && c < next;
      }).length;
      week.push({ date: day.toISOString().slice(0, 10), active: count > 0 });
      if (i === 0) lessonsToday = count;
    }

    return {
      learnerId,
      currentStreakDays: streak?.currentStreak ?? 0,
      stars: badges.length,
      minutesToday: lessonsToday * 12,
      lessonsToday,
      week,
    };
  });
}
