/**
 * Classroom Sync — provider-neutral instructional-content contract (ADR 0044).
 *
 * Rosters and instructional content are SEPARATE canonical domains. The
 * roster pipeline speaks `RosterSnapshot` (types/canonical.ts); this module
 * defines what a connected LMS says a class is currently teaching and
 * assigning: courses, topics, classwork items, attachments, and eligible
 * learner-submission state.
 *
 * Every provider (Google Classroom first; Canvas and Schoology behind the
 * same interface) implements `InstructionalConnector`. A capability is only
 * ever reported ACTIVE when the adapter method exists, the stored grant
 * covers the scopes, tenant policy allows it, and the live probe succeeds —
 * the static catalog never claims more than the adapter can actually do
 * (see capabilities.ts for the resolution ladder).
 */

/** Everything an instructional adapter can, in principle, do. */
export type InstructionalCapability =
  | "COURSE_DISCOVERY"
  | "TOPIC_SYNC"
  | "CLASSWORK_READ"
  | "MATERIAL_READ"
  | "SUBMISSION_READ"
  | "CHANGE_NOTIFICATIONS"
  | "SOURCE_LAUNCH_LINK"
  | "SUBMISSION_WRITE"
  | "GRADE_WRITEBACK"
  // IX03: term + break dates read from the course calendar (Canvas,
  // Schoology). Appended last so existing catalog order never shifts.
  | "CALENDAR_READ";

export const INSTRUCTIONAL_CAPABILITIES: readonly InstructionalCapability[] = [
  "COURSE_DISCOVERY",
  "TOPIC_SYNC",
  "CLASSWORK_READ",
  "MATERIAL_READ",
  "SUBMISSION_READ",
  "CHANGE_NOTIFICATIONS",
  "SOURCE_LAUNCH_LINK",
  "SUBMISSION_WRITE",
  "GRADE_WRITEBACK",
  "CALENDAR_READ",
] as const;

/**
 * Truthful capability status. `NOT_SUPPORTED` means the adapter has no real
 * implementation — it must never be presented with a fix-it CTA. `NOT_GRANTED`
 * means the implementation exists but the connection's grant/scopes do not
 * cover it (fix path: reconnect with more scopes). `DISABLED_BY_POLICY` is a
 * tenant decision. `DEGRADED` means the probe sees partial provider health.
 */
export type CapabilityStatus =
  | "ACTIVE"
  | "NOT_GRANTED"
  | "NOT_SUPPORTED"
  | "DISABLED_BY_POLICY"
  | "DEGRADED"
  | "REAUTH_REQUIRED";

export interface CapabilityState {
  capability: InstructionalCapability;
  status: CapabilityStatus;
  /** Short machine-safe reason code (never a raw provider error). */
  reason?: string;
  /** Scopes that would activate a NOT_GRANTED capability. */
  missingScopes?: string[];
}

/** What the sync engine hands an adapter for every call. */
export interface ConnectorContext {
  tenantId: string;
  connectionId: string;
  /** Decrypted credential object (accessToken/refreshToken/scope/…). */
  credentials: Record<string, unknown>;
  /** Connection config jsonb (canvasUrl, schoologyApiBase, syncMode, …). */
  config: Record<string, unknown>;
  /** Injectable for tests; adapters must use this, never global fetch. */
  fetchImpl?: typeof fetch;
}

/**
 * District-selected sync mode → the scope tier the connection asked for.
 * roster: no instructional read at all. classwork: courses/topics/classwork/
 * materials. classwork_submissions: + the learner-submission mirror.
 */
export type InstructionalSyncMode = "roster" | "classwork" | "classwork_submissions";

// ── Canonical instructional shapes ─────────────────────────────────────────

export type ExternalCourseState =
  | "ACTIVE"
  | "ARCHIVED"
  | "PROVISIONED"
  | "DECLINED"
  | "SUSPENDED"
  | "UNKNOWN";

export interface InstructionalCourse {
  externalId: string;
  name: string;
  section?: string;
  subject?: string;
  gradeLevels?: string[];
  state: ExternalCourseState;
  /** Provider's own course URL (the learner-facing "Open in …" target). */
  alternateUrl?: string;
  ownerExternalId?: string;
  /** Sanitized provider extras — pre-scrubbed by the adapter. */
  metadata?: Record<string, unknown>;
  sourceCreatedAt?: string;
  sourceUpdatedAt?: string;
}

export interface CoursePage {
  courses: InstructionalCourse[];
  nextCursor?: string;
}

