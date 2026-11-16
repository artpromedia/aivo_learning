/**
 * Classroom Sync API (ADR 0044) — typed client for integration-svc's
 * /api/classroom-sync/* surface plus the homework-svc companion-session
 * start. Every call rides the BFF (`integrations` / `homework` service keys);
 * the browser never sees provider credentials, and every route is
 * tenant-scoped + role-guarded server-side.
 *
 * Feature gating: while AIVO_FEATURE_CLASSROOM_SYNC is off the backend
 * answers 409 {error:"feature_disabled"}. The transport surfaces that as an
 * error Result with code "SVC_409" (reads) or a 409-coded structured error
 * (writes) — `isClassroomSyncDisabled` folds both into one honest check so
 * surfaces can render a real "not enabled" state instead of a generic error.
 */
import type { Result } from "@/lib/contracts/types";
import { viaService, viaServiceWrite } from "./wire/transport";

// ── Vocabulary (mirrors integration-svc instructional/capabilities) ─────────

export type ClassroomCapability =
  | "COURSE_DISCOVERY"
  | "TOPIC_SYNC"
  | "CLASSWORK_READ"
  | "MATERIAL_READ"
  | "SUBMISSION_READ"
  | "CHANGE_NOTIFICATIONS"
  | "SOURCE_LAUNCH_LINK"
  | "SUBMISSION_WRITE"
  | "GRADE_WRITEBACK"
  | "CALENDAR_READ";

export type CapabilityStatus =
  | "ACTIVE"
  | "NOT_GRANTED"
  | "NOT_SUPPORTED"
  | "DISABLED_BY_POLICY"
  | "DEGRADED"
  | "REAUTH_REQUIRED";

export interface CapabilityState {
  capability: ClassroomCapability;
  status: CapabilityStatus;
  detail?: string | null;
}

export interface ClassroomProvider {
  id: string;
  name?: string;
  adapterFamily?: string;
  /** True when an instructional connector exists (not just roster). */
  instructional: boolean;
  capabilities: CapabilityState[];
}

export interface ConnectionCapabilities {
  connectionId: string;
  provider: string;
  adapterFamily?: string;
  providerPolicy?: {
    allowed: boolean;
    reason?: string | null;
    lifecycle?: string | null;
  };
  rosterOnly: boolean;
  probe?: Record<string, unknown> | null;
  capabilities: CapabilityState[];
}

export type MappingStatus = "PENDING" | "AUTO_MATCHED" | "CONFIRMED" | "CONFLICT" | "IGNORED";

export interface CourseMapping {
  id: string;
  aivoClassId: string | null;
  schoolId?: string | null;
  mappingStatus: MappingStatus;
  /** 0..1 match confidence from the auto-matcher. */
  confidence: number | null;
  matchReason?: { rules?: Array<{ kind: string; detail?: string; weight?: number }> } | null;
  mappedBy?: string | null;
  mappedAt?: string | null;
}

export interface ExternalCourse {
  id: string;
  externalId: string;
  name: string;
  section: string | null;
  state: string;
  alternateUrl: string | null;
  lastSeenAt: string | null;
  mappings: CourseMapping[];
}

export interface ClassroomSyncRun {
  id: string;
  syncType: string;
  status: string;
  recordsSynced: number | null;
  recordsFailed: number | null;
  startedAt: string | null;
  completedAt: string | null;
  durationMs: number | null;
  details?: Record<string, unknown> | null;
  errors?: string[] | null;
}

export interface ConnectionHealth {
  connectionId: string;
  provider: string;
  status: string;
  syncMode: "roster" | "classwork" | "classwork_submissions";
  courses: number;
  mappedCourses: number;
  items: number;
  reviewBacklog: number;
  lastSuccessAt: string | null;
  staleHours: number | null;
  cursors: Array<{
    resourceType: string;
    courseKey: string | null;
    status: string;
    lastIncrementalSyncAt: string | null;
    lastFullReconciliationAt: string | null;
    lastError: string | null;
  }>;
  notificationRegistrations: Array<{
    courseKey: string | null;
    feedType: string;
    status: string;
    expiresAt: string | null;
    renewalAttempts: number | null;
    lastNotificationAt: string | null;
  }>;
  recentRuns: ClassroomSyncRun[];
}

