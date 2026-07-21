/**
 * Canvas LMS roster extractor (normalized SIS shape).
 *
 * Mirrors the request/response shapes the Canvas sync handler uses:
 * `GET /api/v1/courses?enrollment_state=active&per_page=100` (flat array of
 * `{ id, name, course_code }`) plus a per-course
 * `GET /api/v1/courses/{id}/enrollments?per_page=100` (flat array of
 * `{ type: "StudentEnrollment"|"TeacherEnrollment", user_id, user: { name,
 * login_id } }`). Canvas has no school entity on these endpoints, so — like
 * the Google Classroom connector's synthetic `gc-school` — one synthetic
 * school anchors every record. Users are deduped across courses; a person
 * seen as a teacher anywhere is emitted as a teacher (mirroring the Google
 * connector's role-merge precedence). Output is the `NormalizedRosterExport`
 * shape `enqueueSisImportJob` consumes directly. `fetch` is injectable for
 * tests.
 */
import type {
  NormalizedRosterExport,
  SisClass,
  SisEnrollment,
  SisStudent,
  SisTeacher,
} from "../../services/sis-provider-interface.js";

/** Canvas has no school object on the roster endpoints — one synthetic school anchors every class. */
export const CANVAS_SCHOOL_SOURCED_ID = "canvas-school";

export interface CanvasConfig {
  /** Canvas instance base URL, e.g. https://district.instructure.com */
  baseUrl: string;
  apiToken: string;
}

type FetchLike = (url: string, init?: any) => Promise<any>;

/** Split a Canvas display name ("Ada Lovelace") into given/family halves. */
function splitName(full: unknown): { givenName: string; familyName: string } {
  const parts = String(full ?? "").trim().split(/\s+/).filter(Boolean);
  return {
    givenName: parts[0] ?? "",
    familyName: parts.length > 1 ? parts.slice(1).join(" ") : "",
  };
}

/** Pure: raw courses + per-course enrollments → normalized SIS export. Deduped. */
export function buildCanvasExport(
  courses: Array<Record<string, any>>,
  enrollmentsByCourse: Record<string, Array<Record<string, any>>>,
): NormalizedRosterExport {
  const teachersById = new Map<string, SisTeacher>();
  const studentsById = new Map<string, SisStudent>();
  const classes: SisClass[] = [];
  const enrollments: SisEnrollment[] = [];
  const seenEnrollment = new Set<string>();

  for (const course of Array.isArray(courses) ? courses : []) {
    const courseId = String(course.id);
    const teacherIds: string[] = [];
    for (const enrollment of enrollmentsByCourse[courseId] ?? []) {
      const userId = String(enrollment.user_id ?? "");
      if (!userId) continue;
      const { givenName, familyName } = splitName(enrollment.user?.name);
      if (enrollment.type === "TeacherEnrollment") {
        if (!teacherIds.includes(userId)) teacherIds.push(userId);
        // Teacher wins over a student sighting in another course (Google-style merge).
        studentsById.delete(userId);
        if (!teachersById.has(userId)) {
          teachersById.set(userId, {
            externalId: userId,
            givenName,
            familyName,
            email: enrollment.user?.login_id || undefined,
            schoolExternalIds: [CANVAS_SCHOOL_SOURCED_ID],
          });
        }
      } else if (enrollment.type === "StudentEnrollment") {
        if (!teachersById.has(userId) && !studentsById.has(userId)) {
          studentsById.set(userId, {
            externalId: userId,
            givenName,
            familyName,
            schoolExternalId: CANVAS_SCHOOL_SOURCED_ID,
          });
        }
        const key = `${courseId}:${userId}`;
        if (!seenEnrollment.has(key)) {
          seenEnrollment.add(key);
          enrollments.push({ classExternalId: courseId, studentExternalId: userId });
        }
      }
      // Observer/TA/etc. have no slot in the SIS import shape — skip.
    }
    classes.push({
      externalId: courseId,
      name: course.name || course.course_code || "Course",
      schoolExternalId: CANVAS_SCHOOL_SOURCED_ID,
      teacherExternalIds: teacherIds,
    });
  }

  return {
    schools: [{ externalId: CANVAS_SCHOOL_SOURCED_ID, name: "Canvas LMS" }],
    teachers: [...teachersById.values()],
    students: [...studentsById.values()],
    classes,
    enrollments,
  };
}

/** Fetch + map a Canvas roster into the normalized SIS export. */
export async function extractCanvas(
  cfg: CanvasConfig,
  fetchImpl: FetchLike = fetch,
): Promise<NormalizedRosterExport> {
  const base = cfg.baseUrl.replace(/\/$/, "");
  const headers = { Authorization: `Bearer ${cfg.apiToken}` };

  const coursesRes = await fetchImpl(
    `${base}/api/v1/courses?enrollment_state=active&per_page=100`,
    { headers },
  );
  if (!coursesRes.ok) throw new Error(`Canvas courses fetch failed: ${coursesRes.status}`);
  const courses = (await coursesRes.json()) as Array<Record<string, any>>;

  const enrollmentsByCourse: Record<string, Array<Record<string, any>>> = {};
  for (const course of Array.isArray(courses) ? courses : []) {
    const courseId = String(course.id);
    // Per-course enrollments are best-effort (the class row alone is useful).
    const enrollmentsRes = await fetchImpl(
      `${base}/api/v1/courses/${courseId}/enrollments?per_page=100`,
      { headers },
    );
    enrollmentsByCourse[courseId] = enrollmentsRes.ok
      ? ((await enrollmentsRes.json()) as Array<Record<string, any>>)
      : [];
  }

  return buildCanvasExport(courses, enrollmentsByCourse);
}