export interface InstructionalTopic {
  externalId: string;
  title: string;
  position?: number;
  sourceUpdatedAt?: string;
}

export type ClassworkItemKind = "ASSIGNMENT" | "MATERIAL" | "QUESTION" | "QUIZ" | "ANNOUNCEMENT";
export type ClassworkSourceState = "PUBLISHED" | "DRAFT" | "DELETED" | "ARCHIVED";
export type AttachmentKind =
  | "LINK"
  | "DRIVE_FILE"
  | "YOUTUBE"
  | "FORM"
  | "PROVIDER_FILE"
  | "ADDON"
  | "UNKNOWN";
export type AttachmentAccessState = "READABLE" | "ACCESS_RESTRICTED" | "UNKNOWN";

export interface InstructionalAttachment {
  kind: AttachmentKind;
  /** Stable identity within its item: provider file id, else the URL. */
  externalRef: string;
  /** Omitted when the syncing grant cannot read it (ACCESS_RESTRICTED). */
  title?: string;
  url?: string;
  thumbnailUrl?: string;
  providerFileId?: string;
  mimeType?: string;
  accessState: AttachmentAccessState;
}

export interface InstructionalClasswork {
  externalId: string;
  itemKind: ClassworkItemKind;
  title: string;
  /** Sanitized plain text — adapters strip provider HTML before returning. */
  description?: string;
  sourceState: ClassworkSourceState;
  assigneeMode: "ALL_LEARNERS" | "INDIVIDUAL";
  /** Provider user ids when assigneeMode is INDIVIDUAL. */
  assigneeExternalIds?: string[];
  topicExternalId?: string;
  scheduledAt?: string;
  publishedAt?: string;
  availableAt?: string;
  dueAt?: string;
  maxPoints?: number;
  creatorExternalId?: string;
  alternateUrl?: string;
  sourceCreatedAt?: string;
  sourceUpdatedAt?: string;
  attachments: InstructionalAttachment[];
  metadata?: Record<string, unknown>;
}

/** Opaque per-resource checkpoint the adapter round-trips via sync cursors. */
export interface InstructionalCursor {
  /** Provider page token for an interrupted paged pull. */
  pageToken?: string;
  /** High-water mark: only items updated after this instant are returned. */
  updatedAfter?: string;
  /** Provider ETag/fingerprint when the API supports conditional reads. */
  etag?: string;
}

export interface InstructionalDelta {
  topics: InstructionalTopic[];
  classwork: InstructionalClasswork[];
  /**
   * True when this delta enumerated the complete live set (a full pull) —
   * the ingester may tombstone rows it did not see. Incremental deltas set
   * false and never cause tombstones.
   */
  complete: boolean;
  nextCursor: InstructionalCursor;
}

export type SubmissionSourceState = "NEW" | "CREATED" | "TURNED_IN" | "RETURNED" | "RECLAIMED";

export interface InstructionalSubmission {
  externalId: string;
  classworkExternalId: string;
  /** Provider user id — resolved to a canonical learner by the ingester. */
  learnerExternalId: string;
  sourceState: SubmissionSourceState;
  late?: boolean;
  draftGrade?: number;
  assignedGrade?: number;
  submittedAt?: string;
  returnedAt?: string;
  sourceUpdatedAt?: string;
  alternateUrl?: string;
  attachments?: InstructionalAttachment[];
}

export interface SubmissionQuery {
  externalCourseId: string;
  /** Restrict to one classwork item; omitted = all coursework in the course. */
  classworkExternalId?: string;
  cursor?: string;
}

export interface SubmissionPage {
  submissions: InstructionalSubmission[];
  nextCursor?: string;
}

export interface NotificationRegistration {
  /** Provider registration id. */
  providerRegistrationId: string;
  feedType: "COURSE_WORK_CHANGES" | "COURSE_ROSTER_CHANGES";
  externalCourseId: string;
  expiresAt?: string;
  /** Provider user whose grant backs the registration. */
  grantUserExternalId?: string;
}

/**
 * IX03: what an LMS says a course's instructional calendar is. Adapters read
 * ONLY the provider fields their module doc lists (grading periods / the
 * enrollment term for terms, all-day course events for breaks) and never
 * classify: deciding whether an event is a school closure is brain-svc's job
 * (the same conservative classifier its ICS importer uses). Gaps between
 * terms are not breaks — nothing is invented.
 */
