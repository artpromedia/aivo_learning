/** N5: explicit owner inventory, ordered children before sessions. No best-effort erasure. */
import { LEARNING_EXPORT_FIELDS } from "./learning-export-fields.js";
import { assertLearnerLifecycleCoverage } from "./learner-lifecycle-coverage.js";
import * as s from "@aivo/db";
import { and, eq, inArray, or } from "drizzle-orm";

export const LEARNING_DATA = [
  ["notification_push_dispatches", s.notificationPushDispatches],
  ["tutor_outcome_receipt_claims", s.tutorOutcomeReceiptClaims],
  ["tutor_scoring_receipts", s.tutorScoringReceipts],
  ["tutor_served_surfaces", s.tutorServedSurfaces],
  ["tutor_outcome_records", s.tutorOutcomeRecords],
  ["tutor_learning_plans", s.tutorLearningPlans],
  ["tutor_agent_outcomes", s.tutorAgentOutcomes],
  ["lesson_shell_plan_revisions", s.lessonShellPlanRevisions],
  ["learner_prerequisite_frontiers", s.learnerPrerequisiteFrontiers],
  ["adaptive_policy_outcomes", s.adaptivePolicyOutcomes],
  ["lesson_session_summaries", s.lessonSessionSummaries],
  ["lesson_shell_events", s.lessonShellEvents],
  ["surface_submissions", s.surfaceSubmissions],
  ["decision_traces", s.decisionTraces],
  ["standard_alignments", s.standardAlignments],
  ["teacher_objective_pins", s.teacherObjectivePins],
  ["assignment_completion_ledger", s.assignmentCompletionLedger],
  ["homework_intakes", s.homeworkIntakes],
  ["tutor_agent_effects", s.tutorAgentEffects],
  ["tutor_session_evidence", s.tutorSessionEvidence],
  ["tutor_memories", s.tutorMemories],
  ["tutor_agent_decisions", s.tutorAgentDecisions],
  ["tutor_decision_traces", s.tutorDecisionTraces],
  ["adaptive_lesson_plans", s.adaptiveLessonPlans],
  ["adaptive_mastery_evidence", s.adaptiveMasteryEvidence],
  ["adaptive_explainability_events", s.adaptiveExplainabilityEvents],
  ["adaptive_next_action_decisions", s.adaptiveNextActionDecisions],
  ["access_barrier_events", s.accessBarrierEvents],
  ["lesson_explainer_events", s.lessonExplainerEvents],
  ["lesson_explainer_serve_receipts", s.lessonExplainerServeReceipts],
  ["lesson_interactions", s.lessonInteractions],
  ["lesson_parent_summaries", s.lessonParentSummaries],
] as const;

// Parents follow all their children. This list is also checked against actual
// schema FKs in n5-learning-lifecycle.test.ts.
export const LEARNING_PARENTS = [
  ["lesson_runs", s.lessonRuns],
  ["lesson_sessions", s.lessonSessions],
  ["learning_paths", s.learningPaths],
  ["gradebook_entries", s.gradebookEntries],
  ["tutor_sessions", s.tutorSessions],
] as const;

export interface LearningSubject {
  subjectId: string;
  tenantId: string | null;
}