export interface ClassroomSyncPolicy {
  syncMode?: "roster" | "classwork" | "classwork_submissions";
  reviewPolicy?: {
    autoApprove?: boolean;
    /** 0.5–1 — server-validated. */
    autoApproveThreshold?: number;
    autoMatchedIsAuthoritative?: boolean;
  };
  includeArchivedCourses?: boolean;
}

export type SyncDomain =
  | "instructional.full"
  | "instructional.delta"
  | "instructional.submissions"
  | "instructional.reconcile"
  | "instructional.notifications";

export type AlignmentReviewStatus =
  | "PENDING"
  | "APPROVED"
  | "EDITED"
  | "REJECTED"
  | "SUPPLEMENTAL"
  | "IGNORED";

export interface ItemAlignment {
  id: string;
  subject: string | null;
  curriculumVersionId?: string | null;
  unitId: string | null;
  objectiveIds: string[] | null;
  standardIds?: string[] | null;
  alignmentSource?: string | null;
  confidence: number | null;
  rationale: string | null;
  reviewStatus: AlignmentReviewStatus;
  reviewedAt?: string | null;
  pinnedAt: string | null;
}

export type AttachmentAccessState = "READABLE" | "METADATA_ONLY" | "ACCESS_RESTRICTED";

export interface ItemAttachment {
  id: string;
  kind: string;
  /** null when accessState=ACCESS_RESTRICTED — render a generic label, never the withheld title. */
  title: string | null;
  url: string | null;
  thumbnailUrl?: string | null;
  mimeType: string | null;
  accessState: AttachmentAccessState | string;
  position?: number | null;
}

export interface ClassworkItem {
  id: string;
  provider: string;
  course: { id: string; externalId: string; name: string; alternateUrl: string | null } | null;
  externalId: string;
  itemKind: string;
  title: string;
  description: string | null;
  sourceState: string | null;
  dueAt: string | null;
  maxPoints: number | null;
  alternateUrl: string | null;
  sourceUpdatedAt: string | null;
  deletedAt: string | null;
  alignment: ItemAlignment | null;
  attachments?: ItemAttachment[];
}

export interface TeacherSyncCourse {
  id: string;
  externalId: string;
  provider: string;
  name: string;
  section: string | null;
  alternateUrl: string | null;
  state: string;
  lastSeenAt: string | null;
  mappingStatus: MappingStatus;
  aivoClassId: string | null;
  aivoClassName: string | null;
  pendingReview: number;
}

export type TeacherItemFilter = "pending" | "approved" | "conflicts" | "deleted" | "supplemental";

export type AlignmentReviewAction =
  | "approve"
  | "edit"
  | "reject"
  | "supplemental"
  | "ignore"
  | "pin"
  | "unpin";

export interface TeacherItemLearner {
  learnerId: string;
  name: string;
  received: boolean;
  linkState?: string;
  dueAt: string | null;
  /** null = the district has not granted submission read — render the source link, never an empty chip. */
  sourceStatus: string | null;
  practiceStatus: string;
}

export type PracticeStatus = "NOT_STARTED" | "IN_PROGRESS" | "COMPLETE";

export interface LearnerClassworkEntry {
  id: string;
  sourceType: string;
  priorityReason: string | null;
  state: string;
  dueAt: string | null;
  availableAt?: string | null;
  selectedAt?: string | null;
  item: {
    id: string;
    itemKind: string;
    title: string;
    dueAt: string | null;
    maxPoints: number | null;
    alternateUrl: string | null;
    deletedAt: string | null;
  } | null;
  course: { id: string; name: string; provider: string; alternateUrl: string | null } | null;
  sourceStatus: string | null;
  practiceStatus: PracticeStatus;
  provenance?: Record<string, unknown> | null;
}

export type LearnerClassworkTab = "today" | "upcoming" | "needs-attention" | "completed";