export interface InstructionalCalendarTerm {
  /** sanitizeText(…, 255); null when the provider gave no title. */
  title: string | null;
  /** YYYY-MM-DD, inclusive. */
  startDate: string;
  /** YYYY-MM-DD, inclusive. */
  endDate: string;
  /** Provider id (grading period id / term id). */
  externalRef: string;
}

export interface InstructionalCalendarEvent {
  /** sanitizeText(…, 500); rows without a title are dropped. */
  title: string;
  /** YYYY-MM-DD, inclusive. */
  startDate: string;
  /** YYYY-MM-DD, inclusive (== startDate for one day). */
  endDate: string;
  /** Provider event id(s); merged spans join the ids with ",". */
  externalRef: string;
}

export interface InstructionalCalendar {
  externalCourseId: string;
  /** IANA zone the provider states for the course, or null. */
  timezone: string | null;
  termsFrom: "grading_periods" | "enrollment_term" | "none";
  /** ≤ MAX_CALENDAR_TERMS, sorted by startDate. */
  terms: InstructionalCalendarTerm[];
  /** ≤ MAX_CALENDAR_EVENTS, sorted by startDate. */
  events: InstructionalCalendarEvent[];
  /** Machine-safe codes only (never a raw provider message). */
  warnings: string[];
}

/** Bounds brain-svc's LMS import enforces; adapters truncate (with a warning) at the same caps. */
export const MAX_CALENDAR_TERMS = 12;
export const MAX_CALENDAR_EVENTS = 500;

/**
 * Typed adapter failure so callers can distinguish re-auth, missing scopes,
 * rate limits, and provider outage without parsing message strings.
 */
export type InstructionalErrorCode =
  | "REAUTH_REQUIRED"
  | "SCOPE_MISSING"
  | "RATE_LIMITED"
  | "NOT_FOUND"
  | "PROVIDER_UNAVAILABLE"
  | "NOT_SUPPORTED";

export class InstructionalError extends Error {
  readonly code: InstructionalErrorCode;
  /** Seconds to back off, when the provider says so (429 Retry-After). */
  readonly retryAfterSeconds?: number;
  constructor(code: InstructionalErrorCode, message: string, retryAfterSeconds?: number) {
    super(message);
    this.name = "InstructionalError";
    this.code = code;
    this.retryAfterSeconds = retryAfterSeconds;
  }
}

/**
 * The provider-neutral instructional connector. Optional methods signal an
 * honestly unsupported capability — the capability resolver reports
 * NOT_SUPPORTED for an absent method; an adapter must never implement a
 * method as an empty success.
 */
export interface InstructionalConnector {
  provider: string;
  /** Adapter-level truth: which capabilities have a real implementation. */
  implementedCapabilities(): readonly InstructionalCapability[];
  /** Scopes (or credential facts) each capability needs for this provider. */
  requiredScopes(capability: InstructionalCapability): string[];
  /** Live probe used by capability resolution and connection verify. */
  probe(ctx: ConnectorContext): Promise<{ ok: boolean; reason?: string }>;
  listCourses(ctx: ConnectorContext, cursor?: string): Promise<CoursePage>;
  pullCourseDelta(
    ctx: ConnectorContext,
    externalCourseId: string,
    cursor?: InstructionalCursor,
  ): Promise<InstructionalDelta>;
  listLearnerSubmissions?(ctx: ConnectorContext, input: SubmissionQuery): Promise<SubmissionPage>;
  registerChangeFeed?(
    ctx: ConnectorContext,
    externalCourseId: string,
  ): Promise<NotificationRegistration>;
  renewChangeFeed?(
    ctx: ConnectorContext,
    registration: NotificationRegistration,
  ): Promise<NotificationRegistration>;
  deleteChangeFeed?(
    ctx: ConnectorContext,
    registration: NotificationRegistration,
  ): Promise<void>;
  /** IX03: term + break dates for one course (absent = CALENDAR_READ NOT_SUPPORTED). */
  fetchCourseCalendar?(ctx: ConnectorContext, externalCourseId: string): Promise<InstructionalCalendar>;
}

// ── Shared helpers every adapter uses ──────────────────────────────────────

/** Strip HTML tags/entities into plain text; providers may hand us either. */
export function sanitizeText(input: unknown, maxLength = 20_000): string | undefined {
  if (typeof input !== "string" || input.length === 0) return undefined;
  const noTags = input
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<[^>]+>/g, " ");
  const decoded = noTags
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&#39;/gi, "'")
    .replace(/&quot;/gi, '"');
  const collapsed = decoded.replace(/\s+/g, " ").trim();
  return collapsed.length === 0 ? undefined : collapsed.slice(0, maxLength);
}

