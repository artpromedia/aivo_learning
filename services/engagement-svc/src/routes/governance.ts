/**
 * engagement-svc governance subscriber (B07 / G-008).
 *
 * Owns the gamification + SEL data classes (`engagement_gamification`,
 * `sel_checkins`): XP events, badges, streaks, currency, avatar inventory,
 * quest progress, challenge participation, leaderboard entries, sibling
 * links, SEL check-ins, break activities and per-learner lesson plans.
 *
 * Erase deletes every row keyed to the subject learner. Challenges the
 * subject CREATED may have other participants, so the row is kept and its
 * `createdBy` reference is cleared (anonymized) instead — other learners'
 * scores are never destroyed. Export projects explicit allowlists so a new
 * column is excluded until added here deliberately (GL-F03).
 */
import type { FastifyInstance } from "fastify";
import {
  exportProjection,
  registerGovernanceSubscriber,
  type GovernanceSubjectRequest,
  type EraseResult,
  type ExportResult,
} from "@aivo/enterprise-core";
import {
  avatarInventory,
  badges,
  breakActivities,
  challenges,
  challengeParticipants,
  currencyTransactions,
  leaderboardEntries,
  learners,
  lessonPlans,
  questProgress,
  selCheckins,
  siblingLinks,
  streaks,
  users,
  virtualCurrency,
  xpEvents,
} from "@aivo/db";
import { and, eq, inArray, or } from "drizzle-orm";

const EXPORT_FIELDS = {
  xpEvents: ["id", "tenantId", "learnerId", "eventType", "xpAmount", "createdAt"],
  badges: ["id", "learnerId", "badgeType", "name", "description", "rarity", "earnedAt"],
  streaks: [
    "id",
    "learnerId",
    "currentStreak",
    "longestStreak",
    "lastActivityDate",
    "freezesUsed",
    "streakTier",
    "updatedAt",
  ],
  virtualCurrency: [
    "id",
    "learnerId",
    "coins",
    "gems",
    "totalCoinsEarned",
    "totalGemsEarned",
    "updatedAt",
  ],
  currencyTransactions: [
    "id",
    "learnerId",
    "currencyType",
    "amount",
    "reason",
    "referenceId",
    "createdAt",
  ],
  avatarInventory: ["id", "learnerId", "itemId", "equipped", "purchasedAt"],
  questProgress: ["id", "learnerId", "questId", "status", "score", "completedAt", "updatedAt"],
  challengeParticipants: [
    "id",
    "challengeId",
    "learnerId",
    "score",
    "answersCorrect",
    "answersTotal",
    "completedAt",
    "joinedAt",
  ],
  leaderboardEntries: [
    "id",
    "learnerId",
    "scope",
    "scopeId",
    "totalXp",
    "level",
    "rank",
    "weeklyXp",
    "monthlyXp",
    "updatedAt",
  ],
  siblingLinks: ["id", "learnerAId", "learnerBId", "familyLeaderboard", "createdAt"],
  selCheckins: ["id", "learnerId", "emotion", "intensity", "notes", "xpAwarded", "createdAt"],
  breakActivities: [
    "id",
    "learnerId",
    "activityType",
    "durationSeconds",
    "trigger",
    "xpAwarded",
    "createdAt",
  ],
  lessonPlans: [
    "id",
    "tenantId",
    "learnerId",
    "subject",
    "title",
    "gradeLevel",
    "status",
    "createdAt",
    "updatedAt",
  ],
} as const;

/** [data-class table name, drizzle table] for every learner-keyed table. */
const LEARNER_TABLES = [
  ["xp_events", xpEvents, EXPORT_FIELDS.xpEvents],
  ["badges", badges, EXPORT_FIELDS.badges],
  ["streaks", streaks, EXPORT_FIELDS.streaks],
  ["virtual_currency", virtualCurrency, EXPORT_FIELDS.virtualCurrency],
  ["currency_transactions", currencyTransactions, EXPORT_FIELDS.currencyTransactions],
  ["avatar_inventory", avatarInventory, EXPORT_FIELDS.avatarInventory],
  ["quest_progress", questProgress, EXPORT_FIELDS.questProgress],
  ["challenge_participants", challengeParticipants, EXPORT_FIELDS.challengeParticipants],
  ["leaderboard_entries", leaderboardEntries, EXPORT_FIELDS.leaderboardEntries],
  ["sel_checkins", selCheckins, EXPORT_FIELDS.selCheckins],
  ["break_activities", breakActivities, EXPORT_FIELDS.breakActivities],
  ["lesson_plans", lessonPlans, EXPORT_FIELDS.lessonPlans],
] as const;

