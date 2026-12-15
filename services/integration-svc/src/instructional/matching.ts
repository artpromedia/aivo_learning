/**
 * Classroom Sync — deterministic course→classroom match suggestions.
 *
 * Rules only, no AI: name similarity, teacher identity, grade level, and
 * roster overlap produce a confidence in [0,1] with explicit evidence. The
 * suggester NEVER crosses tenant boundaries (candidates are the tenant's
 * own classrooms) and NEVER silently maps: results land as PENDING /
 * AUTO_MATCHED / CONFLICT rows that district or school staff confirm.
 * AUTO_MATCHED becomes instructional authority only when district policy
 * says so — otherwise confirmation is required (ingest.ts).
 */
import { and, eq, inArray, isNull } from "drizzle-orm";
import {
  classroomEnrollments,
  classrooms,
  externalCourseMappings,
  externalCourses,
  integrationRosterMappings,
} from "@aivo/db";

export interface MatchEvidence {
  kind: "name_similarity" | "teacher_match" | "grade_match" | "roster_overlap";
  detail: string;
  weight: number;
}

export interface MatchSuggestion {
  classroomId: string;
  confidence: number;
  evidence: MatchEvidence[];
}

const AUTO_MATCH_THRESHOLD = 0.9;
const CONFLICT_MARGIN = 0.08;

/** Lowercased token set, stripped of noise words and punctuation. */
export function nameTokens(value: string): Set<string> {
  const NOISE = new Set(["the", "and", "of", "a", "an", "class", "period", "section", "grade", "gr"]);
  return new Set(
    value
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, " ")
      .split(/\s+/)
      .filter((t) => t.length > 0 && !NOISE.has(t)),
  );
}

export function jaccard(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let overlap = 0;
  for (const t of a) if (b.has(t)) overlap++;
  return overlap / (a.size + b.size - overlap);
}

export interface CourseCandidate {
  externalCourseName: string;
  externalCourseSection?: string | null;
  gradeLevels: string[];
  /** Learner ids the provider course roster resolves to (linked only). */
  rosterLearnerIds: Set<string>;
  ownerTeacherAivoId?: string | null;
}

export interface ClassroomCandidate {
  id: string;
  name: string;
  gradeLevel?: string | null;
  teacherId?: string | null;
  enrolledLearnerIds: Set<string>;
}

/** Pure scorer — unit-testable without a database. */
export function scoreCandidate(course: CourseCandidate, classroom: ClassroomCandidate): MatchSuggestion {
  const evidence: MatchEvidence[] = [];

  const courseName = [course.externalCourseName, course.externalCourseSection].filter(Boolean).join(" ");
  const nameScore = jaccard(nameTokens(courseName), nameTokens(classroom.name));
  if (nameScore > 0) {
    evidence.push({
      kind: "name_similarity",
      detail: `course "${course.externalCourseName}" vs class "${classroom.name}"`,
      weight: Number((nameScore * 0.4).toFixed(3)),
    });
  }

  if (course.ownerTeacherAivoId && classroom.teacherId && course.ownerTeacherAivoId === classroom.teacherId) {
    evidence.push({ kind: "teacher_match", detail: "course owner is the class teacher", weight: 0.25 });
  }

  if (classroom.gradeLevel && course.gradeLevels.includes(String(classroom.gradeLevel))) {
    evidence.push({ kind: "grade_match", detail: `grade ${classroom.gradeLevel}`, weight: 0.1 });
  }

  if (course.rosterLearnerIds.size > 0 && classroom.enrolledLearnerIds.size > 0) {
    let overlap = 0;
    for (const id of course.rosterLearnerIds) if (classroom.enrolledLearnerIds.has(id)) overlap++;
    const rosterScore = overlap / Math.max(course.rosterLearnerIds.size, classroom.enrolledLearnerIds.size);
    if (rosterScore > 0) {
      evidence.push({
        kind: "roster_overlap",
        detail: `${overlap} shared learner(s)`,
        weight: Number((rosterScore * 0.35).toFixed(3)),
      });
    }
  }

  const confidence = Math.min(1, Number(evidence.reduce((sum, e) => sum + e.weight, 0).toFixed(3)));
  return { classroomId: classroom.id, confidence, evidence };
}

/**
 * Decide the mapping status for a ranked candidate list.
 * Two near-equal top candidates = CONFLICT (never auto-resolve ambiguity).
 */
export function suggestionStatus(ranked: MatchSuggestion[]): "AUTO_MATCHED" | "PENDING" | "CONFLICT" {
  if (ranked.length === 0) return "PENDING";
  const [top, second] = ranked;
  if (second && top.confidence - second.confidence < CONFLICT_MARGIN && top.confidence >= 0.5) {
    return "CONFLICT";
  }
  return top.confidence >= AUTO_MATCH_THRESHOLD ? "AUTO_MATCHED" : "PENDING";
}

/**
 * Generate (or refresh) mapping suggestions for every non-tombstoned course
 * of a connection. Existing CONFIRMED/IGNORED rows are never overwritten —
 * human decisions are durable; only PENDING/AUTO_MATCHED/CONFLICT rows are
 * re-scored.
 */