export interface LearnerClassworkDetail {
  item: ClassworkItem;
  dualStatus: {
    source: { state: string; late?: boolean | null; updatedAt?: string | null; alternateUrl?: string | null } | null;
    practice: { state: PracticeStatus; selectedAt: string | null };
  };
  dueAt: string | null;
}

export interface ParentClassworkView {
  learnerId: string;
  updatedAt: string | null;
  entries: Array<{
    id: string;
    title: string | null;
    itemKind: string | null;
    courseName: string | null;
    provider: string | null;
    dueAt: string | null;
    sourceStatus: string | null;
    practiceStatus: PracticeStatus;
  }>;
}

/** homework-svc companion session (POST /api/homework-sessions). */
export interface CompanionSession {
  id: string;
  assignmentId?: string;
  learnerId: string;
  subject: string;
  topic?: string;
  sourceContext?: {
    itemId: string;
    provider: string;
    title: string;
    courseName: string | null;
    alternateUrl?: string | null;
  } | null;
}

// ── Helpers ─────────────────────────────────────────────────────────────────

const SVC = "integrations";

const unavailable = <T>(): Promise<Result<T>> =>
  Promise.resolve({
    status: "error",
    error: {
      code: "SERVICE_UNCONFIGURED",
      message: "Classroom Sync is not configured",
      ref: "AIVO-CSYNC-503",
    },
  });

/**
 * True when a Result failed because the classroomSync enterprise flag is off
 * (backend 409 {error:"feature_disabled"}). Reads surface it as SVC_409;
 * writes carry the structured body. These GET/POST routes have no other 409.
 */
export function isClassroomSyncDisabled(r: { status: string; error?: { code?: string; details?: Record<string, unknown> } }): boolean {
  if (r.status !== "error" || !r.error) return false;
  if (r.error.details && (r.error.details as { error?: string }).error === "feature_disabled") return true;
  return r.error.code === "SVC_409";
}

const enc = encodeURIComponent;

// ── Provider catalog + district connection management ───────────────────────

/**
 * Canonical connection record (credentials stripped server-side) — the only
 * read that exposes the connection's config (syncMode/reviewPolicy), so the
 * policy form can prefill instead of guessing.
 */
export const getIntegrationConnection = (connectionId: string) =>
  viaService<
    { id: string; connectorId: string; status: string; config?: Record<string, unknown> | null },
    { id: string; connectorId: string; status: string; config: Record<string, unknown> }
  >(
    SVC, `/api/integrations/connection/${enc(connectionId)}`,
    (w) => ({ id: w.id, connectorId: w.connectorId, status: w.status, config: (w.config ?? {}) as Record<string, unknown> }),
    unavailable);

export const getClassroomSyncProviders = () =>
  viaService<{ providers?: ClassroomProvider[] }, ClassroomProvider[]>(
    SVC, "/api/classroom-sync/providers",
    (w) => w.providers ?? [], unavailable);

export const getConnectionCapabilities = (connectionId: string) =>
  viaService<ConnectionCapabilities, ConnectionCapabilities>(
    SVC, `/api/classroom-sync/connections/${enc(connectionId)}/capabilities`,
    (w) => w, unavailable);

export const discoverClassroomCourses = (connectionId: string) =>
  viaServiceWrite<{ status: string; syncId: string }, { status: string; syncId: string }>(
    SVC, `/api/classroom-sync/connections/${enc(connectionId)}/discover`,
    { method: "POST", body: {} },
    (w) => w, unavailable);

export const getClassroomCourses = (connectionId: string, opts: { state?: string; q?: string } = {}) => {
  const qs = new URLSearchParams();
  if (opts.state) qs.set("state", opts.state);
  if (opts.q) qs.set("q", opts.q);
  const suffix = qs.size > 0 ? `?${qs.toString()}` : "";
  return viaService<{ courses?: ExternalCourse[] }, ExternalCourse[]>(
    SVC, `/api/classroom-sync/connections/${enc(connectionId)}/courses${suffix}`,
    (w) => w.courses ?? [], unavailable);
};

export const confirmCourseMapping = (mappingId: string, aivoClassId?: string) =>
  viaServiceWrite<{ mapping?: CourseMapping }, CourseMapping | null>(
    SVC, `/api/classroom-sync/mappings/${enc(mappingId)}/confirm`,
    { method: "POST", body: aivoClassId ? { aivoClassId } : {} },
    (w) => w.mapping ?? null, unavailable);