export async function learningData(
  db: any,
  subject: LearningSubject,
  erase = false,
) {
  if (!db) throw new Error("learning_lifecycle_store_unavailable");
  return db.transaction(async (tx: any) => {
    // Older text-keyed learning records use userId; canonical UUID records use
    // learners.id. Resolve both without treating a supplied alias as another kid.
    const uid = subject.subjectId;
    if (!/^[0-9a-f-]{36}$/i.test(uid))
      throw new Error("learning_subject_resolution_required");
    const rows = await tx
      .select()
      .from(s.learners)
      .where(
        and(
          or(eq(s.learners.id, uid), eq(s.learners.userId, uid)),
          subject.tenantId
            ? eq(s.learners.tenantId, subject.tenantId)
            : undefined,
        ),
      );
    if (!rows.length) {
      // Adult DSARs fan out to every subscriber. A verified non-learner user
      // has no child learning data; unresolved/wrong-tenant aliases still fail.
      const [user] = await tx
        .select({ role: s.users.role })
        .from(s.users)
        .where(
          and(
            eq(s.users.id, uid),
            subject.tenantId
              ? eq(s.users.tenantId, subject.tenantId)
              : undefined,
          ),
        );
      if (user && user.role !== "LEARNER") return { counts: {}, bundle: {} };
      throw new Error("learning_subject_alias_review_required");
    }
    if (!subject.tenantId && new Set(rows.map((r: any) => r.tenantId)).size > 1)
      throw new Error("learning_subject_tenant_required");
    const aliases: string[] = [
      ...new Set<string>([uid, ...rows.flatMap((r: any) => [r.id, r.userId])]),
    ];
    const tenantId = subject.tenantId ?? rows[0]?.tenantId;
    if (!tenantId) throw new Error("learning_subject_tenant_required");
    const covered = new Set<string>(
      [...LEARNING_DATA, ...LEARNING_PARENTS].map(([name]) => name),
    );
    for (const name of [
      "entry_check_sessions",
      "entry_check_evidence",
      "cbm_series",
    ])
      covered.add(name);
    await assertLearnerLifecycleCoverage(tx, aliases, tenantId, covered);
    const counts: Record<string, number> = {};
    const bundle: Record<string, unknown[]> = {};
    const scope = (table: any) =>
      and(
        inArray(table.learnerId, aliases),
        table.tenantId ? eq(table.tenantId, tenantId) : undefined,
      );
    const collect = async (name: string, table: any, predicate: any) => {
      const fields = LEARNING_EXPORT_FIELDS[name];
      if (!fields)
        throw new Error("learning_export_projection_review_required:" + name);
      const projection = Object.fromEntries(
        fields.map((key) => [key, table[key]]),
      );
      const found = erase
        ? await tx.delete(table).where(predicate).returning({ id: table.id })
        : await tx.select(projection).from(table).where(predicate);
      counts[name] = found.length;
      if (!erase) bundle[name] = found;
    };
    const child = async (
      name: string,
      table: any,
      column: any,
      ids: string[],
    ) => {
      counts[name] = 0;
      if (!erase) bundle[name] = [];
      if (ids.length)
        await collect(
          name,
          table,
          and(
            inArray(column, ids),
            table.tenantId ? eq(table.tenantId, tenantId) : undefined,
          ),
        );
    };
    const selectIds = async (table: any): Promise<string[]> =>
      (await tx.select({ id: table.id }).from(table).where(scope(table))).map(
        (r: any) => r.id,
      );
    // External scratch artifacts remain a blocking owner review until their
    // write/fence and disposition contract is qualified; never drop locators.
    const sessionIds = await selectIds(s.lessonSessions);
    await child(
      "lesson_content",
      s.lessonContent,
      s.lessonContent.sessionId,
      sessionIds,
    );
    await child(
      "lesson_session_explainers",
      s.lessonSessionExplainers,
      s.lessonSessionExplainers.lessonSessionId,
      sessionIds,
    );
    const entryIds = await selectIds(s.entryCheckSessions);
    await child(
      "entry_check_attempts",
      s.entryCheckAttempts,
      s.entryCheckAttempts.sessionId,
      entryIds,
    );
    await collect(
      "entry_check_evidence",
      s.entryCheckEvidence,
      scope(s.entryCheckEvidence),
    );
    await collect(
      "entry_check_sessions",
      s.entryCheckSessions,
      scope(s.entryCheckSessions),
    );
    const seriesIds = await selectIds(s.cbmSeries);
    await child("cbm_probes", s.cbmProbes, s.cbmProbes.seriesId, seriesIds);
    await collect("cbm_series", s.cbmSeries, scope(s.cbmSeries));
    const runIds = await selectIds(s.lessonRuns);
    await child(
      "generated_lesson_plans",
      s.generatedLessonPlans,
      s.generatedLessonPlans.lessonRunId,
      runIds,
    );
    for (const [name, table] of [...LEARNING_DATA, ...LEARNING_PARENTS])
      await collect(name, table, scope(table));
    return { counts, bundle };
  });
}
