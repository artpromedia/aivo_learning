/**
 * Google Classroom instructional adapter — the first end-to-end provider
 * behind the InstructionalConnector contract.
 *
 * Extraction is paginated and field-limited against the official Classroom
 * API v1 (courses, topics, courseWork, courseWorkMaterials,
 * studentSubmissions, registrations). The roster connector
 * (connectors/google_classroom) stays untouched — rosters and instructional
 * content are separate domains.
 *
 * Error mapping is typed: 401 → REAUTH_REQUIRED, 403 with a scope message →
 * SCOPE_MISSING, 429 → RATE_LIMITED (Retry-After honoured), 404 → NOT_FOUND,
 * 5xx → PROVIDER_UNAVAILABLE. Transient failures are retried with jittered
 * backoff before surfacing. Attachment metadata a grant cannot read becomes
 * ACCESS_RESTRICTED — the item survives, the Drive title does not leak.
 *
 * Change notifications use Classroom's Cloud Pub/Sub registrations. A
 * registration is a HINT channel only: handlers re-fetch provider state and
 * scheduled polling remains the reliability fallback. Registrations expire
 * (~7 days) and are renewed by the NOTIFICATION_RENEWAL job; disconnect
 * deletes them.
 *
 * @see https://developers.google.com/workspace/classroom/reference/rest
 */
import {
  InstructionalError,
  classworkFingerprint,
  safeUrl,
  sanitizeText,
  type AttachmentKind,
  type ConnectorContext,
  type CoursePage,
  type InstructionalAttachment,
  type InstructionalCapability,
  type InstructionalClasswork,
  type InstructionalConnector,
  type InstructionalCourse,
  type InstructionalCursor,
  type InstructionalDelta,
  type InstructionalSubmission,
  type InstructionalTopic,
  type NotificationRegistration,
  type SubmissionPage,
  type SubmissionQuery,
} from "./contract.js";

const GC_BASE = "https://classroom.googleapis.com/v1";
const PAGE_SIZE = 100;
const MAX_TRANSIENT_RETRIES = 3;

/**
 * Official scope URIs (verified against the Classroom API reference at
 * implementation time). Roster scopes live with the roster connector; these
 * are the incremental instructional-read additions per district mode.
 */
export const GC_SCOPES = {
  coursesRead: "https://www.googleapis.com/auth/classroom.courses.readonly",
  topicsRead: "https://www.googleapis.com/auth/classroom.topics.readonly",
  courseworkStudentsRead:
    "https://www.googleapis.com/auth/classroom.coursework.students.readonly",
  courseworkMaterialsRead:
    "https://www.googleapis.com/auth/classroom.courseworkmaterials.readonly",
  submissionsStudentsRead:
    "https://www.googleapis.com/auth/classroom.student-submissions.students.readonly",
  pushNotifications: "https://www.googleapis.com/auth/classroom.push-notifications",
} as const;

type FetchLike = typeof fetch;

function baseUrl(ctx: ConnectorContext): string {
  const override = (ctx.config as { googleClassroomBaseUrl?: string }).googleClassroomBaseUrl;
  return (override || GC_BASE).replace(/\/$/, "");
}

function accessToken(ctx: ConnectorContext): string {
  const token = (ctx.credentials as { accessToken?: string }).accessToken;
  if (!token) throw new InstructionalError("REAUTH_REQUIRED", "Google Classroom connection has no access token");
  return token;
}