export const ignoreCourseMapping = (mappingId: string) =>
  viaServiceWrite<{ mapping?: CourseMapping }, CourseMapping | null>(
    SVC, `/api/classroom-sync/mappings/${enc(mappingId)}/ignore`,
    { method: "POST", body: {} },
    (w) => w.mapping ?? null, unavailable);

export const bulkAcceptCourseMappings = (connectionId: string) =>
  viaServiceWrite<
    { accepted?: string[]; failed?: Array<{ id: string; reason: string }> },
    { accepted: string[]; failed: Array<{ id: string; reason: string }> }
  >(
    SVC, `/api/classroom-sync/connections/${enc(connectionId)}/mappings/bulk-accept`,
    { method: "POST", body: {} },
    (w) => ({ accepted: w.accepted ?? [], failed: w.failed ?? [] }), unavailable);

export const saveClassroomSyncPolicy = (connectionId: string, policy: ClassroomSyncPolicy) =>
  viaServiceWrite<{ connection?: Record<string, unknown> }, boolean>(
    SVC, `/api/classroom-sync/connections/${enc(connectionId)}/policy`,
    { method: "PUT", body: policy },
    (w) => Boolean(w.connection), unavailable);

export const triggerClassroomSync = (connectionId: string, domain: SyncDomain = "instructional.full") =>
  viaServiceWrite<{ status: string; syncId: string }, { status: string; syncId: string }>(
    SVC, `/api/classroom-sync/connections/${enc(connectionId)}/sync`,
    { method: "POST", body: { domain } },
    (w) => w, unavailable);

export const getConnectionHealth = (connectionId: string) =>
  viaService<ConnectionHealth, ConnectionHealth>(
    SVC, `/api/classroom-sync/connections/${enc(connectionId)}/health`,
    (w) => w, unavailable);

/** Tombstones every imported record for the connection (typed-confirm gated in the UI). */
export const deleteImportedClassroomData = (connectionId: string) =>
  viaServiceWrite<{ status: string; syncId: string }, { status: string; syncId: string }>(
    SVC, `/api/classroom-sync/connections/${enc(connectionId)}/data`,
    { method: "DELETE" },
    (w) => w, unavailable);

// ── Teacher review surface ──────────────────────────────────────────────────

export const getTeacherSyncCourses = () =>
  viaService<{ courses?: TeacherSyncCourse[] }, TeacherSyncCourse[]>(
    SVC, "/api/classroom-sync/teacher/courses",
    (w) => w.courses ?? [], unavailable);

export const getTeacherSyncItems = (opts: { courseId?: string; filter?: TeacherItemFilter } = {}) => {
  const qs = new URLSearchParams();
  if (opts.courseId) qs.set("courseId", opts.courseId);
  if (opts.filter) qs.set("filter", opts.filter);
  const suffix = qs.size > 0 ? `?${qs.toString()}` : "";
  return viaService<{ items?: ClassworkItem[] }, ClassworkItem[]>(
    SVC, `/api/classroom-sync/teacher/items${suffix}`,
    (w) => w.items ?? [], unavailable);
};

export const getTeacherSyncItem = (itemId: string) =>
  viaService<{ item?: ClassworkItem }, ClassworkItem | null>(
    SVC, `/api/classroom-sync/teacher/items/${enc(itemId)}`,
    (w) => w.item ?? null, unavailable);

export const reviewItemAlignment = (
  alignmentId: string,
  input: {
    action: AlignmentReviewAction;
    edit?: { curriculumVersionId?: string; unitId?: string; objectiveIds?: string[]; subject?: string };
    note?: string;
  },
) =>
  viaServiceWrite<{ alignment?: ItemAlignment }, ItemAlignment | null>(
    SVC, `/api/classroom-sync/teacher/alignments/${enc(alignmentId)}/review`,
    { method: "POST", body: input },
    (w) => w.alignment ?? null, unavailable);

