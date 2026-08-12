/**
 * Impact analysis — aggregate counts only, never learner identities.
 *
 * "What depends on this source's previously published curriculum?" is
 * answered from the alignment domain: live assignments over the source's
 * PUBLISHED/SCHEDULED versions, their distinct scopes, session/assessment
 * rows pinned to those versions, and active learning paths in the affected
 * (tenant, subject) pairs. Every count is a COUNT — the Platform Admin
 * feed never receives ids of learners.
 */
import { and, count, countDistinct, eq, inArray, sql } from "drizzle-orm";
import {
  assessmentAttempts,
  curriculumAssignments,
  curriculumVersions,
  learningPaths,
  lessonSessions,
} from "@aivo/db";

/** Aggregate impact persisted on curriculum_source_diffs.impact_counts. */
export interface ImpactCounts {
  /** Live (active|scheduled) assignments over this source's published versions. */
  activeAssignments: number;
  /** Distinct DISTRICT scopes among those assignments. */
  districts: number;
  /** Distinct SCHOOL scopes. */
  schools: number;
  /** Distinct CLASSROOM scopes. */
  classrooms: number;
  /** Distinct LEARNER scopes (learner-scoped assignment bindings — a count, no ids). */
  learners: number;
  /** Active learning paths in the affected (tenant, subject) pairs. */
  currentLearningPaths: number;
  /** Assessments pinned to the affected published versions. */
  currentAssessments: number;
  /** Lesson sessions pinned to the affected published versions. */
  lessonSessions: number;
  /** PUBLISHED/SCHEDULED versions of this source that a change would supersede. */
  dependentPublishedVersions: number;
}

const LIVE_ASSIGNMENT = ["active", "scheduled"] as const;
const SERVED_VERSION = ["PUBLISHED", "SCHEDULED"] as const;

/**
 * Compute impact for the alignment source feeding a connector. `db` is a
 * drizzle database (identity-svc injects its app db).
 */
export async function computeImpactCounts(
  db: any,
  alignmentSourceId: string,
): Promise<ImpactCounts> {
  const versionRows: Array<{ id: string; tenantId: string | null; subject: string }> = await db
    .select({
      id: curriculumVersions.id,
      tenantId: curriculumVersions.tenantId,
      subject: curriculumVersions.subject,
    })
    .from(curriculumVersions)
    .where(
      and(
        eq(curriculumVersions.sourceId, alignmentSourceId),
        inArray(curriculumVersions.status, [...SERVED_VERSION]),
      ),
    );
  const versionIds = versionRows.map((v) => v.id);

  const zero: ImpactCounts = {
    activeAssignments: 0,
    districts: 0,
    schools: 0,
    classrooms: 0,
    learners: 0,
    currentLearningPaths: 0,
    currentAssessments: 0,
    lessonSessions: 0,
    dependentPublishedVersions: versionIds.length,
  };
  if (versionIds.length === 0) return zero;

  const [assignmentAgg] = await db
    .select({
      total: count(),
      districts: countDistinct(
        sql`CASE WHEN ${curriculumAssignments.scopeType} = 'DISTRICT' THEN ${curriculumAssignments.scopeId} END`,
      ),
      schools: countDistinct(
        sql`CASE WHEN ${curriculumAssignments.scopeType} = 'SCHOOL' THEN ${curriculumAssignments.scopeId} END`,
      ),
      classrooms: countDistinct(
        sql`CASE WHEN ${curriculumAssignments.scopeType} = 'CLASSROOM' THEN ${curriculumAssignments.scopeId} END`,
      ),
      learners: countDistinct(
        sql`CASE WHEN ${curriculumAssignments.scopeType} = 'LEARNER' THEN ${curriculumAssignments.scopeId} END`,
      ),
    })
    .from(curriculumAssignments)
    .where(
      and(
        inArray(curriculumAssignments.curriculumVersionId, versionIds),
        inArray(curriculumAssignments.status, [...LIVE_ASSIGNMENT]),
      ),
    );

  // Affected (tenant, subject) pairs for the learning-path aggregate.
  const liveAssignments: Array<{ tenantId: string | null; subject: string }> = await db
    .select({
      tenantId: curriculumAssignments.tenantId,
      subject: curriculumAssignments.subject,
    })
    .from(curriculumAssignments)
    .where(
      and(
        inArray(curriculumAssignments.curriculumVersionId, versionIds),
        inArray(curriculumAssignments.status, [...LIVE_ASSIGNMENT]),
      ),
    );
  const pairs = new Map<string, { tenantId: string; subject: string }>();
  for (const a of liveAssignments) {
    if (a.tenantId === null) continue;
    pairs.set(`${a.tenantId}|${a.subject}`, { tenantId: a.tenantId, subject: a.subject });
  }
  let currentLearningPaths = 0;
  for (const { tenantId, subject } of pairs.values()) {
    const [r] = await db
      .select({ n: count() })
      .from(learningPaths)
      .where(and(eq(learningPaths.tenantId, tenantId), eq(learningPaths.subject, subject)));
    currentLearningPaths += Number(r?.n ?? 0);
  }

  const [assessmentAgg] = await db
    .select({ n: count() })
    .from(assessmentAttempts)
    .where(inArray(assessmentAttempts.curriculumVersionId, versionIds));

  const [sessionAgg] = await db
    .select({ n: count() })
    .from(lessonSessions)
    .where(inArray(lessonSessions.curriculumVersionId, versionIds));

  return {
    activeAssignments: Number(assignmentAgg?.total ?? 0),
    districts: Number(assignmentAgg?.districts ?? 0),
    schools: Number(assignmentAgg?.schools ?? 0),
    classrooms: Number(assignmentAgg?.classrooms ?? 0),
    learners: Number(assignmentAgg?.learners ?? 0),
    currentLearningPaths,
    currentAssessments: Number(assessmentAgg?.n ?? 0),
    lessonSessions: Number(sessionAgg?.n ?? 0),
    dependentPublishedVersions: versionIds.length,
  };
}
