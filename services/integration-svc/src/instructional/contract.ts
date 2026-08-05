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
  | "GRADE_WRITEBACK";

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