export const bulkReviewAlignments = (
  alignmentIds: string[],
  action: Extract<AlignmentReviewAction, "approve" | "supplemental" | "ignore" | "reject">,
  note?: string,
) =>
  viaServiceWrite<
    { succeeded?: string[]; failed?: Array<{ id: string; reason: string }> },
    { succeeded: string[]; failed: Array<{ id: string; reason: string }> }
  >(
    SVC, "/api/classroom-sync/teacher/alignments/bulk-review",
    { method: "POST", body: { alignmentIds, action, ...(note ? { note } : {}) } },
    (w) => ({ succeeded: w.succeeded ?? [], failed: w.failed ?? [] }), unavailable);

export const getTeacherItemLearners = (itemId: string) =>
  viaService<{ learners?: TeacherItemLearner[] }, TeacherItemLearner[]>(
    SVC, `/api/classroom-sync/teacher/items/${enc(itemId)}/learners`,
    (w) => w.learners ?? [], unavailable);

// ── Learner feed + detail ───────────────────────────────────────────────────

export const getLearnerClasswork = (learnerId: string, tab?: LearnerClassworkTab) =>
  viaService<{ entries?: LearnerClassworkEntry[] }, LearnerClassworkEntry[]>(
    SVC,
    `/api/classroom-sync/learner/${enc(learnerId)}/classwork${tab ? `?tab=${enc(tab)}` : ""}`,
    (w) => w.entries ?? [], unavailable);

export const getLearnerClassworkItem = (learnerId: string, itemId: string) =>
  viaService<LearnerClassworkDetail, LearnerClassworkDetail>(
    SVC, `/api/classroom-sync/learner/${enc(learnerId)}/classwork/${enc(itemId)}`,
    (w) => w, unavailable);

/** AIVO-side practice state only — the provider submission is never touched. */
export const recordClassworkState = (
  learnerId: string,
  itemId: string,
  action: "opened" | "started" | "completed",
) =>
  viaServiceWrite<
    { entry?: { id: string; state: string; selectedAt: string | null } },
    { id: string; state: string; selectedAt: string | null } | null
  >(
    SVC, `/api/classroom-sync/learner/${enc(learnerId)}/classwork/${enc(itemId)}/state`,
    { method: "POST", body: { action } },
    (w) => w.entry ?? null, unavailable);

// ── Parent read-only view ───────────────────────────────────────────────────

export const getParentClasswork = (learnerId: string) =>
  viaService<ParentClassworkView, ParentClassworkView>(
    SVC, `/api/classroom-sync/parent/learners/${enc(learnerId)}/classwork`,
    (w) => ({ learnerId: w.learnerId, updatedAt: w.updatedAt ?? null, entries: w.entries ?? [] }),
    unavailable);

// ── School people linking (S3, SCHOOL_ADMIN scope) ──────────────────────────

export type SchoolPeopleFilter = "unlinked" | "linked" | "all";

/** A provider identity from roster sync — linked to a canonical AIVO account or waiting in the queue. */
export interface SchoolPerson {
  id: string;
  connectionId: string;
  provider: string | null;
  externalId: string;
  externalType: "student" | "teacher";
  name: string | null;
  email: string | null;
  aivoId: string | null;
  linked: boolean;
  lastSyncedAt: string | null;
}

export interface SchoolPersonLink {
  id: string;
  aivoId: string | null;
  linked: boolean;
}

/**
 * Unlinked people stay invisible to learners (their items sync but never
 * publish) — this queue is where school staff resolve them. Default filter
 * is the unlinked queue; pass "linked"/"all" for the other views.
 */
export const listSchoolPeople = (filter?: SchoolPeopleFilter) =>
  viaService<{ people?: SchoolPerson[] }, SchoolPerson[]>(
    SVC, `/api/classroom-sync/school/people${filter ? `?filter=${enc(filter)}` : ""}`,
    (w) => w.people ?? [], unavailable);

/**
 * Link a provider identity to a canonical AIVO account. Students must exist
 * in the school's tenant — a cross-tenant or unknown learner id is a 404
 * (SVC_404), never a silent success. The backend re-resolves learner
 * assignments immediately, so newly linked learners receive synced work.
 */
