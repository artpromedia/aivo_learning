/**
 * Schoology roster extractor (normalized SIS shape).
 *
 * Mirrors the request/response shapes the Schoology sync handler uses:
 * `GET /v1/users?limit=200` (`{ teacher_role_id, user: [{ uid|id, role_id,
 * name_display|name_first/name_last, primary_email, grad_year, school_id
 * }] }`) and `GET /v1/sections?limit=200` (`{ section: [{ id,
 * section_title|course_title, school_id }] }`). Role deduction matches the
 * sync path exactly: a user is a teacher iff `role_id` equals the
 * collection's `teacher_role_id`; everyone else is a student. These
 * endpoints return school ids but no school names and no section
 * membership, so schools are derived from the distinct ids (placeholder
 * names) with a synthetic fallback for id-less rows, and `enrollments`
 * stays empty. Output is the `NormalizedRosterExport` shape
 * `enqueueSisImportJob` consumes directly. `fetch` is injectable for tests.
 */
import type {
  NormalizedRosterExport,
  SisClass,
  SisSchool,
  SisStudent,
  SisTeacher,
} from "../../services/sis-provider-interface.js";

/** Anchors users/sections whose payload carries no school_id. */
export const SCHOOLOGY_FALLBACK_SCHOOL_ID = "schoology-school";

export interface SchoologyConfig {
  accessToken: string;
  /** Schoology REST base, default https://api.schoology.com/v1 */
  apiBase?: string;
}

type FetchLike = (url: string, init?: any) => Promise<any>;

/** Split a Schoology display name ("Sam Student") into given/family halves. */
function splitName(full: unknown): { givenName: string; familyName: string } {
  const parts = String(full ?? "").trim().split(/\s+/).filter(Boolean);
  return {
    givenName: parts[0] ?? "",
    familyName: parts.length > 1 ? parts.slice(1).join(" ") : "",
  };
}

function schoolIdOf(raw: unknown): string {
  return raw != null && String(raw) !== "" ? String(raw) : SCHOOLOGY_FALLBACK_SCHOOL_ID;
}

/** Pure: raw /v1/users + /v1/sections payloads → normalized SIS export. */
export function buildSchoologyExport(
  usersData: Record<string, any>,
  sectionsData: Record<string, any>,
): NormalizedRosterExport {
  const teachers: SisTeacher[] = [];
  const students: SisStudent[] = [];
  const classes: SisClass[] = [];
  const schoolIds = new Set<string>();

  for (const u of usersData?.user ?? []) {
    const externalId = String(u.uid ?? u.id ?? "");
    if (!externalId) continue;
    const school = schoolIdOf(u.school_id);
    schoolIds.add(school);
    const name =
      u.name_first || u.name_last
        ? { givenName: u.name_first ?? "", familyName: u.name_last ?? "" }
        : splitName(u.name_display);
    // Same deduction the sync path uses: role_id === teacher_role_id → teacher.
    const isTeacher =
      u.role_id != null && String(u.role_id) === String(usersData.teacher_role_id);
    if (isTeacher) {
      teachers.push({
        externalId,
        givenName: name.givenName,
        familyName: name.familyName,
        email: u.primary_email || undefined,
        schoolExternalIds: [school],
      });
    } else {
      students.push({
        externalId,
        givenName: name.givenName,
        familyName: name.familyName,
        schoolExternalId: school,
        grade: u.grad_year != null ? String(u.grad_year) : undefined,
      });
    }
  }

  for (const s of sectionsData?.section ?? []) {
    const externalId = String(s.id ?? "");
    if (!externalId) continue;
    const school = schoolIdOf(s.school_id);
    schoolIds.add(school);
    classes.push({
      externalId,
      name: s.section_title || s.course_title || "Section",
      schoolExternalId: school,
      // /v1/sections carries no teacher refs; membership needs per-section pulls.
      teacherExternalIds: [],
    });
  }

  const schools: SisSchool[] = [...schoolIds].map((id) => ({
    externalId: id,
    // The list endpoints return ids only; a placeholder name keeps the row importable.
    name: id === SCHOOLOGY_FALLBACK_SCHOOL_ID ? "Schoology" : `School ${id}`,
  }));

  return { schools, teachers, students, classes, enrollments: [] };
}

/** Fetch + map a Schoology roster into the normalized SIS export. */
export async function extractSchoology(
  cfg: SchoologyConfig,
  fetchImpl: FetchLike = fetch,
): Promise<NormalizedRosterExport> {
  const base = (cfg.apiBase ?? "https://api.schoology.com/v1").replace(/\/$/, "");
  const headers = { Authorization: `Bearer ${cfg.accessToken}`, Accept: "application/json" };

  const usersRes = await fetchImpl(`${base}/users?limit=200`, { headers });
  if (!usersRes.ok) throw new Error(`Schoology users fetch failed: ${usersRes.status}`);
  const usersData = (await usersRes.json()) as Record<string, any>;

  // Sections are best-effort (users alone still yield a useful import).
  let sectionsData: Record<string, any> = { section: [] };
  const sectionsRes = await fetchImpl(`${base}/sections?limit=200`, { headers });
  if (sectionsRes.ok) sectionsData = (await sectionsRes.json()) as Record<string, any>;

  return buildSchoologyExport(usersData, sectionsData);
}