interface ResolvedSubject {
  learnerIds: string[];
}

/**
 * Resolve the subject to canonical learner ids: `learners.id` or
 * `learners.userId`, tenant-scoped when the request carries a tenant. An
 * unresolved alias fails closed (same contract as learning-svc) — EXCEPT a
 * verified non-learner user, who simply has no engagement rows.
 */
async function resolveSubject(db: any, req: GovernanceSubjectRequest): Promise<ResolvedSubject> {
  const uid = req.subjectId;
  if (!/^[0-9a-f-]{36}$/i.test(uid)) throw new Error("engagement_subject_resolution_required");
  const rows = await db
    .select({ id: learners.id, tenantId: learners.tenantId })
    .from(learners)
    .where(
      and(
        or(eq(learners.id, uid), eq(learners.userId, uid)),
        req.tenantId ? eq(learners.tenantId, req.tenantId) : undefined,
      ),
    );
  if (!rows.length) {
    const [user] = await db
      .select({ role: users.role })
      .from(users)
      .where(
        and(eq(users.id, uid), req.tenantId ? eq(users.tenantId, req.tenantId) : undefined),
      );
    if (user && user.role !== "LEARNER") return { learnerIds: [] };
    throw new Error("engagement_subject_alias_review_required");
  }
  if (!req.tenantId && new Set(rows.map((r: any) => r.tenantId)).size > 1)
    throw new Error("engagement_subject_tenant_required");
  return { learnerIds: [...new Set<string>(rows.map((r: any) => r.id))] };
}

export function registerGovernanceRoutes(app: FastifyInstance, db: any): void {
  registerGovernanceSubscriber(app, {
    service: "engagement-svc",

    async erase(req: GovernanceSubjectRequest): Promise<EraseResult> {
      if (!db) throw new Error("engagement_lifecycle_store_unavailable");
      const { learnerIds } = await resolveSubject(db, req);
      const counts: Record<string, number> = {};
      const anonymizedCounts: Record<string, number> = {};
      for (const [name, table] of LEARNER_TABLES) {
        if (!learnerIds.length) {
          counts[name] = 0;
          continue;
        }
        const deleted = await db
          .delete(table)
          .where(inArray((table as any).learnerId, learnerIds))
          .returning({ id: (table as any).id });
        counts[name] = deleted.length;
      }
      if (learnerIds.length) {
        const links = await db
          .delete(siblingLinks)
          .where(
            or(
              inArray(siblingLinks.learnerAId, learnerIds),
              inArray(siblingLinks.learnerBId, learnerIds),
            ),
          )
          .returning({ id: siblingLinks.id });
        counts.sibling_links = links.length;
        // Challenges the subject created may carry other participants'
        // scores: clear the creator reference, never delete the row.
        const created = await db
          .update(challenges)
          .set({ createdBy: null })
          .where(inArray(challenges.createdBy, learnerIds))
          .returning({ id: challenges.id });
        anonymizedCounts.challenges = created.length;
      } else {
        counts.sibling_links = 0;
      }
      return { counts, anonymizedCounts };
    },

    async export(req: GovernanceSubjectRequest): Promise<ExportResult> {
      if (!db) throw new Error("engagement_lifecycle_store_unavailable");
      const { learnerIds } = await resolveSubject(db, req);
      const counts: Record<string, number> = {};
      const bundle: Record<string, unknown[]> = {};
      for (const [name, table, fields] of LEARNER_TABLES) {
        if (!learnerIds.length) {
          counts[name] = 0;
          bundle[name] = [];
          continue;
        }
        const rows = await db
          .select(exportProjection(table as any, fields as readonly string[]))
          .from(table)
          .where(inArray((table as any).learnerId, learnerIds));
        counts[name] = rows.length;
        bundle[name] = rows;
      }
      const links = learnerIds.length
        ? await db
            .select(exportProjection(siblingLinks, EXPORT_FIELDS.siblingLinks))
            .from(siblingLinks)
            .where(
              or(
                inArray(siblingLinks.learnerAId, learnerIds),
                inArray(siblingLinks.learnerBId, learnerIds),
              ),
            )
        : [];
      counts.sibling_links = links.length;
      bundle.sibling_links = links;
      return { counts, bundle };
    },
  });
}