export const linkSchoolPerson = (rosterMappingId: string, aivoId: string) =>
  viaServiceWrite<{ mapping?: SchoolPersonLink }, SchoolPersonLink | null>(
    SVC, `/api/classroom-sync/school/people/${enc(rosterMappingId)}/link`,
    { method: "POST", body: { aivoId } },
    (w) => w.mapping ?? null, unavailable);

/** Reversible: unlinking ends imported access now; nothing synced is deleted. */
export const unlinkSchoolPerson = (rosterMappingId: string) =>
  viaServiceWrite<{ mapping?: SchoolPersonLink }, SchoolPersonLink | null>(
    SVC, `/api/classroom-sync/school/people/${enc(rosterMappingId)}/link`,
    { method: "DELETE" },
    (w) => w.mapping ?? null, unavailable);

// ── Companion session (homework-svc) ────────────────────────────────────────

/**
 * Start an AIVO practice session for an external classwork item. homework-svc
 * authorizes the learner's assignment row before creating anything and
 * persists the source provenance on the session (never writes to the
 * provider). No fixture fallback: a fabricated session would dead-end.
 */
export const startCompanionSession = (input: {
  learnerId: string;
  subject: string;
  /** Omitted = honest GENERAL practice (D04 source-unavailable fallback). */
  sourceItemId?: string;
}) =>
  viaServiceWrite<CompanionSession, CompanionSession>(
    "homework", "/api/homework-sessions",
    { method: "POST", body: input },
    (w) => w,
    () =>
      Promise.resolve({
        status: "error",
        error: { code: "SERVICE_UNCONFIGURED", message: "Practice sessions are unavailable right now.", ref: "AIVO-HW-503" },
      }));

// ── District readiness + convergence (syllabus-sync WS6/S2) ─────────────────

export interface ReadinessRow {
  key: string;
  /** State-matrix vocabulary verbatim (READY, STALE, MAPPING_CONFLICT, …). */
  state: string;
  detail?: string;
  /** Existing integrations-console tab that fixes this row, when one exists. */
  actionTab?: string;
}

export interface ConnectionReadiness {
  connectionId: string;
  provider: string;
  generatedAt: string;
  rows: ReadinessRow[];
  overall: { ready: number; total: number };
}

export interface ConvergenceCourseRow {
  externalCourseId: string;
  providerCourseId: string;
  courseName: string;
  provider: string;
  mappingStatus: MappingStatus;
  aivoClassId: string | null;
  publishedVersionId: string | null;
  draftVersionId: string | null;
  counts: { approvedFocus: number; supplemental: number; unreviewed: number };
  diffSummary: string | null;
  convergedAt: string | null;
}

/** 11-row server-computed readiness rollup — every row is a real check. */
export const getConnectionReadiness = (connectionId: string) =>
  viaService<ConnectionReadiness, ConnectionReadiness>(
    SVC, `/api/classroom-sync/connections/${enc(connectionId)}/readiness`,
    (w) => w, unavailable);

export const getConnectionConvergence = (connectionId: string) =>
  viaService<{ connectionId: string; courses: ConvergenceCourseRow[] }, { connectionId: string; courses: ConvergenceCourseRow[] }>(
    SVC, `/api/classroom-sync/connections/${enc(connectionId)}/convergence`,
    (w) => w, unavailable);

/** Re-trigger ONLY error-state cursors (per-resource, never a blanket sync). */
export const retryFailedSync = (connectionId: string) =>
  viaServiceWrite<
    { retried: Array<Record<string, unknown>>; skipped: Array<Record<string, unknown>> },
    { retried: Array<Record<string, unknown>>; skipped: Array<Record<string, unknown>> }
  >(
    SVC, `/api/classroom-sync/connections/${enc(connectionId)}/retry-failed`,
    { method: "POST", body: {} },
    (w) => w, unavailable);

export function isProviderPolicyBlocked(r: { status: string; error?: { code?: string; details?: Record<string, unknown> } }): boolean {
  if (r.status !== "error" || !r.error) return false;
  const code = (r.error.details as { error?: string } | undefined)?.error ?? r.error.code ?? "";
  return code === "provider_policy_blocked" || code === "provider_disabled" || code === "tenant_not_eligible";
}

