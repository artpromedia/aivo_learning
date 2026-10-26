/**
 * Schoology instructional adapter (read-only) behind the same
 * InstructionalConnector contract as Google Classroom.
 *
 * Schoology's REST v1 exposes sections (course instances), per-section
 * assignments, and folder structure. With the existing OAuth2 credential
 * model this adapter truthfully implements: course discovery (sections),
 * classwork read (assignments), material read (documents via assignments'
 * attachments metadata), and source launch links (canonical
 * app.schoology.com URLs), and (IX03) the section calendar: terms from the
 * section's grading periods, all-day section events as closure candidates.
 * NOT implemented — reported NOT_SUPPORTED, never
 * faked: topic sync (folders need per-item traversal we don't do yet),
 * submission read (revision/grade item semantics differ per deployment),
 * change notifications, and all write-back. A connection whose district
 * only granted roster scopes stays honestly ROSTER_ONLY.
 *
 * @see https://developers.schoology.com/api-documentation/rest-api-v1/
 */
import {
  InstructionalError,
  MAX_CALENDAR_TERMS,
  calendarDate,
  finalizeCalendar,
  safeUrl,
  sanitizeText,
  type ConnectorContext,
  type CoursePage,
  type InstructionalCalendar,
  type InstructionalCalendarEvent,
  type InstructionalCalendarTerm,
  type InstructionalCapability,
  type InstructionalClasswork,
  type InstructionalConnector,
  type InstructionalCourse,
  type InstructionalCursor,
  type InstructionalDelta,
  type InstructionalSubmission,
  type InstructionalTopic,
  type SubmissionPage,
  type SubmissionQuery,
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

/**
 * Folder traversal bounds — Schoology course folders are a tree; we walk it
 * breadth-first with hard caps so a pathological course can never wedge a
 * sync run.
 */
const FOLDER_MAX_DEPTH = 3;
const FOLDER_MAX_COUNT = 50;

/** One folder-item row from GET /courses/{id}/folder/{folderId}. */
export interface SchoologyFolderItem {
  id: string | number;
  title?: string;
  type?: string;
  body?: string;
  location?: string;
}

/**
 * Walk a course's folder tree (bounded BFS). Returns the folders as topics
 * plus an item→folder association for assignments and the non-assignment
 * materials encountered. Failures on any folder are tolerated — the course
 * still syncs, just without that branch's topics.
 */
export async function walkSchoologyFolders(
  ctx: ConnectorContext,
  courseId: string,
): Promise<{
  topics: InstructionalTopic[];
  assignmentFolder: Map<string, string>;
  materials: Array<{ item: SchoologyFolderItem; folderId: string }>;
}> {
  const topics: InstructionalTopic[] = [];
  const assignmentFolder = new Map<string, string>();
  const materials: Array<{ item: SchoologyFolderItem; folderId: string }> = [];
  const queue: Array<{ folderId: string; depth: number }> = [{ folderId: "0", depth: 0 }];
  const seen = new Set<string>(["0"]);
  let position = 0;

  while (queue.length > 0 && topics.length < FOLDER_MAX_COUNT) {
    const { folderId, depth } = queue.shift()!;
    let body: any;
    try {
      body = await sgyRequest(
        ctx,
        `/courses/${encodeURIComponent(courseId)}/folder/${encodeURIComponent(folderId)}`,
      );
    } catch {
      continue; // A missing/forbidden folder never fails the course.
    }
    const items: SchoologyFolderItem[] = Array.isArray(body?.["folder-item"]) ? body["folder-item"] : [];
    for (const item of items) {
      const id = String(item.id ?? "");
      if (!id) continue;
      const type = String(item.type ?? "");
      if (type === "folder") {
        if (!seen.has(id) && depth < FOLDER_MAX_DEPTH) {
          seen.add(id);
          queue.push({ folderId: id, depth: depth + 1 });
        }
        topics.push({
          externalId: id,
          title: sanitizeText(item.title, 500) ?? "Folder",
          position: position++,
        });
      } else if (type === "assignment" || type === "assessment") {
        if (folderId !== "0") assignmentFolder.set(id, folderId);
      } else {
        materials.push({ item, folderId });
      }
    }
  }
  return { topics, assignmentFolder, materials };
}

/** A non-assignment folder item → MATERIAL classwork (metadata + section link). */
export function mapSchoologyFolderMaterial(
  entry: { item: SchoologyFolderItem; folderId: string },
  sectionId: string,
): InstructionalClasswork {
  const { item, folderId } = entry;
  return {
    externalId: `material-${item.id}`,
    itemKind: "MATERIAL",
    title: sanitizeText(item.title, 500) ?? "Material",
    description: sanitizeText(item.body),
    sourceState: "PUBLISHED",
    assigneeMode: "ALL_LEARNERS",
    topicExternalId: folderId !== "0" ? folderId : undefined,
    // Folder items expose an API `location`, not a web URL — the section's
    // materials page is the canonical, always-valid launch target.
    alternateUrl: safeUrl(`${WEB_BASE}/course/${sectionId}/materials`),
    attachments: [],
  };
}

/** Latest revision per learner from a submissions page (GET …/submissions/{id}/). */
export function reduceSchoologyRevisions(
  revisions: Array<Record<string, any>>,
  gradeItemId: string,
): InstructionalSubmission[] {
  const latestByUid = new Map<string, Record<string, any>>();
  for (const rev of revisions) {
    const uid = String(rev.uid ?? "");
    if (!uid) continue;
    const prior = latestByUid.get(uid);
    if (!prior || Number(rev.created ?? 0) >= Number(prior.created ?? 0)) {
      latestByUid.set(uid, rev);
    }
  }
  return [...latestByUid.values()].map((rev) => ({
    externalId: `${gradeItemId}:${String(rev.uid)}`,
    classworkExternalId: gradeItemId,
    learnerExternalId: String(rev.uid),
    // draft=1 → still being written (CREATED); otherwise the revision IS the
    // turn-in. Grades are not read here — Schoology grades live on a
    // separate endpoint and are out of scope for the submission mirror.
    sourceState: String(rev.draft) === "1" ? "CREATED" : "TURNED_IN",
    late: rev.late != null ? String(rev.late) === "1" : undefined,
    submittedAt:
      rev.created != null ? new Date(Number(rev.created) * 1000).toISOString() : undefined,
    sourceUpdatedAt:
      rev.created != null ? new Date(Number(rev.created) * 1000).toISOString() : undefined,
    alternateUrl: safeUrl(`${WEB_BASE}/assignment/${gradeItemId}`),
    attachments: [],
  }));
}

async function listSectionAssignmentIds(ctx: ConnectorContext, sectionId: string): Promise<string[]> {
  const ids: string[] = [];
  let start = 0;
  for (;;) {
    const body = await sgyRequest(
      ctx,
      `/sections/${encodeURIComponent(sectionId)}/assignments?limit=${PAGE_LIMIT}&start=${start}`,
    );
    const rows: any[] = Array.isArray(body?.assignment) ? body.assignment : [];
    ids.push(...rows.map((a) => String(a.id)));
    if (rows.length < PAGE_LIMIT) break;
    start += PAGE_LIMIT;
  }
  return ids;
}

/**
 * IX03 — one Schoology grading period (GET /gradingperiods/{id}) → a term.
 * `start`/`end` are plain YYYY-MM-DD days. Reads id, title, start, end only.
 */
export function mapSchoologyGradingPeriod(p: Record<string, any>): InstructionalCalendarTerm | null {
  const startDate = calendarDate(p.start);
  const endDate = calendarDate(p.end);
  if (!startDate || !endDate || p.id == null) return null;
  return { title: sanitizeText(p.title, 255) ?? null, startDate, endDate, externalRef: String(p.id) };
}

/**
 * IX03 — one section event → a closure candidate. Only all-day ("1") titled
 * events survive; the span ends on `end`'s day when `has_end` is "1", else
 * it is one day. Reads id, title, start, has_end, end, all_day only.
 */
export function mapSchoologyEvent(e: Record<string, any>): InstructionalCalendarEvent | null {
  if (String(e.all_day) !== "1" || e.id == null) return null;
  const title = sanitizeText(e.title, 500);
  const startDate = calendarDate(e.start);
  if (!title || !startDate) return null;
  const endDate = String(e.has_end) === "1" ? calendarDate(e.end) : startDate;
  if (!endDate) return null;
  return { title, startDate, endDate, externalRef: String(e.id) };
}

/** Section `grading_periods`: an id array (string or number ids). */
function gradingPeriodIds(section: Record<string, any>): string[] {
  const raw = section?.grading_periods;
  const ids = Array.isArray(raw) ? raw : [];
  return [...new Set(ids.map((id) => String(id ?? "").trim()).filter((id) => id !== ""))];
}

/** Hard cap on start-paged event reads so a pathological section terminates. */
const EVENT_MAX_PAGES = 25;

export const schoologyInstructional: InstructionalConnector = {
  provider: "schoology",

  implementedCapabilities(): readonly InstructionalCapability[] {
    // CHANGE_NOTIFICATIONS, SUBMISSION_WRITE, GRADE_WRITEBACK remain absent
    // on purpose — Schoology exposes no public change feed and no write
    // path exists here; they resolve NOT_SUPPORTED. Topics come from the
    // course folder tree; submissions from the per-grade-item revisions
    // endpoint (read-only mirror).
    return [
      "COURSE_DISCOVERY",
      "TOPIC_SYNC",
      "CLASSWORK_READ",
      "MATERIAL_READ",
      "SUBMISSION_READ",
      "SOURCE_LAUNCH_LINK",
      "CALENDAR_READ",
    ];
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

    // Assignments (paged).
    const rawAssignments: any[] = [];
    let start = 0;
    for (;;) {
      const body = await sgyRequest(ctx, `/sections/${section}/assignments?limit=${PAGE_LIMIT}&start=${start}`);
      const rows: any[] = Array.isArray(body?.assignment) ? body.assignment : [];
      rawAssignments.push(...rows);
      if (rows.length < PAGE_LIMIT) break;
      start += PAGE_LIMIT;
    }

    // Topics + materials from the course folder tree. Folders hang off the
    // parent COURSE, so resolve the section's course_id first; every step
    // is tolerated — a deployment that denies folder reads still syncs
    // assignments (topics simply stay empty, as before).
    let topics: InstructionalTopic[] = [];
    let assignmentFolder = new Map<string, string>();
    let folderMaterials: InstructionalClasswork[] = [];
    try {
      const sectionDetail = await sgyRequest(ctx, `/sections/${section}`);
      const courseId = sectionDetail?.course_id != null ? String(sectionDetail.course_id) : null;
      if (courseId) {
        const walked = await walkSchoologyFolders(ctx, courseId);
        topics = walked.topics;
        assignmentFolder = walked.assignmentFolder;
        folderMaterials = walked.materials.map((entry) => mapSchoologyFolderMaterial(entry, externalCourseId));
      }
    } catch {
      // Section detail or folder walk unavailable — assignments still sync.
    }

    const classwork: InstructionalClasswork[] = [
      ...rawAssignments.map((a) => {
        const mapped = mapSchoologyAssignment(a, externalCourseId);
        const folder = assignmentFolder.get(String(a.id));
        return folder ? { ...mapped, topicExternalId: folder } : mapped;
      }),
      ...folderMaterials,
    ];

    return {
      topics,
      classwork,
      complete: true,
      nextCursor: { updatedAfter: new Date().toISOString() },
    };
  },

  /**
   * Read-only submission mirror via the per-grade-item revisions endpoint.
   * Cursor format `${assignmentIndex}:${start}` walks every assignment of
   * the section across calls; a grade item the grant cannot read is skipped
   * (partial truth beats a failed course).
   */
  async listLearnerSubmissions(ctx: ConnectorContext, input: SubmissionQuery): Promise<SubmissionPage> {
    const section = input.externalCourseId;
    const targeted = input.classworkExternalId;

    if (targeted) {
      const startAt = input.cursor ? Number(input.cursor) : 0;
      const body = await sgyRequest(
        ctx,
        `/sections/${encodeURIComponent(section)}/submissions/${encodeURIComponent(targeted)}/?limit=${PAGE_LIMIT}&start=${startAt}`,
      );
      const revisions: any[] = Array.isArray(body?.revision) ? body.revision : [];
      return {
        submissions: reduceSchoologyRevisions(revisions, targeted),
        nextCursor: revisions.length === PAGE_LIMIT ? String(startAt + PAGE_LIMIT) : undefined,
      };
    }

    const [aIdxRaw, startRaw] = (input.cursor ?? "0:0").split(":");
    const aIdx = Number(aIdxRaw) || 0;
    const startAt = Number(startRaw) || 0;
    const assignmentIds = await listSectionAssignmentIds(ctx, section);
    if (aIdx >= assignmentIds.length) return { submissions: [] };

    const gradeItemId = assignmentIds[aIdx];
    let revisions: any[] = [];
    let readable = true;
    try {
      const body = await sgyRequest(
        ctx,
        `/sections/${encodeURIComponent(section)}/submissions/${encodeURIComponent(gradeItemId)}/?limit=${PAGE_LIMIT}&start=${startAt}`,
      );
      revisions = Array.isArray(body?.revision) ? body.revision : [];
    } catch (err) {
      if (err instanceof InstructionalError && (err.code === "SCOPE_MISSING" || err.code === "NOT_FOUND")) {
        readable = false; // Skip this grade item, keep walking the rest.
      } else {
        throw err;
      }
    }

    const morePages = readable && revisions.length === PAGE_LIMIT;
    const nextCursor = morePages
      ? `${aIdx}:${startAt + PAGE_LIMIT}`
      : aIdx + 1 < assignmentIds.length
        ? `${aIdx + 1}:0`
        : undefined;
    return {
      submissions: readable ? reduceSchoologyRevisions(revisions, gradeItemId) : [],
      nextCursor,
    };
  },

  /**
   * IX03 — the section's term + break dates: its grading periods (one read
   * per id; an unreadable period is skipped and warned) and its all-day
   * events (start-paged like the assignment listing). Schoology states no
   * zone on these resources, so `timezone` is null and brain-svc applies its
   * default. An events 403 keeps the terms and says so.
   */
  async fetchCourseCalendar(ctx: ConnectorContext, externalCourseId: string): Promise<InstructionalCalendar> {
    const section = encodeURIComponent(externalCourseId);
    const warnings: string[] = [];
    const sectionBody = (await sgyRequest(ctx, `/sections/${section}`)) ?? {};

    // Read at most twice the kept cap: enough to sort and keep the first 12.
    const ids = gradingPeriodIds(sectionBody);
    if (ids.length > MAX_CALENDAR_TERMS * 2) warnings.push("terms_truncated");
    const terms: InstructionalCalendarTerm[] = [];
    for (const id of ids.slice(0, MAX_CALENDAR_TERMS * 2)) {
      try {
        const period = await sgyRequest(ctx, `/gradingperiods/${encodeURIComponent(id)}`);
        const term = mapSchoologyGradingPeriod(period ?? {});
        if (term) terms.push(term);
      } catch (err) {
        if (!(err instanceof InstructionalError && (err.code === "SCOPE_MISSING" || err.code === "NOT_FOUND"))) throw err;
        if (!warnings.includes("grading_period_unreadable")) warnings.push("grading_period_unreadable");
      }
    }

    const events: InstructionalCalendarEvent[] = [];
    try {
      let start = 0;
      for (let page = 0; ; page += 1) {
        if (page >= EVENT_MAX_PAGES) {
          warnings.push("events_truncated");
          break;
        }
        const body = await sgyRequest(ctx, `/sections/${section}/events?limit=${PAGE_LIMIT}&start=${start}`);
        const rows: any[] = Array.isArray(body?.event) ? body.event : [];
        for (const row of rows) {
          const mapped = mapSchoologyEvent(row);
          if (mapped) events.push(mapped);
        }
        if (rows.length < PAGE_LIMIT) break;
        start += PAGE_LIMIT;
      }
    } catch (err) {
      if (!(err instanceof InstructionalError && err.code === "SCOPE_MISSING")) throw err;
      events.length = 0;
      warnings.push("calendar_events_forbidden");
    }

    return finalizeCalendar({
      externalCourseId,
      timezone: null,
      termsFrom: terms.length > 0 ? "grading_periods" : "none",
      terms,
      events,
      warnings,
    });
  },
};
