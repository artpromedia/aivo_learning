import { FastifyInstance } from "fastify";
import { eq, and, asc, ne, sql } from "drizzle-orm";
import { quests, questProgress, xpEvents, virtualCurrency, currencyTransactions } from "@aivo/db";
import { authenticateRequest } from "../auth.js";
import { requireLearnerAccess } from "../lib/learner-access.js";
import { emitEngagementAudit } from "../lib/audit.js";
import { QUEST_WORLDS, resolveQuestWorld } from "../quest-worlds.js";
import {
  getQuestsWorldsSchema,
  getQuestsWorldBySlugSchema,
  getQuestsByWorldKeySchema,
  getQuestsChapterByQuestIdSchema,
  getQuestsProgressByLearnerIdSchema,
  questsStartSchema,
  questsCompleteSchema,
} from "./schemas.js";

export function registerQuestRoutes(
  app: FastifyInstance,
  db: ReturnType<typeof import("@aivo/db").createDb>,
) {
  app.get(
    "/api/engagement/quests/worlds",
    { schema: getQuestsWorldsSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;
      return QUEST_WORLDS;
    },
  );

  app.get(
    "/api/engagement/quests/worlds/:slug",
    { schema: getQuestsWorldBySlugSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;

      const { slug } = request.params as { slug: string };
      const world = resolveQuestWorld(slug);
      if (!world) {
        return reply.status(404).send({ error: "quest_world_not_found", slug });
      }
      return world;
    },
  );

  app.get(
    "/api/engagement/quests/:worldKey",
    { schema: getQuestsByWorldKeySchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;

      const { worldKey } = request.params as { worldKey: string };
      const world = resolveQuestWorld(worldKey);
      if (!world) {
        return reply.status(404).send({ error: "quest_world_not_found", worldKey });
      }
      const rows = await db
        .select()
        .from(quests)
        .where(eq(quests.worldKey, world.key))
        .orderBy(asc(quests.chapterNumber));
      return { world, quests: rows };
    },
  );

  app.get(
    "/api/engagement/quests/chapter/:questId",
    { schema: getQuestsChapterByQuestIdSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;

      const { questId } = request.params as { questId: string };
      const [quest] = await db.select().from(quests).where(eq(quests.id, questId));
      if (!quest) {
        return reply.status(404).send({ error: "quest_not_found", questId });
      }
      const world = resolveQuestWorld(quest.worldKey);
      return { quest, world };
    },
  );

  app.get(
    "/api/engagement/quests/progress/:learnerId",
    { schema: getQuestsProgressByLearnerIdSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;

      const { learnerId: rawLearnerId } = request.params as { learnerId: string };
      const ownership = await requireLearnerAccess(db, reply, claims, rawLearnerId, {
        action: "read",
      });
      if (!ownership) return;
      const progress = await db
        .select()
        .from(questProgress)
        .where(eq(questProgress.learnerId, ownership.learnerId));

      return progress;
    },
  );

  app.post(
    "/api/engagement/quests/start",
    { schema: questsStartSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;

      const { learnerId: rawLearnerId, questId } = request.body as {
        learnerId: string;
        questId: string;
      };
      if (!rawLearnerId || !questId) {
        return (reply as any).status(400).send({ error: "learnerId and questId required" });
      }

      const ownership = await requireLearnerAccess(db, reply, claims, rawLearnerId, {
        action: "write",
      });
      if (!ownership) return;
      const learnerId = ownership.learnerId;

      const [quest] = await db.select().from(quests).where(eq(quests.id, questId));
      if (!quest) {
        return (reply as any).status(404).send({ error: "quest_not_found", questId });
      }

      const [existing] = await db
        .select()
        .from(questProgress)
        .where(and(eq(questProgress.learnerId, learnerId), eq(questProgress.questId, questId)));

      if (existing) {
        // Re-entering an in-progress quest is allowed and idempotent;
        // re-entering a completed quest just returns the completion row so
        // the client can route to the world detail without an error.
        return { progress: existing, quest };
      }

      const [progress] = await db
        .insert(questProgress)
        .values({ learnerId, questId, status: "IN_PROGRESS" })
        .returning();

      await emitEngagementAudit({
        db,
        request,
        eventType: "QUEST_STARTED",
        tenantId: ownership.tenantId,
        learnerId,
        resourceId: progress.id,
        resourceType: "quest_progress",
        details: { questId, worldKey: quest.worldKey, chapterNumber: quest.chapterNumber },
      });

      return { progress, quest };
    },
  );

  app.post(
    "/api/engagement/quests/complete",
    { schema: questsCompleteSchema },
    async (request, reply) => {
      const claims = await authenticateRequest(request, reply);
      if (!claims) return;

      const {
        learnerId: rawLearnerId,
        questId,
        score,
      } = request.body as {
        learnerId: string;
        questId: string;
        score: number;
      };

      if (!rawLearnerId || !questId) {
        return (reply as any).status(400).send({ error: "learnerId and questId required" });
      }
      if (typeof score !== "number" || score < 0 || score > 100) {
        return (reply as any).status(400).send({ error: "score must be 0-100" });
      }

      const ownership = await requireLearnerAccess(db, reply, claims, rawLearnerId, {
        action: "write",
      });
      if (!ownership) return;
      const learnerId = ownership.learnerId;

      const [quest] = await db.select().from(quests).where(eq(quests.id, questId));
      if (!quest) {
        return (reply as any).status(404).send({ error: "quest_not_found", questId });
      }
      // BX04: a graph-bound chapter completes ONLY from lesson.completed
      // evidence on its own skills (internal-engagement.ts), never from the
      // client's own POST.
      const boundSkills = (quest.graphSkillIds ?? []) as string[];
      if (boundSkills.length > 0) {
        return (reply as any).status(409).send({
          error: "evidence_required",
          message: "this chapter advances from completed lessons on its skills, not from this endpoint",
        });
      }

      const [existing] = await db
        .select()
        .from(questProgress)
        .where(and(eq(questProgress.learnerId, learnerId), eq(questProgress.questId, questId)));

      if (!existing) {
        return (reply as any).status(400).send({ error: "quest_not_started" });
      }

      // Idempotent: if already completed, return the existing record without
      // double-awarding XP/coins.
      if (existing.status === "COMPLETED") {
        return {
          completed: true,
          score: existing.score ?? score,
          xpAwarded: 0,
          coinAwarded: 0,
          alreadyCompleted: true,
        };
      }

      // BX04 adversarial review: the status flip is the award gate. Two
      // in-flight completes can both pass the read above; only the request
      // whose UPDATE actually moves the row off COMPLETED awards XP/coins —
      // the loser takes the already-completed path below.
      const flipped = await db
        .update(questProgress)
        .set({
          status: "COMPLETED",
          score,
          completedAt: new Date(),
          updatedAt: new Date(),
        })
        .where(
          and(
            eq(questProgress.learnerId, learnerId),
            eq(questProgress.questId, questId),
            ne(questProgress.status, "COMPLETED"),
          ),
        )
        .returning({ id: questProgress.id });
      if (flipped.length === 0) {
        return {
          completed: true,
          score: existing.score ?? score,
          xpAwarded: 0,
          coinAwarded: 0,
          alreadyCompleted: true,
        };
      }

      const xpAmount = quest.xpReward ?? 50;
      const coinAmount = quest.coinReward ?? 10;
      const tenantId = ownership.tenantId;

      await db.insert(xpEvents).values({
        tenantId,
        learnerId,
        eventType: "quest_completed",
        xpAmount,
        metadata: { questId, worldKey: quest.worldKey, chapterNumber: quest.chapterNumber, score },
      });

      if (coinAmount > 0) {
        const [wallet] = await db
          .select()
          .from(virtualCurrency)
          .where(eq(virtualCurrency.learnerId, learnerId));
        if (wallet) {
          await db
            .update(virtualCurrency)
            .set({
              coins: sql`${virtualCurrency.coins} + ${coinAmount}`,
              totalCoinsEarned: sql`${virtualCurrency.totalCoinsEarned} + ${coinAmount}`,
              updatedAt: new Date(),
            })
            .where(eq(virtualCurrency.learnerId, learnerId));
        } else {
          await db.insert(virtualCurrency).values({
            learnerId,
            coins: coinAmount,
            totalCoinsEarned: coinAmount,
          });
        }
        await db.insert(currencyTransactions).values({
          learnerId,
          currencyType: "coins",
          amount: coinAmount,
          reason: "quest_completed",
          referenceId: questId,
        });
      }

      await emitEngagementAudit({
        db,
        request,
        eventType: "QUEST_COMPLETED",
        tenantId,
        learnerId,
        resourceId: questId,
        resourceType: "quest_progress",
        details: {
          questId,
          worldKey: quest.worldKey,
          chapterNumber: quest.chapterNumber,
          score,
          xpAwarded: xpAmount,
          coinAwarded: coinAmount,
        },
      });

      return {
        completed: true,
        score,
        xpAwarded: xpAmount,
        coinAwarded: coinAmount,
        alreadyCompleted: false,
      };
    },
  );
}
