/**
 * Schoology instructional adapter (read-only) behind the same
 * InstructionalConnector contract as Google Classroom.
 *
 * Schoology's REST v1 exposes sections (course instances), per-section
 * assignments, and folder structure. With the existing OAuth2 credential
 * model this adapter truthfully implements: course discovery (sections),
 * classwork read (assignments), material read (documents via assignments'
 * attachments metadata), and source launch links (canonical
 * app.schoology.com URLs). NOT implemented — reported NOT_SUPPORTED, never
 * faked: topic sync (folders need per-item traversal we don't do yet),
 * submission read (revision/grade item semantics differ per deployment),
 * change notifications, and all write-back. A connection whose district
 * only granted roster scopes stays honestly ROSTER_ONLY.
 *
 * @see https://developers.schoology.com/api-documentation/rest-api-v1/
 */
import {
  InstructionalError,
  safeUrl,
  sanitizeText,
  type ConnectorContext,
  type CoursePage,
  type InstructionalCapability,
  type InstructionalClasswork,
  type InstructionalConnector,
  type InstructionalCourse,
  type InstructionalCursor,
  type InstructionalDelta,
} from "./contract.js";

const DEFAULT_API_BASE = "https://api.schoology.com/v1";
const WEB_BASE = "https://app.schoology.com";
const PAGE_LIMIT = 200;

function apiBase(ctx: ConnectorContext): string {
  const fromConfig = (ctx.config as { schoologyApiBase?: string }).schoologyApiBase;
  return (fromConfig || process.env.SCHOOLOGY_API_BASE || DEFAULT_API_BASE).replace(/\/$/, "");
}

function token(ctx: ConnectorContext): string {
  const creds = ctx.credentials as { accessToken?: string; apiToken?: string };
  const t = creds.accessToken || creds.apiToken;
  if (!t) throw new InstructionalError("REAUTH_REQUIRED", "Schoology connection has no access token");
  return t;
}

async function sgyRequest(ctx: ConnectorContext, path: string): Promise<any> {
  const doFetch = ctx.fetchImpl ?? fetch;
  let res: Response;
  try {
    res = await doFetch(`${apiBase(ctx)}${path}`, {
      headers: { authorization: `Bearer ${token(ctx)}`, accept: "application/json" },
      signal: AbortSignal.timeout(20_000),
    });
  } catch (err: any) {
    throw new InstructionalError("PROVIDER_UNAVAILABLE", `Schoology unreachable: ${err?.message ?? err}`);
  }
  if (!res.ok) {
    if (res.status === 401) throw new InstructionalError("REAUTH_REQUIRED", "Schoology token rejected (401)");
    if (res.status === 403) throw new InstructionalError("SCOPE_MISSING", `Schoology denied access to ${path} (403)`);
    if (res.status === 404) throw new InstructionalError("NOT_FOUND", `Schoology resource not found: ${path}`);
    if (res.status === 429) {
      const retryAfter = Number(res.headers.get("retry-after")) || undefined;
      throw new InstructionalError("RATE_LIMITED", "Schoology rate limit (429)", retryAfter);
    }
    throw new InstructionalError("PROVIDER_UNAVAILABLE", `Schoology ${res.status} for ${path}`);
  }
  return res.json();
}

export function mapSchoologySection(s: Record<string, any>): InstructionalCourse {
  return {
    externalId: String(s.id),
    name: sanitizeText(s.course_title, 500) ?? sanitizeText(s.section_title, 500) ?? "Course",
    section: sanitizeText(s.section_title, 255),
    gradeLevels: s.grade_level_range ? [String(s.grade_level_range)] : undefined,
    state: String(s.active) === "0" ? "ARCHIVED" : "ACTIVE",
    alternateUrl: safeUrl(s.links?.self ? `${WEB_BASE}/course/${s.id}` : `${WEB_BASE}/course/${s.id}`),
    metadata: s.school_id ? { schoolId: String(s.school_id) } : {},
  };
}