/** Only http(s) provider URLs survive; anything else is dropped. */
export function safeUrl(input: unknown): string | undefined {
  if (typeof input !== "string" || input.length === 0) return undefined;
  try {
    const url = new URL(input);
    if (url.protocol !== "https:" && url.protocol !== "http:") return undefined;
    return url.toString().slice(0, 2000);
  } catch {
    return undefined;
  }
}

/**
 * Deterministic content fingerprint over the fields whose change should
 * re-open a reviewed alignment ("changed at source"). Timestamps of the
 * fetch are deliberately excluded — only instructional substance counts.
 */
export async function classworkFingerprint(item: InstructionalClasswork): Promise<string> {
  const { createHash } = await import("node:crypto");
  const basis = JSON.stringify({
    title: item.title,
    description: item.description ?? "",
    kind: item.itemKind,
    state: item.sourceState,
    dueAt: item.dueAt ?? "",
    availableAt: item.availableAt ?? "",
    maxPoints: item.maxPoints ?? null,
    topic: item.topicExternalId ?? "",
    attachments: item.attachments.map((a) => ({
      ref: a.externalRef,
      kind: a.kind,
      title: a.title ?? "",
      access: a.accessState,
    })),
  });
  return createHash("sha256").update(basis).digest("hex");
}

// ── IX03 calendar helpers (Canvas + Schoology share them) ──────────────────

const CALENDAR_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})(?:$|[T ])/;

/**
 * A provider calendar DATE ("YYYY-MM-DD", or the date part of
 * "YYYY-MM-DD HH:MM:SS"/"YYYY-MM-DDT…") → "YYYY-MM-DD", or null when it is
 * not a real calendar date. No timezone shifting: the provider already
 * stated the day.
 */
export function calendarDate(input: unknown): string | null {
  if (typeof input !== "string") return null;
  const m = CALENDAR_DATE_RE.exec(input.trim());
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const probe = new Date(Date.UTC(y, mo - 1, d));
  if (probe.getUTCFullYear() !== y || probe.getUTCMonth() !== mo - 1 || probe.getUTCDate() !== d) return null;
  return `${m[1]}-${m[2]}-${m[3]}`;
}

/** The IANA zone when the runtime recognizes it, else null (never a guess). */
export function validTimezone(input: unknown): string | null {
  if (typeof input !== "string" || input.trim() === "" || input.length > 64) return null;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: input.trim() });
    return input.trim();
  } catch {
    return null;
  }
}

/**
 * The zone a calendar that states none is stored in — brain-svc's
 * `DEFAULT_CALENDAR_TZ` (calendar_resolution.py), applied when the import
 * carries `timezone: null`. Instants are converted in the same zone so both
 * sides put an end-of-day bound on the same calendar day.
 */
export const DEFAULT_CALENDAR_TIMEZONE = "America/Chicago";

/**
 * A provider INSTANT (Canvas grading periods and enrollment terms are
 * datetimes, e.g. "2026-12-19T05:59:59Z" = 23:59:59 on Dec 18 in Chicago) →
 * the calendar day it falls on in the course's zone; brain-svc's default
 * zone (DEFAULT_CALENDAR_TIMEZONE) when the course states none — never UTC,
 * which would end every US term a day late. A bare "YYYY-MM-DD" passes
 * through unchanged.
 */
export function instantToCalendarDate(input: unknown, timezone: string | null): string | null {
  if (typeof input !== "string" || input.trim() === "") return null;
  const raw = input.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return calendarDate(raw);
  const at = new Date(raw);
  if (Number.isNaN(at.getTime())) return null;
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone ?? DEFAULT_CALENDAR_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(at);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return calendarDate(`${get("year")}-${get("month")}-${get("day")}`);
}

function nextCalendarDay(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + 1)).toISOString().slice(0, 10);
}

function eventTitleKey(title: string): string {
  return title.toLowerCase().replace(/\s+/g, " ").trim();
}

/**
 * Merge all-day events that carry an identical normalized title (lowercase,
 * whitespace-collapsed) and touch or overlap — strictly consecutive days
 * only. A gap of even one day (a weekend between two "Winter Break" weeks)
 * is never bridged: two spans stay two spans. Nothing is classified here.
 */