async function gcRequest(
  ctx: ConnectorContext,
  path: string,
  params: Record<string, string | undefined> = {},
): Promise<Record<string, any>> {
  const doFetch: FetchLike = ctx.fetchImpl ?? fetch;
  // Resolve the token BEFORE the retry loop: a missing token is
  // REAUTH_REQUIRED immediately, never a retried "provider unavailable".
  const token = accessToken(ctx);
  const url = new URL(`${baseUrl(ctx)}${path}`);
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined) url.searchParams.set(k, v);
  }
  let lastError: InstructionalError | null = null;
  for (let attempt = 0; attempt <= MAX_TRANSIENT_RETRIES; attempt++) {
    if (attempt > 0) {
      // Jittered exponential backoff between transient retries.
      const delay = Math.round(250 * 2 ** (attempt - 1) * (0.75 + Math.random() * 0.5));
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
    let res: Response;
    try {
      res = await doFetch(url.toString(), {
        headers: { authorization: `Bearer ${token}`, accept: "application/json" },
        signal: AbortSignal.timeout(20_000),
      });
    } catch (err: any) {
      lastError = new InstructionalError("PROVIDER_UNAVAILABLE", `Google Classroom unreachable: ${err?.message ?? err}`);
      continue;
    }
    if (res.ok) return (await res.json()) as Record<string, any>;

    const body = await res.text().catch(() => "");
    if (res.status === 401) {
      throw new InstructionalError("REAUTH_REQUIRED", "Google Classroom access token rejected (401)");
    }
    if (res.status === 403) {
      // Scope errors carry PERMISSION_DENIED + an insufficient-scopes hint.
      const scopeError = /insufficient|scope|ACCESS_TOKEN_SCOPE_INSUFFICIENT/i.test(body);
      throw new InstructionalError(
        scopeError ? "SCOPE_MISSING" : "NOT_FOUND",
        scopeError
          ? `Google Classroom grant lacks a required scope for ${path}`
          : `Google Classroom denied access to ${path} (403)`,
      );
    }
    if (res.status === 404) {
      throw new InstructionalError("NOT_FOUND", `Google Classroom resource not found: ${path}`);
    }
    if (res.status === 429) {
      const retryAfter = Number(res.headers.get("retry-after")) || undefined;
      lastError = new InstructionalError("RATE_LIMITED", "Google Classroom rate limit (429)", retryAfter);
      continue;
    }
    if (res.status >= 500) {
      lastError = new InstructionalError("PROVIDER_UNAVAILABLE", `Google Classroom ${res.status} for ${path}`);
      continue;
    }
    throw new InstructionalError("PROVIDER_UNAVAILABLE", `Google Classroom unexpected ${res.status} for ${path}`);
  }
  throw lastError ?? new InstructionalError("PROVIDER_UNAVAILABLE", "Google Classroom request failed");
}

/** Page through a collection, honouring an optional resume pageToken. */
async function gcPaged(
  ctx: ConnectorContext,
  path: string,
  key: string,
  params: Record<string, string | undefined> = {},
  startPageToken?: string,
): Promise<Array<Record<string, any>>> {
  const out: Array<Record<string, any>> = [];
  let pageToken = startPageToken;
  for (;;) {
    const body = await gcRequest(ctx, path, {
      ...params,
      pageSize: String(PAGE_SIZE),
      ...(pageToken ? { pageToken } : {}),
    });
    for (const item of body[key] ?? []) out.push(item);
    pageToken = body.nextPageToken;
    if (!pageToken) break;
  }
  return out;
}

/**
 * Incremental page-through: orders by updateTime descending and STOPS
 * paging as soon as a page's tail is at or before `updatedAfter`, returning
 * only the newer items. Classroom has no updatedAfter filter, but it does
 * support `orderBy=updateTime desc` on courseWork/courseWorkMaterials — so
 * a delta pull touches one page in the common nothing-changed case instead
 * of enumerating the whole course. Items lacking updateTime are kept
 * conservatively (never silently dropped from a delta).
 */
async function gcPagedUpdatedAfter(
  ctx: ConnectorContext,
  path: string,
  key: string,
  updatedAfter: string,
  params: Record<string, string | undefined> = {},
): Promise<Array<Record<string, any>>> {
  const cutoff = Date.parse(updatedAfter);
  const out: Array<Record<string, any>> = [];
  let pageToken: string | undefined;
  for (;;) {
    const body = await gcRequest(ctx, path, {
      ...params,
      orderBy: "updateTime desc",
      pageSize: String(PAGE_SIZE),
      ...(pageToken ? { pageToken } : {}),
    });
    const items: Array<Record<string, any>> = body[key] ?? [];
    let sawOlder = false;
    for (const item of items) {
      const updated = item.updateTime ? Date.parse(String(item.updateTime)) : NaN;
      if (Number.isFinite(updated) && Number.isFinite(cutoff) && updated <= cutoff) {
        sawOlder = true;
        continue; // Everything after this is older still — but finish the page defensively.
      }
      out.push(item);
    }
    pageToken = body.nextPageToken;
    if (sawOlder || !pageToken) break;
  }
  return out;
}

// ── Pure mappers (exported for unit tests) ─────────────────────────────────

const COURSE_STATES: Record<string, InstructionalCourse["state"]> = {
  ACTIVE: "ACTIVE",
  ARCHIVED: "ARCHIVED",
  PROVISIONED: "PROVISIONED",
  DECLINED: "DECLINED",
  SUSPENDED: "SUSPENDED",
};