export async function suggestCourseMappings(
  db: any,
  connection: { id: string; tenantId: string },
): Promise<{ scored: number; autoMatched: number; conflicts: number }> {
  const now = new Date();
  const result = { scored: 0, autoMatched: 0, conflicts: 0 };

  const courses = await db
    .select()
    .from(externalCourses)
    .where(
      and(
        eq(externalCourses.connectionId, connection.id),
        eq(externalCourses.tenantId, connection.tenantId),
        isNull(externalCourses.deletedAt),
      ),
    );
  if (courses.length === 0) return result;

  // Tenant classrooms + enrollment (D20 N2, IN-17: strictly scoped to connection.tenantId).
  const classroomRows = await db
    .select()
    .from(classrooms)
    .where(eq(classrooms.tenantId, connection.tenantId));
  const tenantClassroomIds = classroomRows.map((c: any) => c.id);
  const enrollmentRows =
    tenantClassroomIds.length > 0
      ? await db
          .select({ classroomId: classroomEnrollments.classroomId, learnerId: classroomEnrollments.learnerId })
          .from(classroomEnrollments)
          .where(
            and(
              inArray(classroomEnrollments.classroomId, tenantClassroomIds),
              isNull(classroomEnrollments.removedAt),
            ),
          )
      : [];
  const enrolledByClassroom = new Map<string, Set<string>>();
  for (const row of enrollmentRows) {
    const set = enrolledByClassroom.get(String(row.classroomId)) ?? new Set<string>();
    set.add(String(row.learnerId));
    enrolledByClassroom.set(String(row.classroomId), set);
  }

  // Roster links for this connection (students + teachers).
  const links = await db
    .select({
      externalId: integrationRosterMappings.externalId,
      externalType: integrationRosterMappings.externalType,
      aivoId: integrationRosterMappings.aivoId,
    })
    .from(integrationRosterMappings)
    .where(eq(integrationRosterMappings.connectionId, connection.id));
  const learnerByExternal = new Map<string, string>();
  const teacherByExternal = new Map<string, string>();
  for (const link of links) {
    if (!link.aivoId) continue;
    if (link.externalType === "student") learnerByExternal.set(String(link.externalId), String(link.aivoId));
    if (link.externalType === "teacher") teacherByExternal.set(String(link.externalId), String(link.aivoId));
  }

  const classroomCandidates: ClassroomCandidate[] = classroomRows.map((c: any) => ({
    id: String(c.id),
    name: String(c.name ?? ""),
    gradeLevel: c.gradeLevel,
    teacherId: c.teacherId ? String(c.teacherId) : null,
    enrolledLearnerIds: enrolledByClassroom.get(String(c.id)) ?? new Set<string>(),
  }));

  for (const course of courses) {
    // Human decisions stand; only machine states are re-scored.
    const existing = await db
      .select()
      .from(externalCourseMappings)
      .where(eq(externalCourseMappings.externalCourseId, course.id));
    if (existing.some((m: any) => m.mappingStatus === "CONFIRMED" || m.mappingStatus === "IGNORED")) {
      continue;
    }

    const candidate: CourseCandidate = {
      externalCourseName: String(course.name ?? ""),
      externalCourseSection: course.section,
      gradeLevels: Array.isArray(course.gradeLevels) ? course.gradeLevels.map(String) : [],
      rosterLearnerIds: new Set<string>(), // provider-course roster not persisted per-course; overlap comes from links below
      ownerTeacherAivoId: course.ownerExternalId
        ? teacherByExternal.get(String(course.ownerExternalId)) ?? null
        : null,
    };
    // Approximate roster overlap with ALL linked learners of the connection —
    // conservative (adds no false precision; weight caps at 0.35).
    candidate.rosterLearnerIds = new Set(learnerByExternal.values());

    const ranked = classroomCandidates
      .map((c) => scoreCandidate(candidate, c))
      .filter((s) => s.confidence > 0.15)
      .sort((a, b) => b.confidence - a.confidence)
      .slice(0, 3);
    const status = suggestionStatus(ranked);
    if (status === "AUTO_MATCHED") result.autoMatched++;
    if (status === "CONFLICT") result.conflicts++;

    for (const [rank, suggestion] of ranked.entries()) {
      const rowStatus = rank === 0 ? status : "PENDING";
      await db
        .insert(externalCourseMappings)
        .values({
          tenantId: connection.tenantId,
          externalCourseId: course.id,
          aivoClassId: suggestion.classroomId,
          mappingStatus: rowStatus,
          confidence: suggestion.confidence,
          matchReason: { rules: suggestion.evidence, rulesVersion: "match-rules-v1" },
          statusEvents: [],
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: [externalCourseMappings.externalCourseId, externalCourseMappings.aivoClassId],
          set: {
            mappingStatus: rowStatus,
            confidence: suggestion.confidence,
            matchReason: { rules: suggestion.evidence, rulesVersion: "match-rules-v1" },
            updatedAt: now,
          },
        });
      result.scored++;
    }
  }
  return result;
}
