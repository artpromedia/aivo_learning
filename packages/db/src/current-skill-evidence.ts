import { sql } from "drizzle-orm";

/** Shared learning-owned projection. Ordering/counts live in the migration view, not each consumer. */
export async function readCurrentSkillEvidence(db: { execute: (query: ReturnType<typeof sql>) => Promise<unknown> },
  tenantId: string, learnerId: string) {
  const result = await db.execute(sql`SELECT tenant_id AS "tenantId", learner_id AS "learnerId",
    subject_key AS "subjectKey", skill_id AS "skillId", objective_id AS "objectiveId",
    curriculum_version_id AS "curriculumVersionId", profile_revision_id AS "profileRevisionId",
    language, rubric_version AS "rubricVersion", observed_at AS "observedAt", barrier, exposure,
    latest_independent AS "latestIndependent", latest_session_id AS "latestSessionId",
    independent_count AS "independentCount", distinct_items AS "distinctItems", distinct_forms AS "distinctForms",
    distinct_sessions AS "distinctSessions", distinct_contexts AS "distinctContexts", retention,
    last_independent_at AS "lastIndependentAt", window_score AS "windowScore", current_score AS "currentScore",
    confidence_lower_bound AS "confidenceLowerBound"
    FROM learning_current_skill_evidence WHERE tenant_id = ${tenantId} AND learner_id = ${learnerId}
    ORDER BY subject_key, skill_id`);
  const rows = Array.isArray(result) ? result : (result as { rows: unknown[] }).rows;
  return rows.map((r) => {
    const row = r as Record<string, unknown>;
    return { ...row, observedAt: new Date(row.observedAt as string).toISOString(),
      lastIndependentAt: row.lastIndependentAt ? new Date(row.lastIndependentAt as string).toISOString() : null };
  });
}