export function mapGcCourse(c: Record<string, any>): InstructionalCourse {
  return {
    externalId: String(c.id),
    name: sanitizeText(c.name, 500) ?? "Course",
    section: sanitizeText(c.section, 255),
    subject: undefined,
    state: COURSE_STATES[String(c.courseState)] ?? "UNKNOWN",
    alternateUrl: safeUrl(c.alternateLink),
    ownerExternalId: c.ownerId ? String(c.ownerId) : undefined,
    metadata: {
      ...(c.descriptionHeading ? { descriptionHeading: sanitizeText(c.descriptionHeading, 500) } : {}),
      ...(c.room ? { room: sanitizeText(c.room, 120) } : {}),
      ...(sanitizeText(c.description) ? { syllabusText: sanitizeText(c.description) } : {}),
    },
    sourceCreatedAt: c.creationTime,
    sourceUpdatedAt: c.updateTime,
  };
}

export function mapGcTopic(t: Record<string, any>): InstructionalTopic {
  return {
    externalId: String(t.topicId),
    title: sanitizeText(t.name, 500) ?? "Topic",
    sourceUpdatedAt: t.updateTime,
  };
}

/** Google's per-field due date/time → one ISO instant (UTC). */
export function gcDueToIso(
  dueDate?: { year?: number; month?: number; day?: number },
  dueTime?: { hours?: number; minutes?: number },
): string | undefined {
  if (!dueDate?.year || !dueDate.month || !dueDate.day) return undefined;
  const dt = Date.UTC(
    dueDate.year,
    dueDate.month - 1,
    dueDate.day,
    dueTime?.hours ?? 23,
    dueTime?.minutes ?? 59,
  );
  return new Date(dt).toISOString();
}

/**
 * A Classroom `Material` union → attachment metadata. A DriveFile whose
 * title Google withheld (grant can't read the file) becomes
 * ACCESS_RESTRICTED with the authorized link preserved and no title.
 */
export function mapGcMaterial(m: Record<string, any>, index: number): InstructionalAttachment {
  if (m.driveFile) {
    const df = m.driveFile.driveFile ?? m.driveFile;
    const id = df?.id ? String(df.id) : undefined;
    const title = sanitizeText(df?.title, 500);
    return {
      kind: "DRIVE_FILE",
      externalRef: id ?? `drive-${index}`,
      title,
      url: safeUrl(df?.alternateLink),
      thumbnailUrl: title ? safeUrl(df?.thumbnailUrl) : undefined,
      providerFileId: id,
      accessState: title ? "READABLE" : "ACCESS_RESTRICTED",
    };
  }
  if (m.youtubeVideo) {
    const yt = m.youtubeVideo;
    return {
      kind: "YOUTUBE",
      externalRef: yt.id ? String(yt.id) : `youtube-${index}`,
      title: sanitizeText(yt.title, 500),
      url: safeUrl(yt.alternateLink),
      thumbnailUrl: safeUrl(yt.thumbnailUrl),
      providerFileId: yt.id ? String(yt.id) : undefined,
      accessState: "READABLE",
    };
  }
  if (m.link) {
    const url = safeUrl(m.link.url);
    return {
      kind: "LINK",
      externalRef: url ?? `link-${index}`,
      title: sanitizeText(m.link.title, 500),
      url,
      thumbnailUrl: safeUrl(m.link.thumbnailUrl),
      accessState: url ? "READABLE" : "UNKNOWN",
    };
  }
  if (m.form) {
    return {
      kind: "FORM",
      externalRef: safeUrl(m.form.formUrl) ?? `form-${index}`,
      title: sanitizeText(m.form.title, 500),
      url: safeUrl(m.form.formUrl),
      thumbnailUrl: safeUrl(m.form.thumbnailUrl),
      accessState: "READABLE",
    };
  }
  return { kind: "UNKNOWN", externalRef: `unknown-${index}`, accessState: "UNKNOWN" };
}

const WORK_TYPE_TO_KIND: Record<string, InstructionalClasswork["itemKind"]> = {
  ASSIGNMENT: "ASSIGNMENT",
  SHORT_ANSWER_QUESTION: "QUESTION",
  MULTIPLE_CHOICE_QUESTION: "QUESTION",
  QUIZ: "QUIZ",
};

