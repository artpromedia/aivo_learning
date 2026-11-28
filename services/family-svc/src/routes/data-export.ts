import { FastifyInstance } from "fastify";
import { verifyJWT } from "@aivo/security";
import { canonicalFamilyIep } from "../lib/canonical-family-iep.js";
import { runScoped } from "../auth.js";
import {
  learners,
  sensoryProfiles,
  iepProfiles,
  iepGoals,
  learnerFunctioningLevels,
  brainStates,
  brainStateSnapshots,
  brainRecommendations,
  functionalMilestones,
  parentReportedEvents,
  lessonSessions,
  gradebookEntries,
  tutorSessions,
  homeworkAssignments,
  homeworkSessions,
  transitionPlans,
  languageProfiles,
  xpEvents,
  badges,
  streaks,
  virtualCurrency,
  careSupportEvidence,
  learnerRecognitionGrants,
  learnerKnowledgeCards,
  learnerRecognitionStamps,
  adaptiveMasteryEvidence,
} from "@aivo/db";
import { and, eq } from "drizzle-orm";
import { getDataExportByLearnerIdSchema } from "./schemas.js";

export async function registerDataExportRoutes(app: FastifyInstance) {
  const db = (app as any).db;

  app.get(
    "/api/family/data-export/:learnerId",
    { schema: getDataExportByLearnerIdSchema },
    async (req, reply) => {
      const auth = await verifyJWT(req.headers.authorization?.replace("Bearer ", "") || "");
      if (!auth) return reply.status(401).send({ error: "Unauthorized" });

      const { learnerId } = req.params as any;

      const claims = { tenantId: String(auth.tenantId ?? ""), sub: auth.sub, role: auth.role };
      const [learner] = await runScoped(
        db,
        claims,
        (tx) => tx.select().from(learners).where(eq(learners.id, learnerId)).limit(1),
      );
      if (!learner) return reply.status(404).send({ error: "Learner not found", code: "learner_not_found" });

      if (learner.parentId !== auth.sub && !["PLATFORM_ADMIN"].includes(auth.role)) {
        return reply.status(403).send({ error: "Only the parent can export learner data", code: "parent_owner_required" });
      }

      const [sensory] = await db
        .select()
        .from(sensoryProfiles)
        .where(eq(sensoryProfiles.learnerId, learnerId))
        .limit(1);
      const currentIep = await canonicalFamilyIep(db, claims, learnerId, "profile");
      const [iep] = await db
        .select()
        .from(iepProfiles)
        .where(eq(iepProfiles.learnerId, learnerId))
        .limit(1);
      const goals = await db.select().from(iepGoals).where(eq(iepGoals.learnerId, learnerId));
      const legacyIep = { profile: iep ?? null, goals };
      const [functioning] = await db
        .select()
        .from(learnerFunctioningLevels)
        .where(eq(learnerFunctioningLevels.learnerId, learnerId))
        .limit(1);
      const [brain] = await db
        .select()
        .from(brainStates)
        .where(eq(brainStates.learnerId, learnerId))
        .limit(1);
      const snapshots = await db
        .select()
        .from(brainStateSnapshots)
        .where(eq(brainStateSnapshots.learnerId, learnerId));
      const recommendations = await db
        .select()
        .from(brainRecommendations)
        .where(eq(brainRecommendations.learnerId, learnerId));
      const milestones = await db
        .select()
        .from(functionalMilestones)
        .where(eq(functionalMilestones.learnerId, learnerId));
      const events = await db
        .select()
        .from(parentReportedEvents)
        .where(eq(parentReportedEvents.learnerId, learnerId));
      const sessions = await db
        .select()
        .from(lessonSessions)
        .where(and(eq(lessonSessions.learnerId, learnerId), eq(lessonSessions.tenantId, learner.tenantId)));
      const grades = await db
        .select()
        .from(gradebookEntries)
        .where(and(eq(gradebookEntries.learnerId, learnerId), eq(gradebookEntries.tenantId, learner.tenantId)));
      const tutorSess = await db
        .select()
        .from(tutorSessions)
        .where(eq(tutorSessions.learnerId, learnerId));
      const hwAssignments = await db
        .select()
        .from(homeworkAssignments)
        .where(eq(homeworkAssignments.learnerId, learnerId));
      const hwSessions = await db
        .select()
        .from(homeworkSessions)
        .where(eq(homeworkSessions.learnerId, learnerId));
      const [transition] = await db
        .select()
        .from(transitionPlans)
        .where(eq(transitionPlans.learnerId, learnerId))
        .limit(1);
      const [langProfile] = await db
        .select()
        .from(languageProfiles)
        .where(eq(languageProfiles.learnerId, learnerId))
        .limit(1);
      const xp = await db
        .select()
        .from(xpEvents)
        .where(and(eq(xpEvents.learnerId, learnerId), eq(xpEvents.tenantId, learner.tenantId)));
      const learnerBadges = await db
        .select()
        .from(badges)
        .where(and(eq(badges.learnerId, learnerId), eq(badges.tenantId, learner.tenantId)));
      const [streak] = await db
        .select()
        .from(streaks)
        .where(eq(streaks.learnerId, learnerId))
        .limit(1);
      const [currency] = await db
        .select()
        .from(virtualCurrency)
        .where(eq(virtualCurrency.learnerId, learnerId))
        .limit(1);
      const recognitionGrants = await db
        .select()
        .from(learnerRecognitionGrants)
        .where(and(eq(learnerRecognitionGrants.learnerId, learnerId), eq(learnerRecognitionGrants.tenantId, learner.tenantId)));
      const knowledgeCards = await db
        .select()
        .from(learnerKnowledgeCards)
        .where(and(eq(learnerKnowledgeCards.learnerId, learnerId), eq(learnerKnowledgeCards.tenantId, learner.tenantId)));
      const recognitionStamps = await db
        .select()
        .from(learnerRecognitionStamps)
        .where(and(eq(learnerRecognitionStamps.learnerId, learnerId), eq(learnerRecognitionStamps.tenantId, learner.tenantId)));
      const masteryEvidence = await db
        .select()
        .from(adaptiveMasteryEvidence)
        .where(and(eq(adaptiveMasteryEvidence.learnerId, learnerId), eq(adaptiveMasteryEvidence.tenantId, learner.tenantId)));

      const exportData = {
        exportedAt: new Date().toISOString(),
        format: "AIVO_GDPR_EXPORT_v1",
        learner: {
          profile: learner,
          sensoryProfile: sensory || null,
          functioningLevel: functioning || null,
          languageProfile: langProfile || null,
        },
        brain: {
          currentState: brain || null,
          snapshots,
          recommendations,
          milestones,
          parentReportedEvents: events,
        },
        iep: currentIep
          ? { profile: currentIep.profile, goals: currentIep.goals, legacyHistory: legacyIep }
          : legacyIep,
        learning: {
          lessonSessions: sessions,
          gradebook: grades,
          tutorSessions: tutorSess,
          masteryEvidence,
        },
        homework: {
          assignments: hwAssignments,
          sessions: hwSessions,
        },
        engagement: {
          xpEvents: xp,
          badges: learnerBadges,
          streak: streak || null,
          currency: currency || null,
          recognitionGrants,
          knowledgeCards,
          recognitionStamps,
        },
        transitionPlan: transition || null,
        // Parent-authorized portability; idempotency internals stay private.
        careSupportEvidence: await runScoped(db, { tenantId: learner.tenantId, sub: auth.sub, role: auth.role }, (tx) => tx
          .select({ id: careSupportEvidence.id, learnerId: careSupportEvidence.learnerId,
            actorUserId: careSupportEvidence.actorUserId, actorRole: careSupportEvidence.actorRole,
            setting: careSupportEvidence.setting, observed: careSupportEvidence.observed,
            supportUsed: careSupportEvidence.supportUsed, outcome: careSupportEvidence.outcome,
            confidence: careSupportEvidence.confidence, createdAt: careSupportEvidence.createdAt })
          .from(careSupportEvidence).where(eq(careSupportEvidence.learnerId, learnerId))),
      };

      reply.header("Content-Type", "application/json");
      reply.header("Content-Disposition", `attachment; filename="aivo-export-${learnerId}.json"`);
      return exportData;
    },
  );
}
