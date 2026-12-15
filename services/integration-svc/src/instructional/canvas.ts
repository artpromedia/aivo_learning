/**
 * Canvas LMS instructional adapter (read-only) behind the same
 * InstructionalConnector contract as Google Classroom.
 *
 * Canvas connections authenticate with an unscoped user API token +
 * instance URL (the existing credential model), so "grant coverage" is not
 * scope-based: requiredScopes() is empty and truth comes from the live
 * probe + per-call 401/403 mapping. What the token's user can see in
 * Canvas, this adapter can read; nothing more.
 *
 * Implemented: course discovery, modules→topics, assignments+pages/files/
 * links→classwork, learner submissions (when the token's user may read
 * them), source launch links, and (IX03) the course calendar: terms from
 * the course's grading periods, else its enrollment term, and all-day
 * course calendar events as closure candidates. NOT implemented — and therefore reported
 * NOT_SUPPORTED, never faked: change notifications (Canvas Live Events
 * needs account-level SQS/webhook provisioning outside this credential
 * model), submission write, grade write-back.
 *
 * @see https://canvas.instructure.com/doc/api/
 */
import {
  InstructionalError,
  calendarDate,
  finalizeCalendar,
  instantToCalendarDate,
  safeUrl,
  sanitizeText,
  validTimezone,
  type ConnectorContext,
  type CoursePage,
  type InstructionalAttachment,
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
import { connectorUrlRejection } from "../lib/outbound-guard.js";

const PER_PAGE = 100;

function canvasBase(ctx: ConnectorContext): string {
  const url = (ctx.config as { canvasUrl?: string }).canvasUrl;
  if (!url) throw new InstructionalError("NOT_SUPPORTED", "Canvas instance URL is not configured");
  return url.replace(/\/$/, "");
}

function canvasToken(ctx: ConnectorContext): string {
  const creds = ctx.credentials as { apiToken?: string; accessToken?: string };
  const token = creds.apiToken || creds.accessToken;
  if (!token) throw new InstructionalError("REAUTH_REQUIRED", "Canvas connection has no API token");
  return token;
}

/**
 * R05: resolve a request target against the configured instance origin.
 * Canvas paginates with provider-supplied ABSOLUTE Link URLs; the bearer
 * token must never follow one off the configured origin (credential
 * forwarding), and a misbehaving/compromised response must not be able to
 * steer authenticated requests at arbitrary or internal hosts (SSRF).
 * Same-origin covers scheme+host+port, so an https instance cannot be
 * downgraded to http either.
 */
function resolveCanvasUrl(ctx: ConnectorContext, path: string): string {
  const base = canvasBase(ctx);
  if (!path.startsWith("http")) return `${base}${path}`;
  let target: URL;
  let origin: URL;
  try {
    target = new URL(path);
    origin = new URL(base);
  } catch {
    throw new InstructionalError("PROVIDER_UNAVAILABLE", "Canvas returned an unparseable URL");
  }
  if (target.origin !== origin.origin) {
    throw new InstructionalError(
      "PROVIDER_UNAVAILABLE",
      `Canvas returned an off-origin URL (${target.origin}); refusing to forward credentials`,
    );
  }
  return target.toString();
}

const MAX_REDIRECTS = 3;

async function canvasRequest(ctx: ConnectorContext, path: string): Promise<{ body: any; next?: string }> {
  const doFetch = ctx.fetchImpl ?? fetch;
  let url = resolveCanvasUrl(ctx, path);
  // G-017: the configured instance must be a public https host before the
  // bearer is attached (same-origin then pins every hop to it).
  const rejection = await connectorUrlRejection(canvasBase(ctx));
  if (rejection) {
    throw new InstructionalError(
      "PROVIDER_UNAVAILABLE",
      `Canvas instance URL refused (outbound_url.${rejection}); refusing to forward credentials`,
    );
  }
  let res: Response;
  // Verified manual redirects: each hop is re-validated against the
  // configured origin before the authorized request is re-issued, so a
  // redirect can never carry the bearer token elsewhere.
  for (let hop = 0; ; hop += 1) {
    try {
      res = await doFetch(url, {
        headers: { authorization: `Bearer ${canvasToken(ctx)}`, accept: "application/json" },
        redirect: "manual",
        signal: AbortSignal.timeout(20_000),
      });
    } catch (err: any) {
      throw new InstructionalError("PROVIDER_UNAVAILABLE", `Canvas unreachable: ${err?.message ?? err}`);
    }
    if (res.status < 300 || res.status >= 400) break;
    const location = res.headers.get("location");
    if (!location || hop >= MAX_REDIRECTS) {
      throw new InstructionalError("PROVIDER_UNAVAILABLE", `Canvas redirect could not be followed for ${path}`);
    }
    url = resolveCanvasUrl(ctx, new URL(location, url).toString());
  }
  if (!res.ok) {
    if (res.status === 401) throw new InstructionalError("REAUTH_REQUIRED", "Canvas API token rejected (401)");
    if (res.status === 403) throw new InstructionalError("SCOPE_MISSING", `Canvas denied access to ${path} (403)`);
    if (res.status === 404) throw new InstructionalError("NOT_FOUND", `Canvas resource not found: ${path}`);
    if (res.status === 429) {
      const retryAfter = Number(res.headers.get("retry-after")) || undefined;
      throw new InstructionalError("RATE_LIMITED", "Canvas rate limit (429)", retryAfter);
    }
    throw new InstructionalError("PROVIDER_UNAVAILABLE", `Canvas ${res.status} for ${path}`);
  }
  // Canvas paginates via RFC 5988 Link headers.
  const link = res.headers.get("link") ?? "";
  const nextMatch = /<([^>]+)>;\s*rel="next"/.exec(link);
  return { body: await res.json(), next: nextMatch?.[1] };
}

/** R05: bound pagination — a hostile/looping Link chain must terminate. */
const MAX_PAGES = 1000;

async function canvasPaged(ctx: ConnectorContext, path: string): Promise<any[]> {
  const out: any[] = [];
  const seen = new Set<string>();
  let next: string | undefined = path;
  while (next) {
    if (seen.has(next)) {
      throw new InstructionalError("PROVIDER_UNAVAILABLE", "Canvas pagination cycle detected");
    }
    seen.add(next);
    if (seen.size > MAX_PAGES) {
      throw new InstructionalError("PROVIDER_UNAVAILABLE", "Canvas pagination exceeded the page budget");
    }
    const page = await canvasRequest(ctx, next);
    if (Array.isArray(page.body)) out.push(...page.body);
    next = page.next;
  }
  return out;
}

export function mapCanvasCourse(c: Record<string, any>, base: string): InstructionalCourse {
  return {
    externalId: String(c.id),
    name: sanitizeText(c.name, 500) ?? sanitizeText(c.course_code, 500) ?? "Course",
    section: sanitizeText(c.course_code, 255),
    state:
      c.workflow_state === "available" ? "ACTIVE"
      : c.workflow_state === "completed" ? "ARCHIVED"
      : c.workflow_state === "unpublished" ? "PROVISIONED"
      : "UNKNOWN",
    alternateUrl: safeUrl(`${base}/courses/${c.id}`),
    metadata: {
      ...(sanitizeText(c.syllabus_body) ? { syllabusText: sanitizeText(c.syllabus_body) } : {}),
    },
    sourceCreatedAt: c.created_at,
  };
}

export function mapCanvasModule(m: Record<string, any>): InstructionalTopic {
  return {
    externalId: String(m.id),
    title: sanitizeText(m.name, 500) ?? "Module",
    position: typeof m.position === "number" ? m.position : undefined,
  };
}

export function extractCanvasOverrideStudentIds(overrides: unknown): string[] {
  if (!Array.isArray(overrides)) return [];
  const ids = new Set<string>();
  for (const ov of overrides) {
    if (ov && Array.isArray((ov as any).student_ids)) {
      for (const sid of (ov as any).student_ids) {
        if (sid != null && String(sid).trim() !== "") {
          ids.add(String(sid));
        }
      }
    }
  }
  return [...ids];
}

export function mapCanvasAssignment(
  a: Record<string, any>,
  moduleByAssignment: Map<string, string>,
  overrideStudentIds?: string[],
): InstructionalClasswork {
  const isOverrideOnly = Boolean(a.only_visible_to_overrides);
  const resolvedOverrideIds = isOverrideOnly
    ? (overrideStudentIds ?? extractCanvasOverrideStudentIds(a.overrides))
    : undefined;
  return {
    externalId: `assignment-${a.id}`,
    itemKind: Array.isArray(a.submission_types) && a.submission_types.includes("online_quiz") ? "QUIZ" : "ASSIGNMENT",
    title: sanitizeText(a.name, 500) ?? "Assignment",
    description: sanitizeText(a.description),
    sourceState: a.workflow_state === "published" ? "PUBLISHED" : a.workflow_state === "deleted" ? "DELETED" : "DRAFT",
    assigneeMode: isOverrideOnly ? "INDIVIDUAL" : "ALL_LEARNERS",
    ...(isOverrideOnly ? { assigneeExternalIds: resolvedOverrideIds ?? [] } : {}),
    topicExternalId: moduleByAssignment.get(String(a.id)),
    availableAt: a.unlock_at ?? undefined,
    dueAt: a.due_at ?? undefined,
    maxPoints: typeof a.points_possible === "number" ? a.points_possible : undefined,
    alternateUrl: safeUrl(a.html_url),
    sourceCreatedAt: a.created_at,
    sourceUpdatedAt: a.updated_at,
    attachments: [],
  };
}

/** Non-assignment module items (pages, files, external links) → MATERIAL classwork. */
export function mapCanvasModuleItem(item: Record<string, any>, moduleExternalId: string): InstructionalClasswork | null {
  const type = String(item.type ?? "");
  if (type === "Assignment" || type === "SubHeader") return null; // assignments come from /assignments
  const kindByType: Record<string, InstructionalAttachment["kind"]> = {
    File: "PROVIDER_FILE",
    Page: "LINK",
    ExternalUrl: "LINK",
    ExternalTool: "ADDON",
    Discussion: "LINK",
    Quiz: "LINK",
  };
  const url = safeUrl(item.html_url ?? item.external_url);
  return {
    externalId: `module-item-${item.id}`,
    itemKind: "MATERIAL",
    title: sanitizeText(item.title, 500) ?? "Material",
    sourceState: item.published === false ? "DRAFT" : "PUBLISHED",
    assigneeMode: "ALL_LEARNERS",
    topicExternalId: moduleExternalId,
    alternateUrl: url,
    attachments: url
      ? [{ kind: kindByType[type] ?? "UNKNOWN", externalRef: url, title: sanitizeText(item.title, 500), url, accessState: "READABLE" }]
      : [],
  };
}

const CANVAS_SUBMISSION_STATES: Record<string, InstructionalSubmission["sourceState"]> = {
  unsubmitted: "CREATED",
  submitted: "TURNED_IN",
  graded: "RETURNED",
  pending_review: "TURNED_IN",
};

export function mapCanvasSubmission(s: Record<string, any>): InstructionalSubmission {
  return {
    externalId: String(s.id),
    classworkExternalId: `assignment-${s.assignment_id}`,
    learnerExternalId: String(s.user_id),
    sourceState: CANVAS_SUBMISSION_STATES[String(s.workflow_state)] ?? "NEW",
    late: typeof s.late === "boolean" ? s.late : undefined,
    assignedGrade: typeof s.score === "number" ? s.score : undefined,
    submittedAt: s.submitted_at ?? undefined,
    sourceUpdatedAt: s.graded_at ?? s.submitted_at ?? undefined,
    alternateUrl: safeUrl(s.preview_url),
    attachments: [],
  };
}

/**
 * IX03 — one Canvas grading period → a term, dates in the course's zone
 * (Canvas stores period bounds as instants). Reads id, title, start_date,
 * end_date only.
 */
export function mapCanvasGradingPeriod(
  p: Record<string, any>,
  timezone: string | null,
): InstructionalCalendarTerm | null {
  const startDate = instantToCalendarDate(p.start_date, timezone);
  const endDate = instantToCalendarDate(p.end_date, timezone);
  if (!startDate || !endDate || p.id == null) return null;
  return { title: sanitizeText(p.title, 255) ?? null, startDate, endDate, externalRef: String(p.id) };
}

/**
 * IX03 — the course's enrollment term → one term, only when BOTH bounds are
 * set (Canvas's "Default Term" has null dates and is not a term at all).
 * Reads id, name, start_at, end_at only.
 */
export function mapCanvasEnrollmentTerm(
  term: Record<string, any> | null | undefined,
  timezone: string | null,
): InstructionalCalendarTerm | null {
  if (!term || term.start_at == null || term.end_at == null || term.id == null) return null;
  const startDate = instantToCalendarDate(term.start_at, timezone);
  const endDate = instantToCalendarDate(term.end_at, timezone);
  if (!startDate || !endDate) return null;
  return { title: sanitizeText(term.name, 255) ?? null, startDate, endDate, externalRef: String(term.id) };
}

/**
 * IX03 — one course calendar event → a single-day closure candidate. Only
 * all-day, non-deleted, titled rows survive; timed events are class
 * sessions, not closures, and are dropped without an inventory entry.
 * Reads id, title, all_day, all_day_date, workflow_state only.
 */
export function mapCanvasCalendarEvent(e: Record<string, any>): InstructionalCalendarEvent | null {
  if (e.all_day !== true || e.workflow_state === "deleted" || e.id == null) return null;
  const title = sanitizeText(e.title, 500);
  const date = calendarDate(e.all_day_date);
  if (!title || !date) return null;
  return { title, startDate: date, endDate: date, externalRef: String(e.id) };
}

export const canvasInstructional: InstructionalConnector = {
  provider: "canvas_lms",

  implementedCapabilities(): readonly InstructionalCapability[] {
    // CHANGE_NOTIFICATIONS / SUBMISSION_WRITE / GRADE_WRITEBACK are absent on
    // purpose: no implementation exists, so they resolve NOT_SUPPORTED.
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
    // Canvas API tokens are unscoped — authorization truth comes from the
    // probe and per-call 401/403 mapping, not from a scope list.
    return [];
  },

  async probe(ctx: ConnectorContext): Promise<{ ok: boolean; reason?: string }> {
    try {
      await canvasRequest(ctx, `/api/v1/courses?per_page=1`);
      return { ok: true };
    } catch (err: any) {
      return { ok: false, reason: err instanceof InstructionalError ? err.code : "probe_failed" };
    }
  },

  async listCourses(ctx: ConnectorContext, cursor?: string): Promise<CoursePage> {
    const base = canvasBase(ctx);
    const path = cursor ?? `/api/v1/courses?enrollment_state=active&state[]=available&include[]=syllabus_body&per_page=${PER_PAGE}`;
    const page = await canvasRequest(ctx, path);
    const rows: any[] = Array.isArray(page.body) ? page.body : [];
    return { courses: rows.map((c) => mapCanvasCourse(c, base)), nextCursor: page.next };
  },

  async pullCourseDelta(
    ctx: ConnectorContext,
    externalCourseId: string,
    _cursor?: InstructionalCursor,
  ): Promise<InstructionalDelta> {
    const course = encodeURIComponent(externalCourseId);
    const modules = await canvasPaged(ctx, `/api/v1/courses/${course}/modules?per_page=${PER_PAGE}`).catch((err) => {
      if (err instanceof InstructionalError && (err.code === "SCOPE_MISSING" || err.code === "NOT_FOUND")) return [];
      throw err;
    });

    const topics = modules.map(mapCanvasModule);
    const moduleByAssignment = new Map<string, string>();
    const materialItems: InstructionalClasswork[] = [];
    for (const mod of modules) {
      const items = await canvasPaged(
        ctx,
        `/api/v1/courses/${course}/modules/${encodeURIComponent(String(mod.id))}/items?per_page=${PER_PAGE}`,
      ).catch(() => []);
      for (const item of items) {
        if (item.type === "Assignment" && item.content_id != null) {
          moduleByAssignment.set(String(item.content_id), String(mod.id));
        } else {
          const mapped = mapCanvasModuleItem(item, String(mod.id));
          if (mapped) materialItems.push(mapped);
        }
      }
    }

    const assignments = await canvasPaged(
      ctx,
      `/api/v1/courses/${course}/assignments?include[]=overrides&per_page=${PER_PAGE}`,
    );
    const mappedAssignments: InstructionalClasswork[] = [];
    for (const a of assignments) {
      let overrideStudentIds: string[] | undefined;
      if (a.only_visible_to_overrides) {
        if (Array.isArray(a.overrides)) {
          overrideStudentIds = extractCanvasOverrideStudentIds(a.overrides);
        } else {
          // D20 N8: fetch override student IDs; if unreadable, fail closed to [] (assign to nobody).
          const fetchedOverrides = await canvasPaged(
            ctx,
            `/api/v1/courses/${course}/assignments/${encodeURIComponent(String(a.id))}/overrides?per_page=${PER_PAGE}`,
          ).catch(() => []);
          overrideStudentIds = extractCanvasOverrideStudentIds(fetchedOverrides);
        }
      }
      mappedAssignments.push(mapCanvasAssignment(a, moduleByAssignment, overrideStudentIds));
    }
    return {
      topics,
      classwork: [
        ...mappedAssignments,
        ...materialItems,
      ],
      complete: true,
      nextCursor: { updatedAfter: new Date().toISOString() },
    };
  },

  async listLearnerSubmissions(ctx: ConnectorContext, input: SubmissionQuery): Promise<SubmissionPage> {
    const course = encodeURIComponent(input.externalCourseId);
    // classworkExternalId carries our `assignment-<id>` prefix. Without one,
    // the course-wide listing endpoint (students/submissions with
    // student_ids[]=all) covers every assignment in one paged sweep — each
    // row carries its assignment_id, which mapCanvasSubmission projects back
    // onto our `assignment-<id>` identity.
    const rawId = input.classworkExternalId?.replace(/^assignment-/, "");
    const path =
      input.cursor ??
      (rawId
        ? `/api/v1/courses/${course}/assignments/${encodeURIComponent(rawId)}/submissions?per_page=${PER_PAGE}`
        : `/api/v1/courses/${course}/students/submissions?student_ids%5B%5D=all&per_page=${PER_PAGE}`);
    const page = await canvasRequest(ctx, path);
    const rows: any[] = Array.isArray(page.body) ? page.body : [];
    // Unsubmitted shells (no id / no submitted_at and workflow unsubmitted)
    // are kept — CREATED state — but rows without an assignment_id are
    // unmappable and dropped rather than guessed.
    const usable = rows.filter((s) => s.assignment_id != null);
    return { submissions: usable.map(mapCanvasSubmission), nextCursor: page.next };
  },

  /**
   * IX03 — the course's term + break dates. Three reads, all through the
   * same-origin, outbound-guarded request helpers: the course (time_zone +
   * its enrollment term), its grading periods (the preferred term source),
   * and its all-day calendar events. A grading-periods 403/404 falls through
   * to the enrollment term; an events 403 keeps the terms and says so.
   */
  async fetchCourseCalendar(ctx: ConnectorContext, externalCourseId: string): Promise<InstructionalCalendar> {
    const course = encodeURIComponent(externalCourseId);
    const warnings: string[] = [];
    const detail = await canvasRequest(ctx, `/api/v1/courses/${course}?include[]=term`);
    const courseBody = (detail.body ?? {}) as Record<string, any>;
    const timezone = validTimezone(courseBody.time_zone);

    let terms: InstructionalCalendarTerm[] = [];
    let termsFrom: InstructionalCalendar["termsFrom"] = "none";
    try {
      // ≤ 12 terms are ever kept, so one 100-row page always covers them.
      const periods = await canvasRequest(ctx, `/api/v1/courses/${course}/grading_periods?per_page=${PER_PAGE}`);
      const rows: any[] = Array.isArray(periods.body?.grading_periods) ? periods.body.grading_periods : [];
      terms = rows
        .map((p) => mapCanvasGradingPeriod(p, timezone))
        .filter((t): t is InstructionalCalendarTerm => t !== null);
      if (terms.length > 0) termsFrom = "grading_periods";
    } catch (err) {
      if (!(err instanceof InstructionalError && (err.code === "SCOPE_MISSING" || err.code === "NOT_FOUND"))) throw err;
      if (err.code === "SCOPE_MISSING") warnings.push("grading_periods_forbidden");
    }
    if (terms.length === 0) {
      const term = mapCanvasEnrollmentTerm(courseBody.term, timezone);
      if (term) {
        terms = [term];
        termsFrom = "enrollment_term";
      }
    }

    let events: InstructionalCalendarEvent[] = [];
    try {
      const rows = await canvasPaged(
        ctx,
        `/api/v1/calendar_events?context_codes[]=course_${course}&type=event&all_events=1&per_page=${PER_PAGE}`,
      );
      events = rows.map(mapCanvasCalendarEvent).filter((e): e is InstructionalCalendarEvent => e !== null);
    } catch (err) {
      if (!(err instanceof InstructionalError && err.code === "SCOPE_MISSING")) throw err;
      warnings.push("calendar_events_forbidden");
    }

    return finalizeCalendar({ externalCourseId, timezone, termsFrom, terms, events, warnings });
  },
};
