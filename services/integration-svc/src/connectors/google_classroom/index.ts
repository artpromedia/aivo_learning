/**
 * Google Classroom roster connector.
 *
 * The Classroom API has no "school" entity and models a class as a `course`; teachers and
 * students are fetched per course (`courses/{id}/teachers|students`). We map that into the
 * canonical RosterSnapshot the rest of the sync pipeline speaks — one synthetic school org,
 * a Course + Class per Google course, and a deduped User + Enrollment per member. `fetch` is
 * injectable so the mapping is unit-tested without live OAuth.
 */
import {
  emptySnapshot,
  type RosterSnapshot,
  type Org,
  type User,
  type Course,
  type Class,
  type Enrollment,
  type RoleType,
} from "../../types/canonical.js";

const PROVIDER = "google_classroom" as const;
const GC_BASE = "https://classroom.googleapis.com/v1";
/** Classroom has no school object — one synthetic school org anchors every class. */
export const GC_SCHOOL_SOURCED_ID = "gc-school";

export interface GoogleClassroomConfig {
  accessToken: string;
  baseUrl?: string;
  pageSize?: number;
}

type FetchFn = typeof fetch;

/** Page through a Classroom collection (`nextPageToken`), collecting `key`. */
export async function fetchAllGoogle(
  cfg: GoogleClassroomConfig,
  path: string,
  key: string,
  fetchImpl: FetchFn = fetch,
): Promise<Array<Record<string, any>>> {
  const base = (cfg.baseUrl ?? GC_BASE).replace(/\/$/, "");
  const out: Array<Record<string, any>> = [];
  let pageToken: string | undefined;
  for (;;) {
    const url = new URL(`${base}${path}`);
    if (cfg.pageSize) url.searchParams.set("pageSize", String(cfg.pageSize));
    if (pageToken) url.searchParams.set("pageToken", pageToken);
    const res = await fetchImpl(url.toString(), {
      headers: { authorization: `Bearer ${cfg.accessToken}`, accept: "application/json" },
    });
    if (!res.ok) {
      if (res.status === 401) throw new Error("Google Classroom access token expired. Re-authorize the connection.");
      throw new Error(`Google Classroom request failed (${res.status}) for ${path}`);
    }
    const body = (await res.json()) as Record<string, any>;
    for (const item of body[key] ?? []) out.push(item);
    pageToken = body.nextPageToken;
    if (!pageToken) break;
  }
  return out;
}

const orgSchool = (): Org => ({ provider: PROVIDER, sourcedId: GC_SCHOOL_SOURCED_ID, status: "active", name: "Google Classroom", type: "school" });

/** A Google course → a canonical Course + Class (the class is the unit learners enrol in). */
export function mapGoogleCourse(c: Record<string, any>): { course: Course; klass: Class } {
  const title = [c.name, c.section].filter(Boolean).join(" · ") || c.name || "Course";
  const courseSourcedId = `gc-course-${c.id}`;
  return {
    course: { provider: PROVIDER, sourcedId: courseSourcedId, status: "active", title: c.name ?? title, courseCode: c.section, orgSourcedId: GC_SCHOOL_SOURCED_ID },
    klass: {
      provider: PROVIDER,
      sourcedId: String(c.id),
      status: "active",
      title,
      classCode: c.section,
      type: "scheduled",
      courseSourcedId,
      schoolSourcedId: GC_SCHOOL_SOURCED_ID,
      termSourcedIds: [],
    },
  };
}

/** A Google teacher/student record → a canonical User + Enrollment for that course. */
export function mapGoogleMember(
  m: Record<string, any>,
  courseId: string,
  role: Extract<RoleType, "teacher" | "student">,
): { user: User; enrollment: Enrollment } {
  const profile = m.profile ?? {};
  const name = profile.name ?? {};
  const full: string = name.fullName ?? "";
  const parts = full.trim().split(/\s+/);
  const givenName = name.givenName ?? parts[0] ?? "";
  const familyName = name.familyName ?? (parts.length > 1 ? parts.slice(1).join(" ") : "");
  const userId = String(m.userId);
  return {
    user: {
      provider: PROVIDER,
      sourcedId: userId,
      status: "active",
      enabled: true,
      givenName,
      familyName,
      email: profile.emailAddress,
      roles: [role],
      primaryRole: role,
      orgSourcedIds: [GC_SCHOOL_SOURCED_ID],
    },
    enrollment: {
      provider: PROVIDER,
      sourcedId: `${courseId}-${userId}`,
      status: "active",
      classSourcedId: String(courseId),
      schoolSourcedId: GC_SCHOOL_SOURCED_ID,
      userSourcedId: userId,
      role,
    },
  };
}

/** Pure: assemble a canonical snapshot from raw Google courses + per-course members. Deduped. */
export function buildSnapshot(
  courses: Array<Record<string, any>>,
  membersByCourse: Record<string, { teachers: Array<Record<string, any>>; students: Array<Record<string, any>> }>,
): RosterSnapshot {
  const snap = emptySnapshot(PROVIDER);
  snap.orgs.push(orgSchool());
  const usersById = new Map<string, User>();
  for (const c of courses) {
    const { course, klass } = mapGoogleCourse(c);
    snap.courses.push(course);
    snap.classes.push(klass);
    const members = membersByCourse[String(c.id)] ?? { teachers: [], students: [] };
    for (const [role, list] of [["teacher", members.teachers] as const, ["student", members.students] as const]) {
      for (const m of list ?? []) {
        const { user, enrollment } = mapGoogleMember(m, String(c.id), role);
        const existing = usersById.get(user.sourcedId);
        if (existing) {
          // Same person across courses: merge roles, keep teacher as primary if seen.
          if (!existing.roles.includes(role)) existing.roles.push(role);
          if (role === "teacher") existing.primaryRole = "teacher";
        } else {
          usersById.set(user.sourcedId, user);
        }
        snap.enrollments.push(enrollment);
      }
    }
  }
  snap.users.push(...usersById.values());
  return snap;
}

/** Fetch + map a full Google Classroom roster into the canonical snapshot. */
export async function extractGoogleClassroom(cfg: GoogleClassroomConfig, fetchImpl: FetchFn = fetch): Promise<RosterSnapshot> {
  const courses = await fetchAllGoogle(cfg, "/courses?courseStates=ACTIVE", "courses", fetchImpl);
  const membersByCourse: Record<string, { teachers: Array<Record<string, any>>; students: Array<Record<string, any>> }> = {};
  for (const c of courses) {
    const id = String(c.id);
    const teachers = await fetchAllGoogle(cfg, `/courses/${id}/teachers`, "teachers", fetchImpl);
    const students = await fetchAllGoogle(cfg, `/courses/${id}/students`, "students", fetchImpl);
    membersByCourse[id] = { teachers, students };
  }
  return buildSnapshot(courses, membersByCourse);
}