export function mapGcCourseWork(w: Record<string, any>): InstructionalClasswork {
  const materials: Array<Record<string, any>> = Array.isArray(w.materials) ? w.materials : [];
  return {
    externalId: String(w.id),
    itemKind: WORK_TYPE_TO_KIND[String(w.workType)] ?? "ASSIGNMENT",
    title: sanitizeText(w.title, 500) ?? "Assignment",
    description: sanitizeText(w.description),
    sourceState:
      w.state === "PUBLISHED" ? "PUBLISHED" : w.state === "DRAFT" ? "DRAFT" : w.state === "DELETED" ? "DELETED" : "PUBLISHED",
    assigneeMode: w.assigneeMode === "INDIVIDUAL_STUDENTS" ? "INDIVIDUAL" : "ALL_LEARNERS",
    assigneeExternalIds: Array.isArray(w.individualStudentsOptions?.studentIds)
      ? w.individualStudentsOptions.studentIds.map(String)
      : undefined,
    topicExternalId: w.topicId ? String(w.topicId) : undefined,
    scheduledAt: w.scheduledTime,
    publishedAt: w.state === "PUBLISHED" ? w.creationTime : undefined,
    dueAt: gcDueToIso(w.dueDate, w.dueTime),
    maxPoints: typeof w.maxPoints === "number" ? w.maxPoints : undefined,
    creatorExternalId: w.creatorUserId ? String(w.creatorUserId) : undefined,
    alternateUrl: safeUrl(w.alternateLink),
    sourceCreatedAt: w.creationTime,
    sourceUpdatedAt: w.updateTime,
    attachments: materials.map(mapGcMaterial),
  };
}

export function mapGcMaterialItem(m: Record<string, any>): InstructionalClasswork {
  const materials: Array<Record<string, any>> = Array.isArray(m.materials) ? m.materials : [];
  return {
    externalId: String(m.id),
    itemKind: "MATERIAL",
    title: sanitizeText(m.title, 500) ?? "Material",
    description: sanitizeText(m.description),
    sourceState:
      m.state === "PUBLISHED" ? "PUBLISHED" : m.state === "DRAFT" ? "DRAFT" : m.state === "DELETED" ? "DELETED" : "PUBLISHED",
    assigneeMode: m.assigneeMode === "INDIVIDUAL_STUDENTS" ? "INDIVIDUAL" : "ALL_LEARNERS",
    assigneeExternalIds: Array.isArray(m.individualStudentsOptions?.studentIds)
      ? m.individualStudentsOptions.studentIds.map(String)
      : undefined,
    topicExternalId: m.topicId ? String(m.topicId) : undefined,
    scheduledAt: m.scheduledTime,
    publishedAt: m.state === "PUBLISHED" ? m.creationTime : undefined,
    creatorExternalId: m.creatorUserId ? String(m.creatorUserId) : undefined,
    alternateUrl: safeUrl(m.alternateLink),
    sourceCreatedAt: m.creationTime,
    sourceUpdatedAt: m.updateTime,
    attachments: materials.map(mapGcMaterial),
  };
}

const SUBMISSION_STATES: Record<string, InstructionalSubmission["sourceState"]> = {
  NEW: "NEW",
  CREATED: "CREATED",
  TURNED_IN: "TURNED_IN",
  RETURNED: "RETURNED",
  RECLAIMED_BY_STUDENT: "RECLAIMED",
};

export function mapGcSubmission(s: Record<string, any>): InstructionalSubmission {
  const rawAttachments: Array<Record<string, any>> = Array.isArray(s.assignmentSubmission?.attachments)
    ? s.assignmentSubmission.attachments
    : [];
  return {
    externalId: String(s.id),
    classworkExternalId: String(s.courseWorkId),
    learnerExternalId: String(s.userId),
    sourceState: SUBMISSION_STATES[String(s.state)] ?? "NEW",
    late: typeof s.late === "boolean" ? s.late : undefined,
    draftGrade: typeof s.draftGrade === "number" ? s.draftGrade : undefined,
    assignedGrade: typeof s.assignedGrade === "number" ? s.assignedGrade : undefined,
    sourceUpdatedAt: s.updateTime,
    alternateUrl: safeUrl(s.alternateLink),
    attachments: rawAttachments.map(mapGcMaterial),
  };
}

// ── The adapter ────────────────────────────────────────────────────────────

