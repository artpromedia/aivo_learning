/**
 * BX04 — internal engagement intake (service-to-service only).
 *
 * POST /api/engagement/internal/lesson-completed
 *   The ONE source of lesson/homework completion rewards: learning-svc
 *   enqueues a `learning.lesson_completed` outbox row per completion (and
 *   attempts one synchronous delivery so the completion response can echo
 *   the award). Idempotent per (learner, event type, session) through the
 *   xp_events partial unique index — however many times the event is
 *   delivered, one award lands. The gate and every dependent effect (XP,
 *   leaderboard, streak, badges, quest advancement, audit) commit in ONE
 *   transaction, so at-least-once delivery either lands the whole award or
 *   none of it and a redelivery after a mid-flight crash still heals.
 *   A replay answers with the already-recorded award (the drain worker can
 *   win the race against the synchronous echo, and the echo's response is
 *   what the learner's completion screen renders — it must carry the real
 *   XP, never 0).
 *
 * POST /api/engagement/internal/level-event
 *   `learner.level_up` / `learner.caught_up` from recommendation-svc when a
 *   parent-approved "Raise delivery level" effect is applied (or the raise
 *   reaches the enrolled grade). Awards a badge + milestone XP atomically,
 *   idempotent through the badges (learner_id, badge_type) unique index
 *   (migration 0344) — the insert itself is the gate, so concurrent
 *   deliveries land exactly one badge and one milestone award.
 *
 * Auth: @aivo/security internal service identity (x-service-token headers,
 * audience "engagement-svc") — the same identity the outbox drain workers
 * present. No user JWT reaches these routes. Because these routes WRITE
 * learner reward state, they hold a stricter line than the shared resolver:
 * the repo-public dev fallback tokens are honoured only under
 * NODE_ENV development/test, and the payload's learner must belong to the
 * payload's tenant before anything is written.
 */
import { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { and, asc, eq, sql } from "drizzle-orm";
import {
  badges,
  currencyTransactions,
  leaderboardEntries,
  learners,
  questProgress,
  quests,
  streaks,
  virtualCurrency,
  xpEvents,
} from "@aivo/db";
import { resolveServiceIdentity, SERVICE_TOKEN_HEADER } from "@aivo/security";
import { CompletionReceiptSchema, type GovernedEvidenceOutcome } from "@aivo/tutor-surface-protocol";
import {
  grantCompletionRecognition,
  readRecognitionGrant,
  retractRecognitionGrants,
  unlockKnowledgeCards,
} from "../lib/completion-recognition.js";
import { emitEngagementAudit } from "../lib/audit.js";
import { computeLessonXp, resolveXpPolicy } from "../xp-policy.js";
import { BADGE_RULES, calculateLevel, getStreakTier, xpForNextLevel } from "./xp.js";

/**
 * The @aivo/security resolver accepts these repo-public fallbacks whenever
 * NODE_ENV !== "production". A staging/demo deployment (NODE_ENV=staging)
 * that forgot to configure INTERNAL_SERVICE_TOKEN must fail closed on these
 * write routes, not accept a string anyone can read out of the repository.
 * An unset NODE_ENV counts as local development.
 */
const DEV_FALLBACK_TOKENS = new Set(["aivo-internal-dev-token", "aivo-internal-dev-key"]);

function requireService(request: FastifyRequest, reply: FastifyReply): boolean {
  const identity = resolveServiceIdentity(request.headers as Record<string, unknown>, {
    audience: "engagement-svc",
  });
  if (identity.kind !== "service") {
    reply.status(401).send({ error: "internal_service_identity_required" });
    return false;
  }
  const presentedRaw = request.headers[SERVICE_TOKEN_HEADER];
  const presented = Array.isArray(presentedRaw) ? presentedRaw[0] : presentedRaw;
  const env = process.env.NODE_ENV ?? "development";
  if (
    typeof presented === "string" &&
    DEV_FALLBACK_TOKENS.has(presented) &&
    env !== "development" &&
    env !== "test"
  ) {
    reply.status(401).send({ error: "internal_service_identity_required" });
    return false;
  }
  return true;
}

/**
 * Internal payloads carry tenantId/learnerId stamped by the producing
 * service. A mis-stamped pair would write one tenant's rewards into another
 * tenant's ledgers (internal-reports DAU/WAU/MAU filter xp_events by
 * tenant_id), so the learner is pinned to the tenant before anything is
 * written. Returns false after sending the error response.
 */
async function requireLearnerInTenant(
  db: any,
  reply: FastifyReply,
  learnerId: string,
  tenantId: string,
): Promise<boolean> {
  const [learner] = await db
    .select({ tenantId: learners.tenantId })
    .from(learners)
    .where(eq(learners.id, learnerId))
    .limit(1);
  if (!learner) {
    reply.status(404).send({ error: "unknown_learner" });
    return false;
  }
  if (learner.tenantId !== tenantId) {
    reply.status(400).send({ error: "learner_tenant_mismatch" });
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
  completionId?: string;
  masteryStatus?: "mastered" | "practice-completed" | "pending";
  /** G3 governed objective-level completion outcome & provenance. */
  evidenceOutcome?: GovernedEvidenceOutcome;
  objectiveId?: string | null;
  targetSkillIds?: string[];
  contentVersion?: string | null;
  policyVersion?: string | null;
  taskOccurrenceId?: string | null;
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

/** Read the learner's streak without mutating it (replay path). */
async function readStreak(db: any, learnerId: string): Promise<{ current: number; tier: string }> {
  const [row] = await db.select().from(streaks).where(eq(streaks.learnerId, learnerId));
  const current = row?.currentStreak ?? 0;
  return { current, tier: getStreakTier(current) };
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

/**
 * Upsert the learner's GLOBAL leaderboard row. The conflict target is the
 * partial unique index over (learner_id, scope) WHERE scope_id IS NULL
 * (migration 0344) — the plain table constraint keeps NULLs distinct and
 * never fires. weekly_xp accumulates per award; total_xp/level are absolute.
 */
async function upsertGlobalLeaderboard(
  db: any,
  learnerId: string,
  totalXp: number,
  level: number,
  awarded: number,
): Promise<void> {
  await db
    .insert(leaderboardEntries)
    .values({ learnerId, scope: "global", totalXp, level, weeklyXp: awarded })
    .onConflictDoUpdate({
      target: [leaderboardEntries.learnerId, leaderboardEntries.scope],
      targetWhere: sql`${leaderboardEntries.scopeId} IS NULL`,
      set: {
        totalXp,
        level,
        weeklyXp: sql`${leaderboardEntries.weeklyXp} + ${awarded}`,
        updatedAt: new Date(),
      },
    });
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
    if (body.completionId !== undefined && (
      !CompletionReceiptSchema.shape.completionId.safeParse(body.completionId).success ||
      !CompletionReceiptSchema.shape.masteryStatus.safeParse(body.masteryStatus).success ||
      ![body.independentCorrect ?? 0, body.supportedSteps ?? 0].every((value) => Number.isSafeInteger(value) && value >= 0)
    )) return reply.status(400).send({ error: "invalid_completion_recognition" });
    if (!(await requireLearnerInTenant(db, reply, body.learnerId, body.tenantId))) return;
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

    // One transaction around the idempotency gate AND every dependent
    // effect: the xp_events insert is the gate, so if badges/quests/audit
    // fail mid-flight nothing commits and the redelivery runs the whole
    // consumption again instead of seeing alreadyAwarded and skipping the
    // lost effects forever.
    const outcome = await db.transaction(async (tx) => {
      if (body.completionId) {
        await tx.select({ id: learners.id }).from(learners).where(eq(learners.id, body.learnerId)).for("update");
      }
      const levelBefore = calculateLevel(await totalXpFor(tx, body.learnerId));

      // Idempotency: one award per (learner, event type, session) through
      // the xp_events partial unique index.
      const inserted = await tx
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

      if (inserted.length === 0) {
        // Replay (drain worker after the synchronous echo, or a retried
        // delivery). A redelivery is not learner activity: the streak, the
        // leaderboard, badges and quests all stay untouched. The response
        // still carries the ORIGINALLY recorded award, because in the
        // drain-first race it is THIS response the completion screen
        // renders — answering 0 would celebrate "+0 XP" for a lesson that
        // earned real XP.
        const [original] = await tx
          .select({ xpAmount: xpEvents.xpAmount })
          .from(xpEvents)
          .where(
            and(
              eq(xpEvents.learnerId, body.learnerId),
              eq(xpEvents.eventType, eventType),
              eq(xpEvents.sourceSessionId, body.sessionId),
            ),
          )
          .limit(1);
        const originalXp = Number(original?.xpAmount ?? 0);
        const totalXp = await totalXpFor(tx, body.learnerId);
        const level = calculateLevel(totalXp);
        // Level crossed by this award, measured as "with vs without it"
        // against everything recorded so far — exact in the echo-race
        // window (no later award has landed between the two deliveries).
        const levelWithoutAward = calculateLevel(Math.max(0, totalXp - originalXp));
        const rewards: LessonRewards = {
          xpAwarded: originalXp,
          totalXp,
          level,
          xpForNext: xpForNextLevel(level),
          levelUp: level > levelWithoutAward ? { from: levelWithoutAward, to: level } : null,
          newBadges: [],
          streak: await readStreak(tx, body.learnerId),
          questsAdvanced: [],
        };
        const recognitionGrant = body.completionId ? await readRecognitionGrant(tx, {
          tenantId: body.tenantId, learnerId: body.learnerId, completionId: body.completionId,
        }, body.sessionId) : null;
        return { alreadyAwarded: true, rewards, recognitionGrant };
      }

      const totalXp = await totalXpFor(tx, body.learnerId);
      const level = calculateLevel(totalXp);

      await upsertGlobalLeaderboard(tx, body.learnerId, totalXp, level, xpAmount);

      // Streak mutation sits INSIDE the first-consumption path: only real
      // learner activity moves lastActivityDate/currentStreak.
      const streak = await advanceDailyStreak(tx, body.learnerId);

      // Badge checks (same deterministic rules as the public route). The
      // (learner_id, badge_type) unique index settles the race between two
      // concurrently-completing sessions: the conflict loser simply does
      // not report the badge as new.
      const existingBadges = await tx
        .select({ badgeType: badges.badgeType })
        .from(badges)
        .where(eq(badges.learnerId, body.learnerId));
      const have = new Set(existingBadges.map((b: { badgeType: string }) => b.badgeType));
      const newBadges: string[] = [];
      for (const rule of BADGE_RULES) {
        if (have.has(rule.type)) continue;
        if (rule.check(totalXp, level, eventType, 0)) {
          const won = await tx
            .insert(badges)
            .values({
              tenantId: body.tenantId,
              learnerId: body.learnerId,
              badgeType: rule.type,
              name: rule.name,
              rarity: rule.rarity,
            })
            .onConflictDoNothing()
            .returning({ id: badges.id });
          if (won.length > 0) newBadges.push(rule.name);
        }
      }

      // Graph-bound quest chapters (BX04 item 5): progress advances ONLY
      // from lesson.completed evidence on the chapter's own skills.
      const questsAdvanced: LessonRewards["questsAdvanced"] = [];
      const evidenceSkills = new Set((body.graphSkillIds ?? []).filter(Boolean));
      if (evidenceSkills.size > 0) {
        const open = await tx
          .select({
            progressId: questProgress.id,
            questId: quests.id,
            tutorSlug: quests.tutorSlug,
            graphSkillIds: quests.graphSkillIds,
            xpReward: quests.xpReward,
            coinReward: quests.coinReward,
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
          // Atomic advance in SQL — no read-modify-write. Two concurrent
          // evidencing lessons serialize on the row lock and each
          // re-evaluates the CURRENT score, so neither +25 is lost; the
          // IN_PROGRESS filter makes the COMPLETED flip happen exactly once,
          // which gates the completion rewards exactly once.
          const [advanced] = await tx
            .update(questProgress)
            .set({
              score: sql`LEAST(100, COALESCE(${questProgress.score}, 0) + ${QUEST_EVIDENCE_STEP})`,
              status: sql`CASE WHEN COALESCE(${questProgress.score}, 0) + ${QUEST_EVIDENCE_STEP} >= 100 THEN 'COMPLETED' ELSE ${questProgress.status} END`,
              completedAt: sql`CASE WHEN COALESCE(${questProgress.score}, 0) + ${QUEST_EVIDENCE_STEP} >= 100 THEN now() ELSE ${questProgress.completedAt} END`,
              updatedAt: new Date(),
            })
            .where(and(eq(questProgress.id, row.progressId), eq(questProgress.status, "IN_PROGRESS")))
            .returning({ score: questProgress.score, status: questProgress.status });
          if (!advanced) continue;
          const completed = advanced.status === "COMPLETED";
          if (completed) {
            // Evidence completion pays what the CHAPTER is configured to pay
            // — the same xpReward/coinReward the public quest-complete route
            // pays for unbound chapters — not a flat policy default. Coins
            // land in the wallet with a ledger row, mirroring the public
            // route.
            const questXp = row.xpReward ?? 50;
            const questCoins = row.coinReward ?? 10;
            await tx.insert(xpEvents).values({
              tenantId: body.tenantId,
              learnerId: body.learnerId,
              eventType: "quest_completed",
              xpAmount: questXp,
              metadata: { questId: row.questId, completedBy: "lesson_evidence", sessionId: body.sessionId },
            });
            if (questCoins > 0) {
              await tx
                .insert(virtualCurrency)
                .values({ learnerId: body.learnerId, coins: questCoins, totalCoinsEarned: questCoins })
                .onConflictDoUpdate({
                  target: virtualCurrency.learnerId,
                  set: {
                    coins: sql`${virtualCurrency.coins} + ${questCoins}`,
                    totalCoinsEarned: sql`${virtualCurrency.totalCoinsEarned} + ${questCoins}`,
                    updatedAt: new Date(),
                  },
                });
              await tx.insert(currencyTransactions).values({
                learnerId: body.learnerId,
                currencyType: "coins",
                amount: questCoins,
                reason: "quest_completed",
                referenceId: row.questId,
              });
            }
          }
          questsAdvanced.push({ questId: row.questId, score: advanced.score ?? 0, completed });
        }
      }

      await emitEngagementAudit({
        db: tx,
        request,
        eventType: "XP_AWARDED",
        tenantId: body.tenantId,
        learnerId: body.learnerId,
        resourceId: body.sessionId,
        resourceType: "lesson_completion_award",
        details: { eventType, xpAmount, onGrade, firstTimeSkill: body.firstTimeSkill === true, newBadges, questsAdvanced },
      });

      const rewards: LessonRewards = {
        xpAwarded: xpAmount,
        totalXp,
        level,
        xpForNext: xpForNextLevel(level),
        levelUp: level > levelBefore ? { from: levelBefore, to: level } : null,
        newBadges,
        streak,
        questsAdvanced,
      };
      const recognitionGrant = await grantCompletionRecognition(tx, body, inserted[0]!.id);
      return { alreadyAwarded: false, rewards, recognitionGrant };
    });

    return outcome;
  });

  app.post("/api/engagement/internal/recognition/mastery-settled", async (request, reply) => {
    if (!requireService(request, reply)) return;
    const body = request.body as { tenantId: string; learnerId: string; completionId: string; skillIds: string[] };
    const uuid = CompletionReceiptSchema.shape.completionId;
    if (!body || ![body.tenantId, body.learnerId, body.completionId].every((id) => uuid.safeParse(id).success) ||
      !Array.isArray(body.skillIds) || body.skillIds.length > 200 || !body.skillIds.every((id) => typeof id === "string" && id.length > 0 && id.length <= 250)) {
      return reply.status(400).send({ error: "invalid_mastery_settlement" });
    }
    if (!(await requireLearnerInTenant(db, reply, body.learnerId, body.tenantId))) return;
    const result = await db.transaction(async (tx) => {
      await tx.select({ id: learners.id }).from(learners).where(eq(learners.id, body.learnerId)).for("update");
      const grant = await readRecognitionGrant(tx, body);
      if (!grant) return null;
      const earnedCardIds = await unlockKnowledgeCards(tx, body, body.skillIds);
      return { completionId: body.completionId, earnedCardIds };
    });
    if (!result) return reply.status(404).send({ error: "completion_not_eligible" });
    return result;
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
    if (!(await requireLearnerInTenant(db, reply, body.learnerId, body.tenantId))) return;
    const subject = body.subjectKey ?? "general";
    // Badge identity doubles as the idempotency key for this event. The
    // public badge route refuses the level_up:/caught_up: namespace, so a
    // row with this identity can only come from here.
    const badgeType =
      body.kind === "caught_up"
        ? `caught_up:${subject}`
        : `level_up:${subject}:${body.to ?? "next"}`;

    const policy = await resolveXpPolicy(db, body.tenantId, "milestone_achieved");
    const xpAmount = policy?.baseXp ?? 10;

    // Badge + milestone XP + audit commit atomically; the badges unique
    // index (migration 0344) makes the INSERT itself the idempotency gate,
    // so overlapping deliveries land exactly one badge and one award, and a
    // crash can no longer leave a badge whose XP is permanently unawardable.
    const outcome = await db.transaction(async (tx) => {
      const [badge] = await tx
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
        .onConflictDoNothing()
        .returning();
      if (!badge) {
        const [existing] = await tx
          .select()
          .from(badges)
          .where(and(eq(badges.learnerId, body.learnerId), eq(badges.badgeType, badgeType)));
        return { alreadyAwarded: true, badge: existing, xpAwarded: 0 };
      }

      await tx.insert(xpEvents).values({
        tenantId: body.tenantId,
        learnerId: body.learnerId,
        eventType: "milestone_achieved",
        xpAmount,
        metadata: { kind: body.kind, subjectKey: subject, tutorSlug: body.tutorSlug ?? null, from: body.from ?? null, to: body.to ?? null, badgeType },
      });

      await emitEngagementAudit({
        db: tx,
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

    return outcome;
  });

  app.post("/api/engagement/internal/recognition/retract", async (request, reply) => {
    if (!requireService(request, reply)) return;
    const body = request.body as {
      tenantId?: string;
      learnerId?: string;
      completionIds?: string[];
      incidentId?: string;
      reason?: string;
    };
    const uuid = CompletionReceiptSchema.shape.completionId;
    if (
      !body ||
      !uuid.safeParse(body.tenantId).success ||
      !uuid.safeParse(body.learnerId).success ||
      typeof body.incidentId !== "string" ||
      body.incidentId.trim().length === 0 ||
      typeof body.reason !== "string" ||
      body.reason.trim().length === 0 ||
      !Array.isArray(body.completionIds) ||
      body.completionIds.length > 200 ||
      !body.completionIds.every((id) => uuid.safeParse(id).success)
    ) {
      return reply.status(400).send({ error: "invalid_recognition_retraction" });
    }
    const tenantId = body.tenantId!;
    const learnerId = body.learnerId!;
    const incidentId = body.incidentId.trim();
    const reason = body.reason.trim();
    const completionIds = body.completionIds;
    if (!(await requireLearnerInTenant(db, reply, learnerId, tenantId))) return;

    const outcome = await db.transaction(async (tx) => {
      await tx.select({ id: learners.id }).from(learners).where(eq(learners.id, learnerId)).for("update");
      const retracted = await retractRecognitionGrants(tx, {
        tenantId,
        learnerId,
        completionIds,
        incidentId,
        reason,
      });
      await emitEngagementAudit({
        db: tx,
        request,
        eventType: "RECOGNITION_RETRACTED",
        tenantId,
        learnerId,
        resourceId: incidentId,
        resourceType: "recognition_retraction",
        details: {
          incidentId,
          completionIds,
          retractedCount: retracted.retractedCount,
          alreadyRetractedCount: retracted.alreadyRetractedCount,
        },
      });
      return {
        incidentId,
        retractedCount: retracted.retractedCount,
        alreadyRetractedCount: retracted.alreadyRetractedCount,
      };
    });

    return outcome;
  });
}