// ── LTI 1.3 district registration & posture ───────────────────────────────────

export interface LtiToolConfiguration {
  toolName: string;
  loginUrl: string;
  launchUrl: string;
  redirectUris: string[];
  jwksUrl: string;
  deepLinkUrl: string;
  targetLinkUri: string;
  scopes: string[];
  dynamicRegistration?: { tokenEndpoint: string };
}

export interface LtiPlatformDeployment {
  id: string;
  deploymentId: string;
  label: string | null;
}

export interface LtiPlatform {
  id: string;
  tenantId: string;
  issuer: string;
  clientId: string;
  jwksUrl: string;
  authTokenUrl: string;
  authLoginUrl: string;
  label: string | null;
  agsEndpoints: string[];
  createdAt: string;
  deployments: LtiPlatformDeployment[];
}

export interface LtiPostureSummary {
  scope: "tenant" | "fleet";
  tenantId: string | null;
  readAt: string;
  platforms: { total: number; tenantsWithPlatform: number };
  deployments: { total: number; registered: number; autoRecorded: number };
  launches: { contexts: number; resourceLinks: number; memberships: number; lastLaunchAt: string | null };
  gradePassback: {
    lineitems: number;
    assignments: number;
    total: number;
    pending: number;
    posted: number;
    failed: number;
    dead: number;
    skipped: number;
  };
}

export interface RegisterLtiPlatformInput {
  issuer: string;
  clientId: string;
  jwksUrl: string;
  authTokenUrl: string;
  authLoginUrl: string;
  label?: string;
  agsEndpoints?: string[];
  deployments?: Array<{ deploymentId: string; label?: string }>;
}

const ltiUnavailable = <T>(): Promise<Result<T>> =>
  Promise.resolve({
    status: "error",
    error: { code: "SERVICE_UNCONFIGURED", message: "LTI service is not configured", ref: "AIVO-LTI-503" },
  });

export const getLtiToolConfiguration = () =>
  viaService<LtiToolConfiguration, LtiToolConfiguration>(
    SVC,
    "/api/lti/tool-configuration",
    (w) => w,
    ltiUnavailable,
  );

export const listLtiPlatforms = () =>
  viaService<{ platforms?: LtiPlatform[] }, LtiPlatform[]>(
    SVC,
    "/api/lti/platforms",
    (w) => w.platforms ?? [],
    ltiUnavailable,
  );

export const registerLtiPlatform = (input: RegisterLtiPlatformInput) =>
  viaServiceWrite<{ platformId: string; deploymentIds: string[] }, { platformId: string; deploymentIds: string[] }>(
    SVC,
    "/api/lti/platforms",
    { method: "POST", body: input },
    (w) => w,
    ltiUnavailable,
  );

export const updateLtiPlatform = (
  platformId: string,
  input: Partial<Omit<RegisterLtiPlatformInput, "issuer" | "clientId">>,
) =>
  viaServiceWrite<LtiPlatform, LtiPlatform>(
    SVC,
    `/api/lti/platforms/${enc(platformId)}`,
    { method: "PUT", body: input },
    (w) => w,
    ltiUnavailable,
  );

export const deleteLtiPlatform = (platformId: string) =>
  viaServiceWrite<Record<string, never>, boolean>(
    SVC,
    `/api/lti/platforms/${enc(platformId)}`,
    { method: "DELETE" },
    () => true,
    ltiUnavailable,
  );

export const mintLtiDynamicRegistrationToken = (input?: { label?: string }) =>
  viaServiceWrite<
    { registrationUrl: string; expiresAt: string; tenantId: string },
    { registrationUrl: string; expiresAt: string; tenantId: string }
  >(
    SVC,
    "/api/lti/dynamic-registration/tokens",
    { method: "POST", body: input ?? {} },
    (w) => w,
    ltiUnavailable,
  );

export const getLtiPosture = () =>
  viaService<LtiPostureSummary, LtiPostureSummary>(
    SVC,
    "/api/lti/posture",
    (w) => w,
    ltiUnavailable,
  );
