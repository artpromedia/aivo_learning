/**
 * PowerSchool SIS roster extractor (normalized SIS shape).
 *
 * Mirrors the nested response shapes the PowerSchool sync handler reads from
 * the core /ws/v1 district resources:
 *   - `GET /ws/v1/district/student`  → `{ students: { student: [...] } }`
 *   - `GET /ws/v1/district/staff`    → `{ staffs: { staff: [...] } }`
 *   - `GET /ws/v1/district/section`  → `{ sections: { section: [...] } }`
 * PowerSchool collapses single-row collections to a bare object, so every
 * collection is normalized through `asArray`. School numbers appear on
 * students (`school_enrollment.school_number`), staff
 * (`school_affiliations.school_affiliation[].school_number`) and sections
 * (`school_id`) but no names, so schools are derived from the distinct ids
 * (placeholder names) with a synthetic fallback for id-less rows. These
 * endpoints expose no section membership, so `enrollments` stays empty.
 * Output is the `NormalizedRosterExport` shape `enqueueSisImportJob`
 * consumes directly. `fetch` is injectable for tests.
 */
import type {
  NormalizedRosterExport,
  SisClass,
  SisSchool,
  SisStudent,
  SisTeacher,
} from "../../services/sis-provider-interface.js";

/** Anchors rows whose payload carries no school number. */
export const POWERSCHOOL_FALLBACK_SCHOOL_ID = "powerschool-school";

export interface PowerSchoolConfig {
  /** PowerSchool server base URL, e.g. https://ps.district.org */
  host: string;
  accessToken: string;
}

type FetchLike = (url: string, init?: any) => Promise<any>;

/** PowerSchool returns a bare object for single-row collections. */
function asArray(value: unknown): Array<Record<string, any>> {
  if (value == null) return [];
  return Array.isArray(value) ? value : [value as Record<string, any>];
}

function schoolIdOf(raw: unknown): string {
  return raw != null && String(raw) !== "" ? String(raw) : POWERSCHOOL_FALLBACK_SCHOOL_ID;
}

/** Pure: raw district student/staff/section payloads → normalized SIS export. */
export function buildPowerSchoolExport(
  studentsData: Record<string, any>,
  staffData: Record<string, any>,
  sectionsData: Record<string, any>,
): NormalizedRosterExport {
  const teachers: SisTeacher[] = [];
  const students: SisStudent[] = [];
  const classes: SisClass[] = [];
  const schoolIds = new Set<string>();

  for (const s of asArray(studentsData?.students?.student)) {
    const externalId = String(s.id ?? s.local_id ?? "");
    if (!externalId) continue;
    const name = s.name || {};
    const school = schoolIdOf(s.school_enrollment?.school_number);
    schoolIds.add(school);
    students.push({
      externalId,
      givenName: name.first_name ?? "",
      familyName: name.last_name ?? "",
      schoolExternalId: school,
      grade:
        s.school_enrollment?.grade_level != null
          ? String(s.school_enrollment.grade_level)
          : undefined,
    });
  }

  for (const t of asArray(staffData?.staffs?.staff)) {
    const externalId = String(t.id ?? t.local_id ?? "");
    if (!externalId) continue;
    const name = t.name || {};
    const school = schoolIdOf(
      t.school_affiliations?.school_affiliation?.[0]?.school_number,
    );
    schoolIds.add(school);
    teachers.push({
      externalId,
      givenName: name.first_name ?? "",
      familyName: name.last_name ?? "",
      email: t.emails?.work_email || undefined,
      schoolExternalIds: [school],
    });
  }

  for (const sec of asArray(sectionsData?.sections?.section)) {
    const externalId = String(sec.id ?? "");
    if (!externalId) continue;
    const school = schoolIdOf(sec.school_id);
    schoolIds.add(school);
    classes.push({
      externalId,
      name: sec.section_number != null ? String(sec.section_number) : "Section",
      schoolExternalId: school,
      teacherExternalIds: sec.staff_id != null ? [String(sec.staff_id)] : [],
    });
  }

  const schools: SisSchool[] = [...schoolIds].map((id) => ({
    externalId: id,
    // The district resources return school numbers only; placeholder names keep rows importable.
    name: id === POWERSCHOOL_FALLBACK_SCHOOL_ID ? "PowerSchool" : `School ${id}`,
  }));

  return { schools, teachers, students, classes, enrollments: [] };
}

/** Fetch + map a PowerSchool district roster into the normalized SIS export. */
export async function extractPowerSchool(
  cfg: PowerSchoolConfig,
  fetchImpl: FetchLike = fetch,
): Promise<NormalizedRosterExport> {
  const host = cfg.host.replace(/\/$/, "");
  const headers = { Authorization: `Bearer ${cfg.accessToken}`, Accept: "application/json" };

  const studentsRes = await fetchImpl(`${host}/ws/v1/district/student?pagesize=200`, { headers });
  if (!studentsRes.ok) {
    throw new Error(`PowerSchool student fetch failed: ${studentsRes.status}`);
  }
  const studentsData = (await studentsRes.json()) as Record<string, any>;

  // Staff and sections are best-effort (students alone still yield a useful import).
  let staffData: Record<string, any> = {};
  const staffRes = await fetchImpl(`${host}/ws/v1/district/staff?pagesize=200`, { headers });
  if (staffRes.ok) staffData = (await staffRes.json()) as Record<string, any>;

  let sectionsData: Record<string, any> = {};
  const sectionsRes = await fetchImpl(`${host}/ws/v1/district/section?pagesize=200`, { headers });
  if (sectionsRes.ok) sectionsData = (await sectionsRes.json()) as Record<string, any>;

  return buildPowerSchoolExport(studentsData, staffData, sectionsData);
}
