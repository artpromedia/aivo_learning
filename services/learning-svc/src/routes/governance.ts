import type { FastifyInstance } from "fastify";
import {
  registerGovernanceSubscriber,
  type GovernanceSubjectRequest,
  type EraseResult,
  type ExportResult,
} from "@aivo/enterprise-core";
import {
  lessonRuns,
  lessonInteractions,
  lessonParentSummaries,
  generatedLessonPlans,
  lessonSessions,
  learningPaths,
  gradebookEntries,
  tutorSessions,
  tutorDecisionTraces,
  tutorSessionEvidence,
  tutorMemories,
  tutorAgentDecisions,
  tutorAgentEffects,
  adaptiveLessonPlans,
  adaptiveMasteryEvidence,
  adaptiveExplainabilityEvents,
  adaptiveNextActionDecisions,
  accessBarrierEvents,
  lessonExplainerEvents,
  lessonExplainerServeReceipts,
  lessonSessionExplainers,
} from "@aivo/db";
import { eq, inArray } from "drizzle-orm";

// Note: lessonRuns / lessonInteractions / lessonParentSummaries use text
// primary keys and text learnerId (not UUID FK). The subjectId passed in
// must match whatever id shape was used when the learner's runs were
// created.
export function registerGovernanceRoutes(app: FastifyInstance, db: any): void {
  registerGovernanceSubscriber(app, {
    service: "learning-svc",

    async erase(req: GovernanceSubjectRequest): Promise<EraseResult> {
      if (!db) return { counts: {} };
      const uid = req.subjectId;

      // Fetch lesson run IDs first so we can cascade-delete child tables.
      const runRows = await db
        .select({ id: lessonRuns.id })
        .from(lessonRuns)
        .where(eq(lessonRuns.learnerId, uid));
      const runIds = runRows.map((r: { id: string }) => r.id);

      // Wave E (S9-S12): agent child tables reference tutor_sessions by FK —
      // they must go first or the tutor_sessions delete violates constraints.
      // C05: the decision record and effect ledger (migration 0287) are
      // learner-keyed too; the effects reference their decision, so they go
      // first. (Their FKs also cascade — this makes the erasure explicit and
      // counted.)
      const agentEffects = await db
        .delete(tutorAgentEffects)
        .where(eq(tutorAgentEffects.learnerId, uid))
        .returning({ id: tutorAgentEffects.id });
      const [traces, evidence, memories, agentDecisions] = await Promise.all([
        db
          .delete(tutorDecisionTraces)
          .where(eq(tutorDecisionTraces.learnerId, uid))
          .returning({ id: tutorDecisionTraces.id }),
        db
          .delete(tutorSessionEvidence)
          .where(eq(tutorSessionEvidence.learnerId, uid))
          .returning({ id: tutorSessionEvidence.id }),
        db
          .delete(tutorMemories)
          .where(eq(tutorMemories.learnerId, uid))
          .returning({ id: tutorMemories.id }),
        db
          .delete(tutorAgentDecisions)
          .where(eq(tutorAgentDecisions.learnerId, uid))
          .returning({ id: tutorAgentDecisions.id }),
      ]);

      // GL-A2-5: explainer assignments key on the SESSION id, so collect the
      // learner's session ids BEFORE lesson_sessions rows are deleted.
      const sessionRows = await db
        .select({ id: lessonSessions.id })
        .from(lessonSessions)
        .where(eq(lessonSessions.learnerId, uid));
      const sessionIds = sessionRows.map((r: { id: string }) => r.id);

      // Adaptive plane + explainer rows (GL-A2-5): every learner-keyed table
      // the adaptive engine writes is part of the erasure surface — plans,
      // mastery evidence, explanations, next-action decisions, access-barrier
      // events, explainer engagement events, serve receipts, assignments.
      const [
        adaptivePlans,
        masteryEvidence,
        explainability,
        nextActionDecisions,
        barrierEvents,
        explainerEvents,
        explainerReceipts,
        explainerAssignments,
      ] = await Promise.all([
        db
          .delete(adaptiveLessonPlans)
          .where(eq(adaptiveLessonPlans.learnerId, uid))
          .returning({ id: adaptiveLessonPlans.id }),
        db
          .delete(adaptiveMasteryEvidence)
          .where(eq(adaptiveMasteryEvidence.learnerId, uid))
          .returning({ id: adaptiveMasteryEvidence.id }),
        db
          .delete(adaptiveExplainabilityEvents)
          .where(eq(adaptiveExplainabilityEvents.learnerId, uid))
          .returning({ id: adaptiveExplainabilityEvents.id }),
        db
          .delete(adaptiveNextActionDecisions)
          .where(eq(adaptiveNextActionDecisions.learnerId, uid))
          .returning({ id: adaptiveNextActionDecisions.id }),
        db
          .delete(accessBarrierEvents)
          .where(eq(accessBarrierEvents.learnerId, uid))
          .returning({ id: accessBarrierEvents.id }),
        db
          .delete(lessonExplainerEvents)
          .where(eq(lessonExplainerEvents.learnerId, uid))
          .returning({ id: lessonExplainerEvents.id }),
        db
          .delete(lessonExplainerServeReceipts)
          .where(eq(lessonExplainerServeReceipts.learnerId, uid))
          .returning({ id: lessonExplainerServeReceipts.id }),
        sessionIds.length > 0
          ? db
              .delete(lessonSessionExplainers)
              .where(inArray(lessonSessionExplainers.lessonSessionId, sessionIds))
              .returning({ id: lessonSessionExplainers.id })
          : Promise.resolve([]),
      ]);

      const [interactions, summaries, plans, runs, sessions, paths, gradebook, tutorSess] =
        await Promise.all([
          runIds.length > 0
            ? db
                .delete(lessonInteractions)
                .where(eq(lessonInteractions.learnerId, uid))
                .returning({ id: lessonInteractions.id })
            : Promise.resolve([]),
          runIds.length > 0
            ? db
                .delete(lessonParentSummaries)
                .where(eq(lessonParentSummaries.learnerId, uid))
                .returning({ id: lessonParentSummaries.id })
            : Promise.resolve([]),
          runIds.length > 0
            ? Promise.all(
                runIds.map((rid: string) =>
                  db
                    .delete(generatedLessonPlans)
                    .where(eq(generatedLessonPlans.lessonRunId, rid))
                    .returning({ id: generatedLessonPlans.id }),
                ),
              ).then((arrs: unknown[][]) => arrs.flat())
            : Promise.resolve([]),
          db
            .delete(lessonRuns)
            .where(eq(lessonRuns.learnerId, uid))
            .returning({ id: lessonRuns.id }),
          db
            .delete(lessonSessions)
            .where(eq(lessonSessions.learnerId, uid))
            .returning({ id: lessonSessions.id }),
          db
            .delete(learningPaths)
            .where(eq(learningPaths.learnerId, uid))
            .returning({ id: learningPaths.id }),
          db
            .delete(gradebookEntries)
            .where(eq(gradebookEntries.learnerId, uid))
            .returning({ id: gradebookEntries.id }),
          db
            .delete(tutorSessions)
            .where(eq(tutorSessions.learnerId, uid))
            .returning({ id: tutorSessions.id }),
        ]);

      return {
        counts: {
          lesson_runs: runs.length,
          lesson_interactions: interactions.length,
          lesson_parent_summaries: summaries.length,
          generated_lesson_plans: plans.length,
          lesson_sessions: sessions.length,
          learning_paths: paths.length,
          gradebook_entries: gradebook.length,
          tutor_sessions: tutorSess.length,
          tutor_decision_traces: traces.length,
          tutor_session_evidence: evidence.length,
          tutor_memories: memories.length,
          tutor_agent_decisions: agentDecisions.length,
          tutor_agent_effects: agentEffects.length,
          adaptive_lesson_plans: adaptivePlans.length,
          adaptive_mastery_evidence: masteryEvidence.length,
          adaptive_explainability_events: explainability.length,
          adaptive_next_action_decisions: nextActionDecisions.length,
          access_barrier_events: barrierEvents.length,
          lesson_explainer_events: explainerEvents.length,
          lesson_explainer_serve_receipts: explainerReceipts.length,
          lesson_session_explainers: explainerAssignments.length,
        },
      };
    },

    async export(req: GovernanceSubjectRequest): Promise<ExportResult> {
      if (!db) return { counts: {}, bundle: {} };
      const uid = req.subjectId;

      const [runs, sessions, paths, gradebook, tutorSess, evidence, memories, agentDecisions, agentEffects] =
        await Promise.all([
          db.select().from(lessonRuns).where(eq(lessonRuns.learnerId, uid)),
          db.select().from(lessonSessions).where(eq(lessonSessions.learnerId, uid)),
          db.select().from(learningPaths).where(eq(learningPaths.learnerId, uid)),
          db.select().from(gradebookEntries).where(eq(gradebookEntries.learnerId, uid)),
          db.select().from(tutorSessions).where(eq(tutorSessions.learnerId, uid)),
          db.select().from(tutorSessionEvidence).where(eq(tutorSessionEvidence.learnerId, uid)),
          db.select().from(tutorMemories).where(eq(tutorMemories.learnerId, uid)),
          // C05: the learner's decision records and effect ledger rows.
          db.select().from(tutorAgentDecisions).where(eq(tutorAgentDecisions.learnerId, uid)),
          db.select().from(tutorAgentEffects).where(eq(tutorAgentEffects.learnerId, uid)),
        ]);

      return {
        counts: {
          lesson_runs: runs.length,
          lesson_sessions: sessions.length,
          learning_paths: paths.length,
          gradebook_entries: gradebook.length,
          tutor_sessions: tutorSess.length,
          tutor_session_evidence: evidence.length,
          tutor_memories: memories.length,
          tutor_agent_decisions: agentDecisions.length,
          tutor_agent_effects: agentEffects.length,
        },
        bundle: {
          lesson_runs: runs,
          lesson_sessions: sessions,
          learning_paths: paths,
          gradebook_entries: gradebook,
          tutor_sessions: tutorSess,
          tutor_session_evidence: evidence,
          tutor_memories: memories,
          tutor_agent_decisions: agentDecisions,
          tutor_agent_effects: agentEffects,
        },
      };
    },
  });
}