export const googleClassroomInstructional: InstructionalConnector = {
  provider: "google_classroom",

  implementedCapabilities(): readonly InstructionalCapability[] {
    // SUBMISSION_WRITE and GRADE_WRITEBACK are intentionally absent: no
    // write path exists and none may be advertised until one does, with
    // provider confirmation and E2E coverage (LTI AGS is separate).
    // CALENDAR_READ absent on purpose: the Classroom API exposes no term or
    // break dates (the course's calendarId needs a Calendar API scope this
    // connection never requests; gradebook grading periods are licence-gated
    // gradebook settings, not instructional terms).
    return [
      "COURSE_DISCOVERY",
      "TOPIC_SYNC",
      "CLASSWORK_READ",
      "MATERIAL_READ",
      "SUBMISSION_READ",
      "CHANGE_NOTIFICATIONS",
      "SOURCE_LAUNCH_LINK",
    ];
  },

  requiredScopes(capability: InstructionalCapability): string[] {
    switch (capability) {
      case "COURSE_DISCOVERY":
      case "SOURCE_LAUNCH_LINK":
        return [GC_SCOPES.coursesRead];
      case "TOPIC_SYNC":
        return [GC_SCOPES.coursesRead, GC_SCOPES.topicsRead];
      case "CLASSWORK_READ":
        return [GC_SCOPES.coursesRead, GC_SCOPES.courseworkStudentsRead];
      case "MATERIAL_READ":
        return [GC_SCOPES.coursesRead, GC_SCOPES.courseworkMaterialsRead];
      case "SUBMISSION_READ":
        return [GC_SCOPES.coursesRead, GC_SCOPES.submissionsStudentsRead];
      case "CHANGE_NOTIFICATIONS":
        return [GC_SCOPES.coursesRead, GC_SCOPES.pushNotifications];
      default:
        return [];
    }
  },

  async probe(ctx: ConnectorContext): Promise<{ ok: boolean; reason?: string }> {
    try {
      await gcRequest(ctx, "/courses", { pageSize: "1", courseStates: "ACTIVE" });
      return { ok: true };
    } catch (err: any) {
      return { ok: false, reason: err instanceof InstructionalError ? err.code : "probe_failed" };
    }
  },

  async listCourses(ctx: ConnectorContext, cursor?: string): Promise<CoursePage> {
    const includeArchived = (ctx.config as { includeArchivedCourses?: boolean }).includeArchivedCourses === true;
    const body = await gcRequest(ctx, "/courses", {
      pageSize: String(PAGE_SIZE),
      ...(cursor ? { pageToken: cursor } : {}),
      // courseStates is repeatable; URLSearchParams.set collapses, so pass one
      // state per call and rely on ACTIVE-first defaults. Archived courses are
      // included via a second pass when the district opted in.
      courseStates: "ACTIVE",
    });
    const courses = ((body.courses ?? []) as Array<Record<string, any>>).map(mapGcCourse);
    if (includeArchived && !cursor) {
      const archived = await gcPaged(ctx, "/courses", "courses", { courseStates: "ARCHIVED" });
      courses.push(...archived.map(mapGcCourse));
    }
    return { courses, nextCursor: body.nextPageToken };
  },

  async pullCourseDelta(
    ctx: ConnectorContext,
    externalCourseId: string,
    cursor?: InstructionalCursor,
  ): Promise<InstructionalDelta> {
    const course = encodeURIComponent(externalCourseId);
    // Two modes. FULL (no cursor.updatedAfter): enumerate the complete live
    // set (complete=true) so the ingester can diff by fingerprint and
    // tombstone what disappeared — Classroom has no server-side
    // updatedAfter filter, so this remains the reconciliation truth pull.
    // INCREMENTAL (cursor.updatedAfter set): order by updateTime desc and
    // stop paging at already-seen items — one page in the nothing-changed
    // case; complete=false so the ingester never tombstones from it.
    // Draft/scheduled items are only visible to teacher/admin grants; a
    // learner-grant connection simply never sees them.
    const incremental = typeof cursor?.updatedAfter === "string" && cursor.updatedAfter.length > 0;
    // High-water mark stamped BEFORE the pull, minus a small skew, so
    // updates racing this pull land in the next delta instead of vanishing.
    const nextUpdatedAfter = new Date(Date.now() - 120_000).toISOString();
    const [topicsRaw, courseworkRaw, materialsRaw] = await Promise.all([
      gcPaged(ctx, `/courses/${course}/topics`, "topic").catch((err) => {
        if (err instanceof InstructionalError && err.code === "SCOPE_MISSING") return [];
        throw err;
      }),
      incremental
        ? gcPagedUpdatedAfter(ctx, `/courses/${course}/courseWork`, "courseWork", cursor!.updatedAfter!, {
            courseWorkStates: "PUBLISHED",
          })
        : gcPaged(ctx, `/courses/${course}/courseWork`, "courseWork", {
            courseWorkStates: "PUBLISHED",
          }),
      (incremental
        ? gcPagedUpdatedAfter(
            ctx,
            `/courses/${course}/courseWorkMaterials`,
            "courseWorkMaterial",
            cursor!.updatedAfter!,
          )
        : gcPaged(ctx, `/courses/${course}/courseWorkMaterials`, "courseWorkMaterial")
      ).catch((err) => {
        if (err instanceof InstructionalError && err.code === "SCOPE_MISSING") return [];
        throw err;
      }),
    ]);

    const classwork = [
      ...courseworkRaw.map(mapGcCourseWork),
      ...materialsRaw.map(mapGcMaterialItem),
    ];
    return {
      topics: topicsRaw.map(mapGcTopic),
      classwork,
      complete: !incremental,
      nextCursor: { updatedAfter: nextUpdatedAfter },
    };
  },

  async listLearnerSubmissions(ctx: ConnectorContext, input: SubmissionQuery): Promise<SubmissionPage> {
    const course = encodeURIComponent(input.externalCourseId);
    const work = encodeURIComponent(input.classworkExternalId ?? "-");
    const body = await gcRequest(ctx, `/courses/${course}/courseWork/${work}/studentSubmissions`, {
      pageSize: String(PAGE_SIZE),
      ...(input.cursor ? { pageToken: input.cursor } : {}),
    });
    return {
      submissions: ((body.studentSubmissions ?? []) as Array<Record<string, any>>).map(mapGcSubmission),
      nextCursor: body.nextPageToken,
    };
  },

  async registerChangeFeed(ctx: ConnectorContext, externalCourseId: string): Promise<NotificationRegistration> {
    const topicName = (ctx.config as { pubsubTopic?: string }).pubsubTopic || process.env.GC_PUBSUB_TOPIC;
    if (!topicName) {
      throw new InstructionalError("NOT_SUPPORTED", "No Cloud Pub/Sub topic configured for Classroom notifications");
    }
    const doFetch: FetchLike = ctx.fetchImpl ?? fetch;
    const res = await doFetch(`${baseUrl(ctx)}/registrations`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${accessToken(ctx)}`,
        "content-type": "application/json",
        accept: "application/json",
      },
      body: JSON.stringify({
        feed: {
          feedType: "COURSE_WORK_CHANGES",
          courseWorkChangesInfo: { courseId: externalCourseId },
        },
        cloudPubsubTopic: { topicName },
      }),
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      if (res.status === 401) throw new InstructionalError("REAUTH_REQUIRED", "Classroom registration rejected (401)");
      if (res.status === 403) {
        // Domain-wide delegation cannot create every registration; the grant
        // user must be eligible for the feed. Report honestly.
        throw new InstructionalError(
          "SCOPE_MISSING",
          `Classroom registration denied for course ${externalCourseId}: ${body.slice(0, 200)}`,
        );
      }
      throw new InstructionalError("PROVIDER_UNAVAILABLE", `Classroom registration failed (${res.status})`);
    }
    const reg = (await res.json()) as Record<string, any>;
    return {
      providerRegistrationId: String(reg.registrationId),
      feedType: "COURSE_WORK_CHANGES",
      externalCourseId,
      expiresAt: reg.expiryTime,
    };
  },

  async renewChangeFeed(ctx: ConnectorContext, registration: NotificationRegistration): Promise<NotificationRegistration> {
    // Classroom has no renew verb — delete + recreate before expiry.
    await this.deleteChangeFeed!(ctx, registration).catch(() => undefined);
    return this.registerChangeFeed!(ctx, registration.externalCourseId);
  },

  async deleteChangeFeed(ctx: ConnectorContext, registration: NotificationRegistration): Promise<void> {
    const doFetch: FetchLike = ctx.fetchImpl ?? fetch;
    const res = await doFetch(
      `${baseUrl(ctx)}/registrations/${encodeURIComponent(registration.providerRegistrationId)}`,
      {
        method: "DELETE",
        headers: { authorization: `Bearer ${accessToken(ctx)}`, accept: "application/json" },
        signal: AbortSignal.timeout(20_000),
      },
    );
    // 404 = already gone — deletion is idempotent.
    if (!res.ok && res.status !== 404) {
      if (res.status === 401) throw new InstructionalError("REAUTH_REQUIRED", "Classroom registration delete rejected (401)");
      throw new InstructionalError("PROVIDER_UNAVAILABLE", `Classroom registration delete failed (${res.status})`);
    }
  },
};

export { classworkFingerprint };
