/**
 * BX04 — internal engagement intake (service-to-service only).
 *
 * POST /api/engagement/internal/lesson-completed
 *   The ONE source of lesson/homework completion rewards: learning-svc
 *   enqueues a `learning.lesson_completed` outbox row per completion (and
 *   attempts one synchronous delivery so the completion response can echo
 *   the award). Idempotent per (learner, event type, session) through the
 *   xp_events partial unique index — however many times the event is
 *   delivered, one award lands.
 *
 * POST /api/engagement/internal/level-event
 *   `learner.level_up` / `learner.caught_up` from recommendation-svc when a
 *   parent-approved "Raise delivery level" effect is applied (or the raise
 *   reaches the enrolled grade). Awards a badge + milestone XP, idempotent
 *   by badge type.
 *
 * Auth: @aivo/security internal service identity (x-service-token headers,
 * audience "engagement-svc") — the same identity the outbox drain workers
 * present. No user JWT reaches these routes.
 */
import { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { and, asc, eq, sql } from "drizzle-orm";
import {
  badges,
  leaderboardEntries,
  questProgress,
  quests,
  streaks,
  xpEvents,
} from "@aivo/db";
import { resolveServiceIdentity } from "@aivo/security";
import { emitEngagementAudit } from "../lib/audit.js";
import { computeLessonXp, resolveXpPolicy } from "../xp-policy.js";
import { BADGE_RULES, calculateLevel, getStreakTier, xpForNextLevel } from "./xp.js";

function requireService(request: FastifyRequest, reply: FastifyReply): boolean {
  const identity = resolveServiceIdentity(request.headers as Record<string, unknown>, {
    audience: "engagement-svc",
  });
  if (identity.kind !== "service") {
    reply.status(401).send({ error: "internal_service_identity_required" });
    return false;
  }
  return true;
}

export interface LessonCompletedEvent {
  sessionId: string;
  tenantId: string;
  learnerId: string;
  tutorSlug?: string | null;
  subjectKey?: string | null;
  mode?: "lesson" | "homework";
  /** Server-graded step counts (independent = unaided correct). */
  independentCorrect?: number;
  supportedSteps?: number;
  /** Graph skills the session recorded evidence for (BX01 keying). */
  graphSkillIds?: string[];
  /** First durable evidence on any of the session's graph skills. */
  firstTimeSkill?: boolean;
  servedRole?: string | null;
  deliveryBand?: string | null;
  gradeBand?: string | null;
  stars?: number;
}

export interface LessonRewards {
  xpAwarded: number;
  totalXp: number;
  level: number;
  xpForNext: number;
  levelUp: { from: number; to: number } | null;
  newBadges: string[];
  streak: { current: number; tier: string };
  questsAdvanced: Array<{ questId: string; score: number; completed: boolean }>;
}

async function totalXpFor(db: any, learnerId: string): Promise<number> {
  const [row] = await db
    .select({ total: sql<number>`COALESCE(SUM(${xpEvents.xpAmount}), 0)` })
    .from(xpEvents)
    .where(eq(xpEvents.learnerId, learnerId));
  return Number(row.total);
}

/** Advance the learner's daily streak (idempotent within a day). */
async function advanceDailyStreak(db: any, learnerId: string): Promise<{ current: number; tier: string }> {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const [existing] = await db.select().from(streaks).where(eq(streaks.learnerId, learnerId));
  if (!existing) {
    await db.insert(streaks).values({
      learnerId,
      currentStreak: 1,
      longestStreak: 1,
      lastActivityDate: new Date(),
      streakTier: "grey",
    });
    return { current: 1, tier: "grey" };
  }
  const lastDate = existing.lastActivityDate ? new Date(existing.lastActivityDate) : null;
  if (lastDate) lastDate.setHours(0, 0, 0, 0);
  if (lastDate && lastDate.getTime() === today.getTime()) {
    return {
      current: existing.currentStreak ?? 0,
      tier: getStreakTier(existing.currentStreak ?? 0),
    };
  }
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  const next =
    lastDate && lastDate.getTime() === yesterday.getTime() ? (existing.currentStreak ?? 0) + 1 : 1;
  const tier = getStreakTier(next);
  await db
    .update(streaks)
    .set({
      currentStreak: next,
      longestStreak: Math.max(next, existing.longestStreak ?? 0),
      lastActivityDate: new Date(),
      streakTier: tier,
      updatedAt: new Date(),
    })
    .where(eq(streaks.learnerId, learnerId));
  return { current: next, tier };
}

/** How much one evidencing lesson advances a graph-bound quest chapter. */
const QUEST_EVIDENCE_STEP = 25;

export function registerInternalEngagementRoutes(
  app: FastifyInstance,
  db: ReturnType<typeof import("@aivo/db").createDb>,
) {
  app.post("/api/engagement/internal/lesson-completed", async (request, reply) => {
    if (!requireService(request, reply)) return;
    const body = request.body as LessonCompletedEvent;
    if (!body?.sessionId || !body.tenantId || !body.learnerId) {
      return reply.status(400).send({ error: "sessionId, tenantId and learnerId required" });
    }
    const eventType = body.mode === "homework" ? "homework_completed" : "lesson_completed";
    const policy = await resolveXpPolicy(db, body.tenantId, eventType);
    if (!policy) return reply.status(400).send({ error: "no_xp_policy_for_event", eventType });

    const onGrade =
      typeof body.deliveryBand === "string" &&
      typeof body.gradeBand === "string" &&
      body.deliveryBand === body.gradeBand;
    const xpAmount = computeLessonXp(policy, {
      independentCorrect: body.independentCorrect ?? 0,
      supportedSteps: body.supportedSteps ?? 0,
      firstTimeSkill: body.firstTimeSkill === true,
      onGrade,
    });

    const levelBefore = calculateLevel(await totalXpFor(db, body.learnerId));

    // Idempotency: one award per (learner, event type, session). A replay
    // (drain worker after the synchronous echo, or a retried completion)
    // inserts nothing and answers with the already-recorded award.
    const inserted = await db
      .insert(xpEvents)
      .values({
        tenantId: body.tenantId,
        learnerId: body.learnerId,
        eventType,
        xpAmount,
        sourceSessionId: body.sessionId,
        metadata: {
          tutorSlug: body.tutorSlug ?? null,
          subjectKey: body.subjectKey ?? null,
          servedRole: body.servedRole ?? null,
          independentCorrect: body.independentCorrect ?? 0,
          supportedSteps: body.supportedSteps ?? 0,
          firstTimeSkill: body.firstTimeSkill === true,
          onGrade,
          graphSkillIds: body.graphSkillIds ?? [],
          policySource: "server_policy",
        },
      })
      .onConflictDoNothing()
      .returning({ id: xpEvents.id });
    const alreadyAwarded = inserted.length === 0;
    const awarded = alreadyAwarded ? 0 : xpAmount;

    const totalXp = await totalXpFor(db, body.learnerId);
    const level = calculateLevel(totalXp);

    await db
      .insert(leaderboardEntries)
      .values({ learnerId: body.learnerId, scope: "global", totalXp, level, weeklyXp: awarded })
      .onConflictDoNothing();
    await db
      .update(leaderboardEntries)
      .set({ totalXp, level, updatedAt: new Date() })
      .where(eq(leaderboardEntries.learnerId, body.learnerId));

    const streak = await advanceDailyStreak(db, body.learnerId);

    // Badge checks (same deterministic rules as the public route).
    const existingBadges = await db
      .select({ badgeType: badges.badgeType })
      .from(badges)
      .where(eq(badges.learnerId, body.learnerId));
    const have = new Set(existingBadges.map((b: { badgeType: string }) => b.badgeType));
    const newBadges: string[] = [];
    if (!alreadyAwarded) {
      for (const rule of BADGE_RULES) {
        if (have.has(rule.type)) continue;
        if (rule.check(totalXp, level, eventType, 0)) {
          await db.insert(badges).values({
            tenantId: body.tenantId,
            learnerId: body.learnerId,
            badgeType: rule.type,
            name: rule.name,
            rarity: rule.rarity,
          });
          newBadges.push(rule.name);
        }
      }
    }

    // Graph-bound quest chapters (BX04 item 5): progress advances ONLY from
    // lesson.completed evidence on the chapter's own skills.
    const questsAdvanced: LessonRewards["questsAdvanced"] = [];
    const evidenceSkills = new Set((body.graphSkillIds ?? []).filter(Boolean));
    if (!alreadyAwarded && evidenceSkills.size > 0) {
      const open = await db
        .select({
          progressId: questProgress.id,
          questId: quests.id,
          score: questProgress.score,
          tutorSlug: quests.tutorSlug,
          graphSkillIds: quests.graphSkillIds,
        })
        .from(questProgress)
        .innerJoin(quests, eq(questProgress.questId, quests.id))
        .where(and(eq(questProgress.learnerId, body.learnerId), eq(questProgress.status, "IN_PROGRESS")))
        .orderBy(asc(quests.chapterNumber));
      for (const row of open) {
        const bound = (row.graphSkillIds ?? []) as string[];
        if (bound.length === 0) continue;
        if (row.tutorSlug && body.tutorSlug && row.tutorSlug !== body.tutorSlug) continue;
        if (!bound.some((id) => evidenceSkills.has(id))) continue;
        const score = Math.min(100, (row.score ?? 0) + QUEST_EVIDENCE_STEP);
        const completed = score >= 100;
        // The IN_PROGRESS filter above guards the transition: this update is
        // the single COMPLETED flip, so the quest XP lands exactly once.
        const flipped = await db
          .update(questProgress)
          .set({
            score,
            ...(completed ? { status: "COMPLETED", completedAt: new Date() } : {}),
            updatedAt: new Date(),
          })
          .where(and(eq(questProgress.id, row.progressId), eq(questProgress.status, "IN_PROGRESS")))
          .returning({ id: questProgress.id });
        if (flipped.length === 0) continue;
        if (completed) {
          const questPolicy = await resolveXpPolicy(db, body.tenantId, "quest_completed");
          await db.insert(xpEvents).values({
            tenantId: body.tenantId,
            learnerId: body.learnerId,
            eventType: "quest_completed",
            xpAmount: questPolicy?.baseXp ?? 50,
            metadata: { questId: row.questId, completedBy: "lesson_evidence", sessionId: body.sessionId },
          });
        }
        questsAdvanced.push({ questId: row.questId, score, completed });
      }
    }

    if (!alreadyAwarded) {
      await emitEngagementAudit({
        db,
        request,
        eventType: "XP_AWARDED",
        tenantId: body.tenantId,
        learnerId: body.learnerId,
        resourceId: body.sessionId,
        resourceType: "lesson_completion_award",
        details: { eventType, xpAmount, onGrade, firstTimeSkill: body.firstTimeSkill === true, newBadges, questsAdvanced },
      });
    }

    const rewards: LessonRewards = {
      xpAwarded: awarded,
      totalXp,
      level,
      xpForNext: xpForNextLevel(level),
      levelUp: !alreadyAwarded && level > levelBefore ? { from: levelBefore, to: level } : null,
      newBadges,
      streak,
      questsAdvanced,
    };
    return { alreadyAwarded, rewards };
  });

  app.post("/api/engagement/internal/level-event", async (request, reply) => {
    if (!requireService(request, reply)) return;
    const body = request.body as {
      kind: "level_up" | "caught_up";
      tenantId: string;
      learnerId: string;
      tutorSlug?: string | null;
      subjectKey?: string | null;
      from?: string | null;
      to?: string | null;
    };
    if (!body?.kind || !body.tenantId || !body.learnerId) {
      return reply.status(400).send({ error: "kind, tenantId and learnerId required" });
    }
    if (body.kind !== "level_up" && body.kind !== "caught_up") {
      return reply.status(400).send({ error: "kind must be level_up or caught_up" });
    }
    const subject = body.subjectKey ?? "general";
    // Badge identity doubles as the idempotency key for this event.
    const badgeType =
      body.kind === "caught_up"
        ? `caught_up:${subject}`
        : `level_up:${subject}:${body.to ?? "next"}`;
    const [existing] = await db
      .select()
      .from(badges)
      .where(and(eq(badges.learnerId, body.learnerId), eq(badges.badgeType, badgeType)));
    if (existing) return { alreadyAwarded: true, badge: existing, xpAwarded: 0 };

    const [badge] = await db
      .insert(badges)
      .values({
        tenantId: body.tenantId,
        learnerId: body.learnerId,
        badgeType,
        name: body.kind === "caught_up" ? "Caught up!" : "Level up!",
        description:
          body.kind === "caught_up"
            ? "Reached grade level in a subject — amazing work."
            : `Moved up to level ${body.to ?? "the next band"} in a subject.`,
        rarity: body.kind === "caught_up" ? "epic" : "rare",
      })
      .returning();

    const policy = await resolveXpPolicy(db, body.tenantId, "milestone_achieved");
    const xpAmount = policy?.baseXp ?? 10;
    await db.insert(xpEvents).values({
      tenantId: body.tenantId,
      learnerId: body.learnerId,
      eventType: "milestone_achieved",
      xpAmount,
      metadata: { kind: body.kind, subjectKey: subject, tutorSlug: body.tutorSlug ?? null, from: body.from ?? null, to: body.to ?? null, badgeType },
    });

    await emitEngagementAudit({
      db,
      request,
      eventType: "BADGE_AWARDED",
      tenantId: body.tenantId,
      learnerId: body.learnerId,
      resourceId: badge.id,
      resourceType: "badge",
      details: { badgeType, kind: body.kind, subjectKey: subject, xpAwarded: xpAmount },
    });

    return { alreadyAwarded: false, badge, xpAwarded: xpAmount };
  });
}