export function mergeAllDayEvents(rows: InstructionalCalendarEvent[]): InstructionalCalendarEvent[] {
  const byTitle = new Map<string, InstructionalCalendarEvent[]>();
  for (const row of rows) {
    const key = eventTitleKey(row.title);
    const list = byTitle.get(key) ?? [];
    list.push(row);
    byTitle.set(key, list);
  }
  const merged: InstructionalCalendarEvent[] = [];
  for (const list of byTitle.values()) {
    list.sort((a, b) => a.startDate.localeCompare(b.startDate) || a.endDate.localeCompare(b.endDate));
    let open: InstructionalCalendarEvent | null = null;
    let refs: string[] = [];
    for (const row of list) {
      if (open && row.startDate <= nextCalendarDay(open.endDate)) {
        if (row.endDate > open.endDate) open.endDate = row.endDate;
        if (!refs.includes(row.externalRef)) refs.push(row.externalRef);
        continue;
      }
      if (open) merged.push({ ...open, externalRef: refs.join(",") });
      open = { ...row };
      refs = [row.externalRef];
    }
    if (open) merged.push({ ...open, externalRef: refs.join(",") });
  }
  return merged;
}

/**
 * The `cap` consecutive rows of a start-sorted list that matter now: from
 * the first row still current on `from` (ends on or after it), slid back to
 * earlier rows when fewer than `cap` remain — so a long-lived course (Canvas
 * `all_events=1` returns its whole history) keeps this year's terms and
 * closures, never only its oldest ones.
 */
function currentWindow<T extends { endDate: string }>(rows: T[], cap: number, from: string): T[] {
  if (rows.length <= cap) return rows;
  const firstCurrent = rows.findIndex((r) => r.endDate >= from);
  const start = Math.max(0, Math.min(firstCurrent === -1 ? rows.length : firstCurrent, rows.length - cap));
  return rows.slice(start, start + cap);
}

/**
 * Final shape every adapter returns: rows with an inverted range dropped
 * (warned), terms sorted and capped at MAX_CALENDAR_TERMS, events merged,
 * sorted and capped at MAX_CALENDAR_EVENTS (warned when truncated). Over a
 * cap, the window nearest `today` is kept (`currentWindow`): terms from the
 * current one; events from the current term's start (its earlier closures
 * still shape its pacing), after events wholly outside the kept terms' span
 * are dropped (they cannot affect pacing).
 */
export function finalizeCalendar(input: {
  externalCourseId: string;
  timezone: string | null;
  termsFrom: InstructionalCalendar["termsFrom"];
  terms: InstructionalCalendarTerm[];
  events: InstructionalCalendarEvent[];
  warnings: string[];
  /** YYYY-MM-DD the cap windows are anchored on (tests); defaults to today (UTC). */
  today?: string;
}): InstructionalCalendar {
  const today = input.today ?? new Date().toISOString().slice(0, 10);
  const warnings = [...input.warnings];
  const warn = (code: string) => {
    if (!warnings.includes(code)) warnings.push(code);
  };
  const terms = input.terms.filter((t) => {
    if (t.startDate <= t.endDate) return true;
    warn("term_dates_invalid");
    return false;
  });
  terms.sort((a, b) => a.startDate.localeCompare(b.startDate) || a.endDate.localeCompare(b.endDate));
  if (terms.length > MAX_CALENDAR_TERMS) warn("terms_truncated");
  const events = mergeAllDayEvents(
    input.events.filter((e) => {
      if (e.startDate <= e.endDate) return true;
      warn("event_dates_invalid");
      return false;
    }),
  );
  events.sort(
    (a, b) => a.startDate.localeCompare(b.startDate) || a.endDate.localeCompare(b.endDate) || a.title.localeCompare(b.title),
  );
  const keptTerms = currentWindow(terms, MAX_CALENDAR_TERMS, today);
  let keptEvents = events;
  if (events.length > MAX_CALENDAR_EVENTS) {
    warn("events_truncated");
    if (keptTerms.length > 0) {
      const spanStart = keptTerms[0].startDate;
      const spanEnd = keptTerms.reduce((max, t) => (t.endDate > max ? t.endDate : max), keptTerms[0].endDate);
      keptEvents = events.filter((e) => e.endDate >= spanStart && e.startDate <= spanEnd);
    }
    const currentTermStart = keptTerms.find((t) => t.endDate >= today)?.startDate ?? today;
    keptEvents = currentWindow(keptEvents, MAX_CALENDAR_EVENTS, currentTermStart);
  }
  return {
    externalCourseId: input.externalCourseId,
    timezone: input.timezone,
    termsFrom: keptTerms.length === 0 ? "none" : input.termsFrom,
    terms: keptTerms,
    events: keptEvents,
    warnings,
  };
}
