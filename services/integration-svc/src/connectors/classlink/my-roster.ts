/**
 * ClassLink v2 "My" roster extractor (normalized SIS shape).
 *
 * The sibling `index.ts` wraps ClassLink's OneRoster Roster Server (OAuth2
 * client_credentials). This module instead mirrors the request/response
 * shapes the connector SYNC path uses with the launchpad bearer token:
 * `GET /v2/my/users` (flat array of `{ UserId|SourcedId, FirstName,
 * LastName, Email, Role, OrgName, Grade }`) and `GET /v2/my/classes` (flat
 * array of `{ SourcedId|ClassId, Title|ClassName, ... }`). Those endpoints
 * expose no stable org identifier (only a display `OrgName`) and no class
 * membership, so — like the Google Classroom connector's synthetic
 * `gc-school` — every record anchors to ONE synthetic school and
 * `enrollments` stays empty until a OneRoster-scope pull lands. Output is
 * the `NormalizedRosterExport` shape `enqueueSisImportJob` consumes
 * directly. `fetch` is injectable for tests.
 */
import type {
  NormalizedRosterExport,
  SisClass,
  SisStudent,
  SisTeacher,
} from "../../services/sis-provider-interface.js";

/** ClassLink's /v2/my/* endpoints carry no org id — one synthetic school anchors everything. */
export const CLASSLINK_SCHOOL_SOURCED_ID = "classlink-school";

export interface ClassLinkV2Config {
  accessToken: string;
  /** ClassLink node API base, default https://nodeapi.classlink.com */
  baseUrl?: string;
}

type FetchLike = (url: string, init?: any) => Promise<any>;

/** Pure: raw /v2/my/users + /v2/my/classes payloads → normalized SIS export. */
export function buildClassLinkExport(
  users: Array<Record<string, any>>,
  classes: Array<Record<string, any>>,
): NormalizedRosterExport {
  const teachers: SisTeacher[] = [];
  const students: SisStudent[] = [];
  for (const user of Array.isArray(users) ? users : []) {
    const externalId = String(user.UserId ?? user.SourcedId ?? "");
    if (!externalId) continue;
    if (user.Role === "Teacher") {
      teachers.push({
        externalId,
        givenName: user.FirstName ?? "",
        familyName: user.LastName ?? "",
        email: user.Email || undefined,
        schoolExternalIds: [CLASSLINK_SCHOOL_SOURCED_ID],
      });
    } else if (user.Role === "Student") {
      students.push({
        externalId,
        givenName: user.FirstName ?? "",
        familyName: user.LastName ?? "",
        schoolExternalId: CLASSLINK_SCHOOL_SOURCED_ID,
        grade: user.Grade != null ? String(user.Grade) : undefined,
      });
    }
    // Other roles (admin/staff) have no slot in the SIS import shape — skip.
  }

  const sisClasses: SisClass[] = [];
  for (const cls of Array.isArray(classes) ? classes : []) {
    const externalId = String(cls.SourcedId ?? cls.ClassId ?? "");
    if (!externalId) continue;
    sisClasses.push({
      externalId,
      name: cls.Title || cls.ClassName || "Class",
      schoolExternalId: CLASSLINK_SCHOOL_SOURCED_ID,
      // /v2/my/classes carries no teacher refs; membership needs OneRoster scope.
      teacherExternalIds: [],
    });
  }

  return {
    schools: [{ externalId: CLASSLINK_SCHOOL_SOURCED_ID, name: "ClassLink" }],
    teachers,
    students,
    classes: sisClasses,
    enrollments: [],
  };
}

/** Fetch + map a ClassLink /v2/my roster into the normalized SIS export. */
export async function extractClassLinkV2(
  cfg: ClassLinkV2Config,
  fetchImpl: FetchLike = fetch,
): Promise<NormalizedRosterExport> {
  const base = (cfg.baseUrl ?? "https://nodeapi.classlink.com").replace(/\/$/, "");
  const headers = { Authorization: `Bearer ${cfg.accessToken}`, Accept: "application/json" };

  const usersRes = await fetchImpl(`${base}/v2/my/users`, { headers });
  if (!usersRes.ok) throw new Error(`ClassLink users fetch failed: ${usersRes.status}`);
  const users = (await usersRes.json()) as Array<Record<string, any>>;

  // Classes are best-effort (users alone still yield a useful import).
  let classes: Array<Record<string, any>> = [];
  const classesRes = await fetchImpl(`${base}/v2/my/classes`, { headers });
  if (classesRes.ok) classes = (await classesRes.json()) as Array<Record<string, any>>;

  return buildClassLinkExport(users, classes);
}