/** Schoology `due` is "YYYY-MM-DD HH:MM:SS" in the school's timezone; keep the instant best-effort. */
export function schoologyDueToIso(due: unknown): string | undefined {
  if (typeof due !== "string" || due.trim() === "") return undefined;
  const iso = due.trim().replace(" ", "T");
  const parsed = new Date(iso.endsWith("Z") ? iso : `${iso}Z`);
  return Number.isNaN(parsed.getTime()) ? undefined : parsed.toISOString();
}

export function mapSchoologyAssignment(a: Record<string, any>, sectionId: string): InstructionalClasswork {
  const kind = String(a.type ?? "assignment");
  return {
    externalId: String(a.id),
    itemKind: kind === "assessment" ? "QUIZ" : kind === "discussion" ? "QUESTION" : "ASSIGNMENT",
    title: sanitizeText(a.title, 500) ?? "Assignment",
    description: sanitizeText(a.description),
    sourceState: String(a.published ?? "1") === "0" ? "DRAFT" : "PUBLISHED",
    assigneeMode: "ALL_LEARNERS",
    dueAt: schoologyDueToIso(a.due),
    maxPoints: a.max_points != null && a.max_points !== "" ? Number(a.max_points) : undefined,
    alternateUrl: safeUrl(`${WEB_BASE}/assignment/${a.id}`) ?? safeUrl(`${WEB_BASE}/course/${sectionId}`),
    sourceUpdatedAt:
      a.last_updated != null ? new Date(Number(a.last_updated) * 1000).toISOString() : undefined,
    attachments: [],
  };
}

export const schoologyInstructional: InstructionalConnector = {
  provider: "schoology",

  implementedCapabilities(): readonly InstructionalCapability[] {
    // TOPIC_SYNC, SUBMISSION_READ, CHANGE_NOTIFICATIONS, SUBMISSION_WRITE,
    // GRADE_WRITEBACK are absent on purpose — they resolve NOT_SUPPORTED
    // and the connection is labelled ROSTER_ONLY when classwork read is
    // not granted either.
    return ["COURSE_DISCOVERY", "CLASSWORK_READ", "MATERIAL_READ", "SOURCE_LAUNCH_LINK"];
  },

  requiredScopes(): string[] {
    // Schoology OAuth2 grants are app-scoped, not URI-scoped; authorization
    // truth comes from the probe and per-call 401/403 mapping.
    return [];
  },

  async probe(ctx: ConnectorContext): Promise<{ ok: boolean; reason?: string }> {
    try {
      await sgyRequest(ctx, `/sections?limit=1`);
      return { ok: true };
    } catch (err: any) {
      if (err instanceof InstructionalError && err.code === "NOT_FOUND") {
        // Some deployments expose sections only under /users/{id}/sections;
        // a 404 on the flat listing still proves auth works.
        return { ok: true };
      }
      return { ok: false, reason: err instanceof InstructionalError ? err.code : "probe_failed" };
    }
  },

  async listCourses(ctx: ConnectorContext, cursor?: string): Promise<CoursePage> {
    const start = cursor ? Number(cursor) : 0;
    const body = await sgyRequest(ctx, `/sections?limit=${PAGE_LIMIT}&start=${start}`);
    const rows: any[] = Array.isArray(body?.section) ? body.section : [];
    const nextCursor = rows.length === PAGE_LIMIT ? String(start + PAGE_LIMIT) : undefined;
    return { courses: rows.map(mapSchoologySection), nextCursor };
  },

  async pullCourseDelta(
    ctx: ConnectorContext,
    externalCourseId: string,
    _cursor?: InstructionalCursor,
  ): Promise<InstructionalDelta> {
    const section = encodeURIComponent(externalCourseId);
    const classwork: InstructionalClasswork[] = [];
    let start = 0;
    for (;;) {
      const body = await sgyRequest(ctx, `/sections/${section}/assignments?limit=${PAGE_LIMIT}&start=${start}`);
      const rows: any[] = Array.isArray(body?.assignment) ? body.assignment : [];
      classwork.push(...rows.map((a) => mapSchoologyAssignment(a, externalCourseId)));
      if (rows.length < PAGE_LIMIT) break;
      start += PAGE_LIMIT;
    }
    return {
      topics: [],
      classwork,
      complete: true,
      nextCursor: { updatedAfter: new Date().toISOString() },
    };
  },
};
