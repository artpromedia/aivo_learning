import { FastifyInstance } from "fastify";
import { and, desc, eq, sql } from "drizzle-orm";
import { learnerBadges, learnerMilestones, learnerStreaks, lessonSessions } from "@aivo/db";
import { authenticateRequest, verifyLearnerAccess } from "../auth.js";
import { PROGRESS_READ, sendLearnerReadDenied } from "../lib/learner-read-access.js";
import { getLearnersByLearnerIdRewardsSchema } from "./schemas.js";

function toIso(value: unknown): string | undefined {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string" && value.length > 0) return value;
  return undefined;
}

/**
 * Learner rewards read (P2 — rewards page). The web rewards surface used to
 * hardcode its badge grid and counters; this endpoint returns the learner's
 * REAL earned badges, milestones, streak and completed-lesson count — the
 * rows learning-svc session completion now writes — in one authorized call.
 *
 * READ access mirrors the engagement endpoints: parent-owner, learner self,
 * platform admin, or an ACCEPTED care-team / access-grant relationship
 * (verifyLearnerAccess).
 */
export async function registerRewardsRoutes(app: FastifyInstance) {
  const db = (app as unknown as { db: ReturnType<typeof import("@aivo/db").createDb> }).db;

  app.get(
    "/api/family/learners/:learnerId/rewards",
    { schema: getLearnersByLearnerIdRewardsSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;
      const { learnerId } = request.params as { learnerId: string };
      const readDecision = await verifyLearnerAccess(db, claims, learnerId, PROGRESS_READ);
      if (!readDecision.allow) return sendLearnerReadDenied(reply, readDecision);

      const [streak] = await db
        .select()
        .from(learnerStreaks)
        .where(eq(learnerStreaks.learnerId, learnerId))
        .limit(1);
      const badges = await db
        .select({ badgeKey: learnerBadges.badgeKey, earnedAt: learnerBadges.earnedAt })
        .from(learnerBadges)
        .where(eq(learnerBadges.learnerId, learnerId))
        .orderBy(desc(learnerBadges.earnedAt));
      const milestones = await db
        .select({
          id: learnerMilestones.id,
          type: learnerMilestones.type,
          title: learnerMilestones.title,
          createdAt: learnerMilestones.createdAt,
        })
        .from(learnerMilestones)
        .where(eq(learnerMilestones.learnerId, learnerId))
        .orderBy(desc(learnerMilestones.createdAt))
        .limit(20);
      const [completed] = await db
        .select({ count: sql<number>`count(*)` })
        .from(lessonSessions)
        .where(
          and(eq(lessonSessions.learnerId, learnerId), eq(lessonSessions.status, "COMPLETED")),
        );

      return {
        learnerId,
        // Same rule as the engagement KPI read: stars = earned badges.
        stars: badges.length,
        currentStreakDays: streak?.currentStreak ?? 0,
        longestStreakDays: streak?.longestStreak ?? 0,
        lessonsCompleted: Number(completed?.count ?? 0),
        badges: badges.map((b) => ({ key: b.badgeKey, earnedAt: toIso(b.earnedAt) })),
        milestones: milestones.map((m) => ({
          id: m.id,
          type: m.type,
          title: m.title,
          createdAt: toIso(m.createdAt),
        })),
      };
    },
  );
}
