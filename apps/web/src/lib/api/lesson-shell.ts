/**
 * Adaptive Lesson Shell client, the API layer for the structured lesson
 * experience at /learner/stage/[tutorId] and /learner/homework.
 *
 * Transport follows the platform's F-10 "real local fallback" pattern
 * (see listTutorsForLearner): try learning-svc through the BFF proxy first;
 * when that service is unconfigured/unreachable (the self-contained PGlite
 * topology, local dev, e2e) fall back to the in-process first-party routes
 * under /api/lesson-shell/*, the SAME engine, never a fixture.
 */
import type { ClientCapabilities } from "@aivo/lesson-shell/client";
import type {
  AnswerRequest,
  AnswerResponse,
  LessonExplainerDescriptor,
  PrepareLessonResponse,
  PrepareAcceptStatus,
  ResponseMethod,
  ClientShellEventType,
  SessionSummary,
  TaskBinding,
  TaskDraftRequest,
  TaskSupportRequest,
  TaskSupportResumeState,
  TutorShellDefinition,
  ClientStep,
} from "@aivo/lesson-shell/client";
import type { Result } from "@/lib/contracts/types";
import type { LearnerSkillProgress } from "@/lib/lesson-shell/skill-progress";
import { LearnerRecognitionProjectionSchema, type LearnerRecognitionProjection } from "@aivo/tutor-surface-protocol";
// Type-only import (erased at runtime): the closed profile-state vocabulary
// lives beside the readiness adapters so pure modules and tests can share
// it without pulling this transport module in.
import type { AgentProfileState } from "@/lib/lesson-shell/readiness";
import type { LearnerStageCapabilities } from "@aivo/tutor-surface-protocol";
import { apiUrl, authHeaders } from "./wire/base";
import { fetchWithDeadline, READ_TIMEOUT_MS, timeoutError } from "./wire/timeout";

/**
 * The documented setup-degrade codes: "the service is simply not configured
 * or reachable here", never a real decline. Exported so the sibling dual
 * transports that face OTHER services (lib/api/learner-preferences.ts against
 * the assessment BFF) share this ONE definition instead of re-deciding which
 * failures mean the local mirror should answer.
 */
export const SETUP_CODES = new Set(["SERVICE_UNCONFIGURED", "SERVICE_UNREACHABLE", "SVC_502", "SVC_503"]);

/**
 * The subset of SETUP_CODES that means "the service exists here but THIS
 * response was lost" (the BFF proxy's own 502 when `fetch(learning-svc)`
 * throws, or an upstream 502/503) as opposed to "not configured here"
 * (`SERVICE_UNCONFIGURED`, where the local mirror IS the authority).
 */
export const TRANSIENT_SETUP_CODES = new Set(["SERVICE_UNREACHABLE", "SVC_502", "SVC_503"]);

/**
 * What the local mirror answers for a resource it never owned: the envelope
 * refusal of every first-party route (`fail("NOT_FOUND", …, 404)`) or a
 * bare 404 (no such local route). D01 §1 (C04 contract): a lost response on
 * a learning-svc session must stay the lost response it is.
 */
const FALLBACK_NOT_OWNED_CODES = new Set(["NOT_FOUND", "SVC_404"]);

function err<T>(code: string, message: string): Result<T> {
  return { status: "error", error: { code, message, ref: `AIVO-LESSON-${code}` } };
}

/**
 * Raw JSON call helper that tolerates both envelope and bare payloads.
 *
 * Exported for the sibling learner clients (lib/api/learner-home.ts) so the
 * envelope/bare tolerance and the error mapping have ONE definition.
 * `refTag` only names the surface in the support-correlation ref.
 */
export async function jsonCall<T>(
  path: string,
  body?: unknown,
  method?: string,
  refTag = "LESSON",
  expectedStatus?: number | "classify",
  idempotencyKey?: string,
): Promise<Result<T>> {
  const resolvedMethod = method ?? (body === undefined ? "GET" : "POST");
  const init: RequestInit = {
    method: resolvedMethod,
    headers: {
      accept: "application/json",
      ...(body === undefined ? {} : { "content-type": "application/json" }),
      ...authHeaders(),
      ...(idempotencyKey ? { "idempotency-key": idempotencyKey } : {}),
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  };
  const networkError: Result<T> = {
    status: "error",
    error: { code: "NETWORK", message: "Network error", ref: `AIVO-${refTag}-NETWORK` },
  };
  let res: Response;
  if (resolvedMethod === "GET") {
    // Reads get the F02 deadline + one retry on a lost request (dual() owns
    // the 502/503 → mirror decision). Writes keep their exact failure shape:
    // the lesson outbox classifies NETWORK and owns write retry.
    const outcome = await fetchWithDeadline(apiUrl(path), init, { timeoutMs: READ_TIMEOUT_MS, retry: true, retryOnStatus: false });
    if (outcome.kind === "timeout") return { status: "error", error: timeoutError() };
    if (outcome.kind !== "response") return networkError;
    res = outcome.res;
  } else {
    try {
      res = await fetch(apiUrl(path), init);
    } catch {
      return networkError;
    }
  }
  const payload = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  if (((typeof expectedStatus === "number" && res.status !== expectedStatus) || (expectedStatus === "classify" && !res.ok)) && payload?.status !== "error") {
    return { status: "error", error: { code: `SVC_${res.status}`, message: `Request failed (${res.status})`, ref: `AIVO-${refTag}-${res.status}`, details: payload ?? undefined } };
  }
  if (payload && (payload.status === "success" || payload.status === "error")) {
    if (expectedStatus !== undefined && payload.status === "error" && payload.error && typeof payload.error === "object") {
      const error = payload.error as Result<T>["error"];
      if (error) return { status: "error", error: { ...error, details: { ...error.details, httpStatus: res.status } } };
    }
    return payload as unknown as Result<T>;
  }
  if (!res.ok) {
    const message =
      (typeof payload?.error === "string" && payload.error) ||
      (typeof (payload?.error as { message?: string })?.message === "string" &&
        (payload!.error as { message: string }).message) ||
      `Request failed (${res.status})`;
    return {
      status: "error",
      error: { code: `SVC_${res.status}`, message, ref: `AIVO-${refTag}-${res.status}`, details: payload ?? undefined },
    };
  }
  return { status: "success", data: payload as T };
}

/**
 * The typed refusal code a service body carries (`{ code }` or the
 * learning-experience envelope `{ error: { code } }`), or null for an
 * untyped/infrastructure body. Exported for the sibling dual transports.
 */
export function typedServiceRefusalCode(details: unknown): string | null {
  if (!details || typeof details !== "object") return null;
  const d = details as { code?: unknown; error?: unknown; status?: unknown };
  if (d.status === "error") return null; // the BFF's own envelope (SERVICE_UNCONFIGURED/UNREACHABLE)
  if (typeof d.code === "string" && d.code.length > 0) return d.code;
  const inner = d.error as { code?: unknown } | null;
  if (inner && typeof inner === "object" && typeof inner.code === "string" && inner.code.length > 0) return inner.code;
  return null;
}

/**
 * Try the learning-svc BFF route; on setup-degrade run the local route.
 *
 * Exported so the other learning-svc-backed learner clients (lib/api/
 * learner-home.ts) share ONE definition of "which failures mean the service
 * is simply not configured here". A real 4xx/409 is surfaced, never retried
 * locally: the two route trees answer the same contract, so a decline from
 * one is a decline.
 *
 * D01 §1 (C04): when the service is configured but the response was LOST
 * (`TRANSIENT_SETUP_CODES`) and the local mirror answers "not found" for
 * what the call names (a learning-svc session it never owned, a summary it
 * never stored), the caller gets the PRIMARY's transient back — with the
 * mirror's refusal under `details.fallback` for the operator diagnostic —
 * never the mirror's 404. A transient is retryable with the same attempt
 * key (the server replays the receipt it may well have committed); a 404
 * would read as a definitive refusal and send the learner out of the
 * lesson. Under `SERVICE_UNCONFIGURED` the mirror is the authority and its
 * answer stands, 404 included.
 */
export async function dual<T>(svcPath: string, localPath: string, body?: unknown, method?: string, expectedStatus?: number | "classify", idempotencyKey?: string): Promise<Result<T>> {
  const viaSvc = await jsonCall<T>(`/api/bff/learning${svcPath}`, body, method, "LESSON", expectedStatus, idempotencyKey);
  return resolveServiceResult(viaSvc, localPath, body, method, expectedStatus);
}

async function resolveServiceResult<T>(viaSvc: Result<T>, localPath: string, body?: unknown, method?: string, expectedStatus?: number | "classify"): Promise<Result<T>> {
  if (viaSvc.status === "success") return viaSvc;
  // A 502/503 that carries learning-svc's own TYPED refusal (e.g.
  // profile_temporarily_unavailable, lesson_generation_unavailable) is the
  // configured service declining, not a lost response: the web-local mirror
  // must never answer it — that mirror plans without the governing profile,
  // so falling back would serve a lesson missing required accommodations
  // (Profile Visibility & Recap §1, A07 regression).
  if (viaSvc.error && typedServiceRefusalCode(viaSvc.error.details) !== null) return viaSvc;
  if (viaSvc.error && SETUP_CODES.has(viaSvc.error.code)) {
    const viaLocal = await jsonCall<T>(localPath, body, method, "LESSON", expectedStatus);
    if (
      viaLocal.status === "error" &&
      viaLocal.error &&
      TRANSIENT_SETUP_CODES.has(viaSvc.error.code) &&
      FALLBACK_NOT_OWNED_CODES.has(viaLocal.error.code)
    ) {
      return {
        status: "error",
        error: {
          ...viaSvc.error,
          details: {
            ...(viaSvc.error.details ?? {}),
            fallback: { code: viaLocal.error.code, message: viaLocal.error.message },
          },
        },
      };
    }
    return viaLocal;
  }
  return viaSvc;
}

/**
 * The backend-authoritative tutor shell registry (14 tutors + the homework
 * mode shell). Used to paint the real tutor skin while a session prepares
 * (and on prepare system-states that carry no identity) instead of the
 * neutral fallback.
 */
export function listLessonShellTutors(learnerId?: string): Promise<
  Result<{
    tutors: TutorShellDefinition[];
    homework: TutorShellDefinition;
    /** IX01 §5: present only when called with a learnerId. */
    learnerId?: string;
    readiness?: Record<string, { readiness: string; nextLessonTitle: string | null; deliveryBand: string | null }>;
    /** C10: fresh lesson starts are paused; saved sessions remain resumable. */
    lessonServing?: { state: "paused"; code: "lesson_generation_paused"; retryable: true };
  }>
> {
  const q = learnerId ? `?learnerId=${encodeURIComponent(learnerId)}` : "";
  return dual(`/api/learning/lesson-shell/tutors${q}`, `/api/lesson-shell/tutors${q}`);
}

export interface HomeworkIntakeResult {
  intakeId: string | null;
  tutorSlug: string;
  detectedSubject: string;
  confidence: "chip" | "keyword" | "fallback";
  objectiveGuess?: Record<string, unknown> | null;
  /**
   * HW-01: the learner's typed question as the server persisted it (sanitized,
   * bounded). The confirm card shows it so a subject-only confirmation never
   * stands in for the real task. Null for a subject-chip intake.
   */
  taskText?: string | null;
  banner: string;
}

export interface LearnerAssignment {
  id: string;
  title: string;
  subject: string;
  status: "active" | "withdrawn" | "archived" | string;
  version: number;
  dueAt: string | null;
  dueTz: string | null;
  withdrawnAt: string | null;
  objectiveSnapshot: Record<string, unknown> | null;
  learnerIds: string[];
  /** Joined on the learner list so the card can name the teacher (D05). */
  teacher?: { id: string; displayName: string | null };
}

export interface AssignmentDetail {
  id: string;
  version: number;
  status: string;
  teacher: { id: string; displayName: string | null };
  objectiveSnapshot: Record<string, unknown> | null;
  dueAt: string | null;
  tz: string | null;
  returnTo: string;
  priorVersions: { version: number; changeReason: string | null; createdAt: string }[];
}

export function getAssignment(assignmentId: string): Promise<Result<AssignmentDetail>> {
  return dual<AssignmentDetail>(
    `/api/learning/assignments/${encodeURIComponent(assignmentId)}`,
    `/api/assignments/${encodeURIComponent(assignmentId)}`,
  );
}

export function patchAssignment(
  assignmentId: string,
  body: { objectiveSnapshot?: Record<string, unknown>; dueAt?: string | null; dueTz?: string | null; changeReason?: string },
): Promise<Result<LearnerAssignment>> {
  return dual<LearnerAssignment>(
    `/api/learning/assignments/${encodeURIComponent(assignmentId)}`,
    `/api/assignments/${encodeURIComponent(assignmentId)}`,
    body,
    "PATCH",
  );
}

export function withdrawAssignment(assignmentId: string): Promise<Result<LearnerAssignment>> {
  return dual<LearnerAssignment>(
    `/api/learning/assignments/${encodeURIComponent(assignmentId)}/withdraw`,
    `/api/assignments/${encodeURIComponent(assignmentId)}/withdraw`,
    {},
  );
}

/** Teacher's own adaptive assignments list (D05 teacher surface). */
export function listTeacherAssignments(): Promise<Result<LearnerAssignment[]>> {
  return dual<LearnerAssignment[]>("/api/learning/assignments", "/api/assignments");
}

export interface CreateAdaptiveAssignmentInput {
  title: string;
  subject: string;
  skillCode?: string;
  standardCode?: string;
  classroomId?: string;
  groupId?: string;
  targetType?: "class" | "group" | "learner";
  learnerIds?: string[];
  dueAt?: string | null;
  dueTz?: string | null;
  priorityObjective?: boolean;
  objectiveSnapshot?: Record<string, unknown>;
}

/** PR2: Create a standards-/skill-aligned adaptive assignment (decoupled from CLASSROOM_LIVE_SESSIONS). */
export function createAssignment(
  body: CreateAdaptiveAssignmentInput,
): Promise<Result<LearnerAssignment>> {
  return dual<LearnerAssignment>(
    "/api/learning/assignments",
    "/api/assignments",
    body,
    "POST",
  );
}

interface AssignmentRecipient { id: string; name: string }

export function listAssignmentClasses(): Promise<Result<{ classes: AssignmentRecipient[] }>> {
  return dual("/api/learning/teacher/assignment-targets", "/api/learning/teacher/assignment-targets");
}

export function listAssignmentRecipients(classroomId: string): Promise<Result<{
  learners: AssignmentRecipient[]; groups: Array<AssignmentRecipient & { learnerIds: string[] }>;
}>> {
  const path = `/api/learning/teacher/assignment-targets?classroomId=${encodeURIComponent(classroomId)}`;
  return dual(path, path);
}

export interface AssignmentSkillOption {
  skillCode: string;
  label: string;
  subject: string;
  subDomain: string | null;
  gradeBand: string | null;
  frameworkRefs: string[];
}

export function listSkillsForAssignmentPicker(params?: {
  subject?: string;
  gradeBand?: string;
  q?: string;
  limit?: number;
}): Promise<Result<{ skills: AssignmentSkillOption[]; total: number }>> {
  const qs = new URLSearchParams();
  if (params?.subject) qs.set("subject", params.subject);
  if (params?.gradeBand) qs.set("gradeBand", params.gradeBand);
  if (params?.q) qs.set("q", params.q);
  if (params?.limit) qs.set("limit", String(params.limit));
  const suffix = qs.toString() ? `?${qs.toString()}` : "";
  return dual<{ skills: AssignmentSkillOption[]; total: number }>(
    `/api/learning/skills/picker${suffix}`,
    `/api/learning/skills/picker${suffix}`,
  );
}

export interface ClassMasteryGroupMember {
  learnerId: string;
  name: string;
  masteryScore: number | null;
}

export interface ClassMasteryGroupsResponse {
  classroomId: string;
  subject: string | null;
  totalLearners: number;
  groups: {
    needsReteach: ClassMasteryGroupMember[];
    corePractice: ClassMasteryGroupMember[];
    extension: ClassMasteryGroupMember[];
    unassessed: ClassMasteryGroupMember[];
  };
}

export function getClassMasteryGroups(
  classroomId: string,
  subject?: string,
): Promise<Result<ClassMasteryGroupsResponse>> {
  const qs = subject ? `?subject=${encodeURIComponent(subject)}` : "";
  const url = `/api/learning/teacher/classes/${encodeURIComponent(classroomId)}/mastery-groups${qs}`;
  return dual<ClassMasteryGroupsResponse>(url, url);
}

export function listLearnerAssignments(learnerId: string): Promise<Result<LearnerAssignment[]>> {
  return dual<LearnerAssignment[]>(
    `/api/learning/learners/${encodeURIComponent(learnerId)}/assignments`,
    "/api/homework/assignments",
    undefined,
  );
}

export function confirmHomeworkIntake(
  intakeId: string,
  objective?: Record<string, unknown>,
): Promise<Result<{ intakeId: string; status: string; objective: Record<string, unknown> | null; tutorSlug: string | null }>> {
  return dual(
    `/api/learning/lesson-shell/homework/intake/${encodeURIComponent(intakeId)}/confirm`,
    `/api/lesson-shell/homework/intake/${encodeURIComponent(intakeId)}/confirm`,
    { objective: objective ?? null },
  );
}

export function rejectHomeworkIntake(intakeId: string): Promise<Result<{ intakeId: string; status: string }>> {
  return dual(
    `/api/learning/lesson-shell/homework/intake/${encodeURIComponent(intakeId)}/reject`,
    `/api/lesson-shell/homework/intake/${encodeURIComponent(intakeId)}/reject`,
    {},
  );
}

/** Capability keys a client may drop, once, when an older learning-svc rejects them by name. */
const PREPARE_DROPPABLE_CAPABILITIES: ReadonlySet<string> = new Set([
  "evidence_form",
  "generated_actions",
  // B6.7: a service built before the regulation-support widgets has no such
  // supports, so it cannot have required them.
  "first_then",
  "visual_timer",
  // D7-B2: a service built before D7 can only serve V1. The two keys go together.
  "learner_experience_v2",
  "supported_activity_contract",
]);

/** Downgrade only the renderer and widget flags explicitly rejected by an older service.
 * Keep unrelated support requirements and the original preparation key. */
function legacyCapabilities(error: Result<PrepareLessonResponse>["error"], input?: ClientCapabilities) {
  return capabilitiesWithoutRejected(error, input, PREPARE_DROPPABLE_CAPABILITIES);
}

/**
 * The declared capabilities minus the keys an older service rejected as
 * unrecognised, or null when the refusal is anything else or names a key
 * outside `droppable` (a support capability is never silently dropped).
 */
export function capabilitiesWithoutRejected<T extends Record<string, unknown>>(
  error: { code?: string; details?: Record<string, unknown> } | undefined,
  input: T | undefined,
  droppable: ReadonlySet<string>,
): T | null {
  const details = error?.details as { code?: unknown; httpStatus?: unknown; issues?: unknown } | undefined;
  if (!input || error?.code !== "SVC_400" || details?.code !== "invalid_client_capabilities" ||
      (details.httpStatus !== undefined && details.httpStatus !== 400)) return null;
  const issues = details.issues;
  if (!Array.isArray(issues) || issues.length !== 1 || issues[0]?.code !== "unrecognized_keys" ||
      !Array.isArray(issues[0].path) || issues[0].path.length !== 0) return null;
  const keys: unknown = issues[0].keys;
  if (!Array.isArray(keys) || !keys.length || new Set(keys).size !== keys.length) return null;
  const capabilities: Record<string, unknown> = { ...input };
  for (const key of keys as unknown[]) {
    if (typeof key !== "string" || !droppable.has(key) || !declared(key, (input as Record<string, unknown>)[key])) return null;
    for (const partner of CAPABILITY_GROUPS[key] ?? [key]) delete capabilities[partner];
  }
  return capabilities as T;
}

/** Keys that are only meaningful together: dropping one drops the whole group. */
const V2_EXPERIENCE_KEYS = ["learner_experience_v2", "supported_activity_contract"] as const;
const CAPABILITY_GROUPS: Readonly<Record<string, readonly string[]>> = {
  learner_experience_v2: V2_EXPERIENCE_KEYS,
  supported_activity_contract: V2_EXPERIENCE_KEYS,
};

/** Was this key actually declared by the client (so dropping it is a real downgrade)? */
function declared(key: string, value: unknown): boolean {
  return key === "supported_activity_contract" ? value === "v2" : value === true;
}

/** Older services can serve authored lessons. Accept their lesson content only with
 * the source and session identity the service recorded when it prepared that lesson. */
function verifyLegacyLesson(
  result: Result<PrepareLessonResponse>,
  request: { mode?: "lesson" | "homework"; resumeSessionId?: string },
): Result<PrepareLessonResponse> {
  const data = result.data;
  if (result.status !== "success" || !data || !["ready", "placement_deferred", "resume"].includes(data.status)) return result;
  const sessionId = data.status === "resume" ? data.resume?.sessionId : data.sessionId;
  const sessionMatches = typeof sessionId === "string" && sessionId.trim().length > 0 &&
    (request.resumeSessionId === undefined || sessionId === request.resumeSessionId) &&
    (data.sessionId === undefined || data.sessionId === sessionId);
  const isGenerated = (data.contentSource === "generated" || data.contentSource === "generated_reviewed") &&
    !data.fallbackReason && (data.serveState === undefined || ["fresh", "cached", "reserve"].includes(data.serveState)) &&
    (data.servedStage === undefined || data.servedStage === "lesson");
  const isHomeworkStage = request.mode === "homework" && data.servedStage === "homework_socratic_stage" &&
    data.contentSource === "authored" && data.serveState === "authored" && !data.fallbackReason;
  if (sessionMatches && (data.status === "resume" || data.lesson) && (isGenerated || isHomeworkStage)) return result;
  return {
    status: "error",
    error: {
      code: "lesson_generation_paused",
      message: "The lesson service could not confirm a generated lesson.",
      ref: "AIVO-LESSON-GENERATED-SOURCE-UNCONFIRMED",
      details: { code: "lesson_generation_paused", reason: "generated_source_unconfirmed" },
    },
  };
}

export const PREPARE_WRITE_TIMEOUT_MS = 45_000;
export const PREPARE_RECONCILE_BUDGET_MS = 120_000;
export const PREPARE_RECONCILE_POLL_MS = 2_000;

export interface PrepareLessonShellOptions {
  signal?: AbortSignal;
  onPreparing?: () => void;
  /** Opt into HTTP 202 `preparing` by appending `"preparing"` to outgoing `acceptsStatuses`. */
  acceptPreparing?: boolean;
  /** Reclaim at most once after the server confirms this exact key expired. */
  retryExpired?: boolean;
  writeTimeoutMs?: number;
  reconcileBudgetMs?: number;
  pollIntervalMs?: number;
}

/**
 * Authorized read-only reconciliation for an idempotent lesson-shell prepare
 * operation (`GET /api/learning/lesson-shell/prepare`). Used when a cold
 * prepare answers HTTP 202 `preparing` or when a POST response is lost.
 */
export async function reconcileLessonShellPrepare(
  input: { learnerId: string; tutorSlug: string },
  operationKey: string,
  opts?: { signal?: AbortSignal },
): Promise<Result<PrepareLessonResponse>> {
  const qs = `learnerId=${encodeURIComponent(input.learnerId)}&tutorSlug=${encodeURIComponent(input.tutorSlug)}`;
  const path = `/api/bff/learning/api/learning/lesson-shell/prepare?${qs}`;
  const init: RequestInit = {
    method: "GET",
    headers: {
      accept: "application/json",
      ...authHeaders(),
      "idempotency-key": operationKey,
    },
    ...(opts?.signal ? { signal: opts.signal } : {}),
  };
  const outcome = await fetchWithDeadline(apiUrl(path), init, {
    timeoutMs: READ_TIMEOUT_MS,
    retry: true,
    retryOnStatus: false,
  });
  if (outcome.kind === "aborted") {
    return { status: "error", error: { code: "ABORTED", message: "Cancelled", ref: "AIVO-LESSON-ABORTED" } };
  }
  if (outcome.kind === "timeout") return { status: "error", error: timeoutError() };
  if (outcome.kind !== "response") {
    return { status: "error", error: { code: "NETWORK", message: "Network error", ref: "AIVO-LESSON-NETWORK" } };
  }
  const res = outcome.res;
  const payload = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  if (!res.ok) {
    const message =
      (typeof payload?.error === "string" && payload.error) ||
      (typeof (payload?.error as { message?: string })?.message === "string" &&
        (payload!.error as { message: string }).message) ||
      `Request failed (${res.status})`;
    return {
      status: "error",
      error: { code: `SVC_${res.status}`, message, ref: `AIVO-LESSON-${res.status}`, details: payload ?? undefined },
    };
  }
  return { status: "success", data: payload as unknown as PrepareLessonResponse };
}

function abortableDelay(ms: number, signal?: AbortSignal): Promise<boolean> {
  return new Promise((resolve) => {
    if (signal?.aborted) return resolve(false);
    const t = setTimeout(() => {
      signal?.removeEventListener("abort", onAbort);
      resolve(true);
    }, ms);
    const onAbort = () => {
      clearTimeout(t);
      resolve(false);
    };
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}

async function postPrepareWithDeadline(
  path: string,
  body: unknown,
  idempotencyKey: string,
  opts?: { signal?: AbortSignal; timeoutMs?: number },
): Promise<{ result: Result<PrepareLessonResponse>; httpStatus: number | null; ambiguous: boolean }> {
  const init: RequestInit = {
    method: "POST",
    headers: {
      accept: "application/json",
      "content-type": "application/json",
      ...authHeaders(),
      "idempotency-key": idempotencyKey,
    },
    body: JSON.stringify(body),
    ...(opts?.signal ? { signal: opts.signal } : {}),
  };
  const outcome = await fetchWithDeadline(apiUrl(path), init, {
    timeoutMs: opts?.timeoutMs ?? PREPARE_WRITE_TIMEOUT_MS,
    retry: false,
  });
  if (outcome.kind === "aborted") {
    return {
      result: { status: "error", error: { code: "ABORTED", message: "Cancelled", ref: "AIVO-LESSON-ABORTED" } },
      httpStatus: null,
      ambiguous: false,
    };
  }
  if (outcome.kind === "timeout") {
    return { result: { status: "error", error: timeoutError() }, httpStatus: null, ambiguous: true };
  }
  if (outcome.kind !== "response") {
    return {
      result: { status: "error", error: { code: "NETWORK", message: "Network error", ref: "AIVO-LESSON-NETWORK" } },
      httpStatus: null,
      ambiguous: true,
    };
  }
  const res = outcome.res;
  const payload = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  if (res.status === 504) {
    return {
      result: {
        status: "error",
        error: { code: "SVC_504", message: "Gateway timeout", ref: "AIVO-LESSON-504", details: payload ?? undefined },
      },
      httpStatus: 504,
      ambiguous: true,
    };
  }
  if (!res.ok) {
    if (payload && payload.status === "error" && payload.error && typeof payload.error === "object") {
      const error = payload.error as Result<PrepareLessonResponse>["error"];
      if (error) {
        return {
          result: { status: "error", error: { ...error, details: { ...error.details, httpStatus: res.status } } },
          httpStatus: res.status,
          ambiguous: false,
        };
      }
    }
    const message =
      (typeof payload?.error === "string" && payload.error) ||
      (typeof (payload?.error as { message?: string })?.message === "string" &&
        (payload!.error as { message: string }).message) ||
      `Request failed (${res.status})`;
    return {
      result: {
        status: "error",
        error: { code: `SVC_${res.status}`, message, ref: `AIVO-LESSON-${res.status}`, details: payload ?? undefined },
      },
      httpStatus: res.status,
      ambiguous: false,
    };
  }
  if (payload && (payload.status === "success" || payload.status === "error")) {
    return { result: payload as unknown as Result<PrepareLessonResponse>, httpStatus: res.status, ambiguous: false };
  }
  return { result: { status: "success", data: payload as unknown as PrepareLessonResponse }, httpStatus: res.status, ambiguous: false };
}

/**
 * A prepare operation the server REFUSED is a refusal whatever status line
 * carried it. learning-svc answers one with 503/409, but an intermediary that
 * rewrites the status to 2xx would otherwise hand the hook a "success" with
 * no session and no lesson, which it would try to start. This turns such a
 * body back into the typed error the hook already handles, with the body
 * (codes only) under `details`.
 */
export function refusedPrepareAsError(result: Result<PrepareLessonResponse>): Result<PrepareLessonResponse> {
  if (result.status !== "success" || !result.data) return result;
  const body = result.data as unknown as Record<string, unknown>;
  if (body.operationState !== "refused") return result;
  const code =
    (typeof body.code === "string" && body.code) ||
    (typeof body.error === "string" && body.error) ||
    "prepare_operation_refused";
  return {
    status: "error",
    error: {
      code,
      message: "This lesson could not be prepared.",
      ref: "AIVO-LESSON-PREPARE-REFUSED",
      details: body,
    },
  };
}

export async function prepareLessonShell(input: {
  learnerId: string;
  tutorSlug: string;
  mode?: "lesson" | "homework";
  resumeSessionId?: string;
  startFresh?: boolean;
  /** Syllabus-sync WS11: launch a parent-approved holiday-plan item, the
   *  server validates the plan is ACTIVE and pins the item's objective. */
  holidayPlanItemId?: string;
  /** D05 assigned / homework entry (§15) — server-validated. */
  entrySource?: "teacher_assigned" | "homework_upload";
  assignmentId?: string;
  assignmentVersion?: number;
  intakeId?: string;
  taskOccurrenceId?: string;
  todayCommandId?: string;
  todayLessonId?: string;
  todayObjectiveId?: string;
  /** IX01 §6: the intake's resolved skill; the server re-validates it (422 unknown_graph_skill). */
  objectiveGraphSkillId?: string;
  /** IX01 §6: a learner-presented open topic; practice only, kill-switched server-side. */
  openTopic?: { subjectText: string };
  clientCapabilities?: ClientCapabilities;
  /** Additive prepare statuses this client handles (`OPT_IN_PREPARE_STATUSES`); others fall back to `ready`. */
  acceptsStatuses?: PrepareAcceptStatus[];
}, idempotencyKey?: string, opts?: PrepareLessonShellOptions): Promise<Result<PrepareLessonResponse>> {
  const path = "/api/bff/learning/api/learning/lesson-shell/prepare";
  if (!idempotencyKey) {
    const first = refusedPrepareAsError(await jsonCall<PrepareLessonResponse>(path, input, "POST", "LESSON", "classify"));
    const capabilities = first.status === "error" ? legacyCapabilities(first.error, input.clientCapabilities) : null;
    if (!capabilities) return resolveServiceResult(first, "/api/lesson-shell/prepare", input);
    const second = await jsonCall<PrepareLessonResponse>(path, { ...input, clientCapabilities: capabilities }, "POST", "LESSON", "classify");
    return verifyLegacyLesson(second, input);
  }

  const wireBody = opts?.acceptPreparing
    ? {
        ...input,
        acceptsStatuses: Array.isArray(input.acceptsStatuses)
          ? input.acceptsStatuses.includes("preparing")
            ? input.acceptsStatuses
            : [...input.acceptsStatuses, "preparing" as const]
          : (["preparing"] as PrepareAcceptStatus[]),
      }
    : input;
  const startedAt = Date.now();
  let initial = await postPrepareWithDeadline(path, wireBody, idempotencyKey, {
    signal: opts?.signal,
    timeoutMs: opts?.writeTimeoutMs,
  });
  let initialData = initial.result.status === "success" ? (initial.result.data as unknown as Record<string, unknown> | undefined) : undefined;
  let isPending =
    initial.httpStatus === 202 &&
    (initialData?.status === "preparing" || initialData?.operationState === "pending");
  // An older service that rejects the new capability keys gets one downgraded
  // POST under the same key, with the same deadline, cancellation and
  // reconciliation as the first.
  let downgraded = false;

  if (!isPending && !initial.ambiguous) {
    const first = refusedPrepareAsError(initial.result);
    const capabilities = first.status === "error" ? legacyCapabilities(first.error, input.clientCapabilities) : null;
    if (!capabilities) return resolveServiceResult(first, "/api/lesson-shell/prepare", input);
    downgraded = true;
    initial = await postPrepareWithDeadline(path, { ...wireBody, clientCapabilities: capabilities }, idempotencyKey, {
      signal: opts?.signal,
      timeoutMs: opts?.writeTimeoutMs,
    });
    if (initial.result.status === "error" && initial.result.error?.code === "ABORTED") return initial.result;
    initialData = initial.result.status === "success" ? (initial.result.data as unknown as Record<string, unknown> | undefined) : undefined;
    isPending =
      initial.httpStatus === 202 &&
      (initialData?.status === "preparing" || initialData?.operationState === "pending");
    if (!isPending && !initial.ambiguous) return verifyLegacyLesson(initial.result, input);
  }
  const reconciled = await reconcilePreparedLesson(idempotencyKey);
  return downgraded ? verifyLegacyLesson(reconciled, input) : reconciled;

  async function reconcilePreparedLesson(idempotencyKey: string): Promise<Result<PrepareLessonResponse>> {

  // Cold-path 202 `preparing` or ambiguous write (timeout / network / 504):
  // reconcile ONLY via authorized read `GET /lesson-shell/prepare` with the
  // same Idempotency-Key — never replaying POST blindly.
  opts?.onPreparing?.();
  const reconcileBudgetMs = opts?.reconcileBudgetMs ?? PREPARE_RECONCILE_BUDGET_MS;
  const defaultPollMs = opts?.pollIntervalMs ?? PREPARE_RECONCILE_POLL_MS;
  let waitMs = initial.ambiguous
    ? 0
    : typeof initialData?.retryAfterMs === "number" && Number.isFinite(initialData.retryAfterMs)
      ? Math.min(5_000, Math.max(50, initialData.retryAfterMs))
      : defaultPollMs;

  while (Date.now() - startedAt < reconcileBudgetMs) {
    if (opts?.signal?.aborted) {
      return { status: "error", error: { code: "ABORTED", message: "Cancelled", ref: "AIVO-LESSON-ABORTED" } };
    }
    if (waitMs > 0) {
      const remaining = reconcileBudgetMs - (Date.now() - startedAt);
      if (remaining <= 0) break;
      const okWait = await abortableDelay(Math.min(waitMs, remaining), opts?.signal);
      if (!okWait) {
        return { status: "error", error: { code: "ABORTED", message: "Cancelled", ref: "AIVO-LESSON-ABORTED" } };
      }
    }
    const polled = await reconcileLessonShellPrepare(
      { learnerId: input.learnerId, tutorSlug: input.tutorSlug },
      idempotencyKey,
      { signal: opts?.signal },
    );
    if (polled.status === "success" && polled.data) {
      const pd = polled.data as unknown as Record<string, unknown>;
      if (pd.operationState === "pending" || pd.status === "preparing") {
        waitMs =
          typeof pd.retryAfterMs === "number" && Number.isFinite(pd.retryAfterMs)
            ? Math.min(5_000, Math.max(50, pd.retryAfterMs))
            : defaultPollMs;
        continue;
      }
      if (pd.operationState === "expired" || pd.status === "expired") {
        // Only a terminal, scoped GET can authorize another attempt. Reuse
        // the key so a concurrent completion is replayed instead of duplicated.
        if (opts?.acceptPreparing && opts.retryExpired !== false && !opts.signal?.aborted &&
            pd.operationKey === idempotencyKey && pd.code === "prepare_operation_expired" &&
            pd.retryable === true && pd.operationState === "expired" && pd.status === "expired" && !pd.sessionId) {
          return prepareLessonShell(input, idempotencyKey, { ...opts, retryExpired: false });
        }
        return {
          status: "error",
          error: {
            code: "prepare_operation_expired",
            message: "Lesson preparation expired. Please try again.",
            ref: "AIVO-LESSON-PREPARE-EXPIRED",
            details: { code: "prepare_operation_expired", operationState: "expired", retryable: true },
          },
        };
      }
      return refusedPrepareAsError(polled);
    }
    if (polled.status === "error" && polled.error) {
      // 404 after an ambiguous write means the server never recorded it (or predates GET reconcile):
      // return the original ambiguous failure honestly instead of replaying POST.
      if (polled.error.code === "SVC_404" && initial.ambiguous) {
        return initial.result;
      }
      // Typed service refusal (503 lesson_gate_failed, 409 content_quarantined, etc.): never fall back.
      if (typedServiceRefusalCode(polled.error.details) !== null || polled.error.code === "SVC_503" || polled.error.code === "SVC_409") {
        return polled;
      }
      return polled;
    }
  }

  return initial.ambiguous
    ? initial.result
    : { status: "error", error: timeoutError() };
  }
}

export interface AdaptLessonResponse {
  learnerStagePatch: unknown;
  planVersion: number;
  replacementSteps: ClientStep[] | null;
  revision: { disposition: "in_place" | "inserted" | "refused"; cursorStepId: string; returnStepId: string };
}
export function adaptLessonShell(sessionId: string, input: { requestId: string; stepId: string; basePlanVersion: number; signal: "explain_another_way"; learnerStage: { capabilities: LearnerStageCapabilities } }): Promise<Result<AdaptLessonResponse>> {
  return jsonCall(`/api/bff/learning/api/learning/lesson-shell/${encodeURIComponent(sessionId)}/adapt`, input, "POST", "LESSON-ADAPT", "classify");
}

export function answerLessonShellStep(
  sessionId: string,
  input: {
    stepId: string;
    response: Record<string, unknown>;
    hintsUsed: number;
    clientMs?: number;
    /**
     * The shared wire enum from @aivo/lesson-shell, never a local copy of it.
     * Both backends validate against `answerRequestSchema`, so re-typing the
     * union here is exactly how the client used to refuse the alternative
     * access modes (aac, switch, partner, look) the server already accepted.
     */
    inputMode: AnswerRequest["inputMode"];
    clientEventId: string;
    pins?: AnswerRequest["pins"];
    /** D02/D03: a domain surface's structured response. */
    domainResponse?: { schema: string; value: unknown };
    /** task-support@v1: required for NOVA-WP / LANG-SENT / LANG-TENSE steps. */
    taskBinding?: TaskBinding;
    /** B10 §2.3: a verified speech-attempt receipt; only `attemptId`/`digest`, never raw audio. */
    speech?: AnswerRequest["speech"];
  },
): Promise<Result<AnswerResponse>> {
  const id = encodeURIComponent(sessionId);
  return dual<AnswerResponse>(
    `/api/learning/lesson-shell/${id}/answer`,
    `/api/lesson-shell/${id}/answer`,
    input,
  );
}

/** task-support@v1: the server's record of one served support. */
export interface TaskSupportServed {
  accepted: boolean;
  replayed: boolean;
  support: { id: string; category: string | null; content: string | null; presentation: unknown };
  /** Server-owned classification; adult surfaces only. */
  assistance: { kind: string; supportClass: string; evidenceEffect: string; affects: unknown; exposesAnswer: boolean };
  planVersion: number;
}

export interface TaskDraftSaved {
  saved: boolean;
  replayed: boolean;
  revision: number;
  savedAt: string;
}

/**
 * task-support@v1 supports and drafts live only on learning-svc; the
 * web-local runtime has neither, so its 404 reads as "not available here".
 */
export function requestLessonShellTaskSupport(sessionId: string, input: TaskSupportRequest): Promise<Result<TaskSupportServed>> {
  const id = encodeURIComponent(sessionId);
  return dual(`/api/learning/lesson-shell/${id}/task-support`, `/api/lesson-shell/${id}/task-support`, input);
}

export function saveLessonShellTaskDraft(sessionId: string, input: TaskDraftRequest): Promise<Result<TaskDraftSaved>> {
  const id = encodeURIComponent(sessionId);
  return dual(`/api/learning/lesson-shell/${id}/task-draft`, `/api/lesson-shell/${id}/task-draft`, input, "PUT");
}

/** Re-read the session's plan version + task-support resume state (stale binding recovery). */
export function getLessonShellTaskSupportState(
  sessionId: string,
): Promise<Result<{ planVersion?: number; contentVersion?: string; taskSupport?: TaskSupportResumeState | null }>> {
  const id = encodeURIComponent(sessionId);
  return dual(`/api/learning/lesson-shell/${id}`, `/api/lesson-shell/${id}`);
}

/**
 * Request how the learner answers this session (D1). The server stores an
 * accepted method on shell state. Dual transport like every other shell call.
 *
 * `method` is a ResponseMethod from @aivo/lesson-shell, the same closed enum
 * both backends validate against; acceptance still requires acknowledgement.
 */
export function setLessonShellResponseMethod(
  sessionId: string,
  method: ResponseMethod,
  clientEventId?: string,
): Promise<Result<{ accepted: boolean; method: ResponseMethod }>> {
  const id = encodeURIComponent(sessionId);
  return dual(
    `/api/learning/lesson-shell/${id}/response-method`,
    `/api/lesson-shell/${id}/response-method`,
    { method, ...(clientEventId ? { clientEventId } : {}) },
  );
}

export interface ShellEventInput {
  /** C04: the client-postable vocabulary only — the runtime-owned attempt/verdict/lifecycle rows are never posted by a client. */
  eventType: ClientShellEventType;
  stepId?: string;
  payload?: Record<string, unknown>;
  clientEventId: string;
}

export interface ShellEventResult {
  accepted: boolean;
  support: { kind: string; text: string } | null;
  shellState?: Record<string, unknown>;
  /** True when the event went to the durable offline outbox, not the server. */
  queued?: boolean;
}

export function sendLessonShellEvent(
  sessionId: string,
  input: ShellEventInput,
): Promise<Result<ShellEventResult>> {
  const id = encodeURIComponent(sessionId);
  return dual(`/api/learning/lesson-shell/${id}/event`, `/api/lesson-shell/${id}/event`, input);
}

/**
 * Backend-authoritative tutor-shell registry: the 14 tutor shells plus the
 * homework mode shell. The stages hub treats THIS as the authority for which
 * shells exist (a tutor added or retired server-side shows up without a web
 * release); the entitlement call decides which of them are unlocked.
 */
// (listLessonShellTutors is declared above with the canonical
// @aivo/lesson-shell TutorShellDefinition type, both remediation lines
// added this endpoint wrapper; one copy survives the merge.)

// ---- Personalized Lesson Explainer (ADR 0017) ------------------------------
// Engagement-only transport: nothing here can reach the step machine or the
// scoring ladder. Dual transport like every shell call, learning-svc BFF
// first, the in-process runtime on setup-degrade codes (the SAME composer +
// ledger engine on both paths). A failed event post is handled by the
// caller's durable outbox, never by fabricating success.

export interface ExplainerEventBody {
  eventType: string;
  explainerId: string;
  payload: Record<string, unknown>;
  clientEventId: string;
}

export function sendLessonShellExplainerEvent(
  sessionId: string,
  input: ExplainerEventBody,
): Promise<Result<{ accepted: boolean; duplicate: boolean; playback: LessonExplainerDescriptor["playback"] }>> {
  const id = encodeURIComponent(sessionId);
  return dual(`/api/learning/lesson-shell/${id}/explainer/events`, `/api/lesson-shell/${id}/explainer/events`, input);
}

export function getLessonShellExplainer(
  sessionId: string,
): Promise<Result<{ explainer: LessonExplainerDescriptor | null }>> {
  const id = encodeURIComponent(sessionId);
  return dual(`/api/learning/lesson-shell/${id}/explainer`, `/api/lesson-shell/${id}/explainer`);
}

// ---- Agentic tutor session (Phase 9) ---------------------------------------
// The canonical agent path (tutor-svc routes/agentSession.ts), reached
// through the BFF proxy exactly like every other tutor-svc call. The
// `sessionRoute` argument is ALWAYS the server-advertised value from
// `PrepareLessonResponse.agentic`, no client hardcodes the path, and an
// absent/unavailable advertisement means none of these are ever called.
// There is no in-process fallback to dual() against: the agent surface
// exists only in tutor-svc, so an unconfigured service is an honest error
// the caller treats as "agent unavailable", never a fabricated session.

/** Guard: only a server-advertised same-origin route shape is callable. */
function agentPath(sessionRoute: string, suffix: string): string | null {
  if (!/^\/[A-Za-z0-9/_-]+$/.test(sessionRoute)) return null;
  return `/api/bff/tutor${sessionRoute}${suffix}`;
}

const badRoute = <T>() =>
  err<T>("AGENT_ROUTE_INVALID", "Agent session route from the server was not usable");

export interface AgentOpenResult {
  sessionId: string;
  tutorKey: string;
  tutorName?: string;
  negotiatedLevel?: string;
  rung?: string;
  profileVersion?: string | null;
  /**
   * F06a: the server's typed brain-profile fetch state. Optional because
   * older tutor-svc builds omit it; absent means UNKNOWN, never "usable".
   */
  profileState?: AgentProfileState;
  /**
   * The learner's approved brain-profile revision, present only when
   * profileState is "usable" — the ONLY basis for a "Personalized ·
   * profile vN" claim. Null/absent renders no version chip.
   */
  profileRevision?: number | null;
  /** Delivery level the server chose for this session. */
  deliveryLevel?: string;
  /**
   * Provenance of that choice (body | brain_flp | brain_alignment |
   * grade_band | default) — "default" means the last-resort "3", now
   * diagnosable on the wire, not only in the audit row.
   */
  deliveryLevelSource?: string;
}

/**
 * F06c item 1 — the widened open body. The web lesson shell itself passes
 * only what it genuinely knows (learnerId, tutorKey, lessonRunId); the
 * optional fields exist so a caller that actually HOLDS these facts (a BFF
 * or native session layer that has verified family consent, a trusted
 * server-side caller that knows the delivery level) can declare them.
 *
 * consents.aiPersonalization is an adult-asserted fact. It is NEVER
 * fabricated client-side: the server treats an absent value as fail-closed
 * (no tutor memory), and that absence is the honest default here.
 */
export interface AgentOpenInput {
  learnerId: string;
  tutorKey: string;
  lessonRunId?: string;
  deliveryLevel?: string;
  gradeBand?: string;
  iepGoalId?: string;
  consents?: { aiPersonalization?: boolean };
}

/**
 * The durable-verdict receipt an observation carries instead of a verdict
 * (A06 / C04). The server resolves it to the lesson_shell_events row the
 * answer route wrote for this step (`<answer clientEventId>:verdict`) and
 * derives correctness, attempts, hints and the miss streak from there; a
 * client-asserted isCorrect / hintsUsed / attemptsOnBeat / recentMissStreak
 * is rejected outright (400 client_scored_observation_rejected).
 */
export interface AgentObservationReceipt {
  kind: "lesson_shell_step";
  /** The lesson-shell session id, equal to the agent session's lessonRunId. */
  lessonSessionId: string;
  stepId: string;
  /** The answer request's clientEventId with the `:verdict` suffix. */
  clientEventId: string;
  /**
   * C04: the canonical receipt id the answer response carried
   * (`AnswerReceipt.receiptId`, the verdict event row's id). Absent when the
   * verdict came from a runtime that predates durable receipts.
   */
  receiptId?: string;
}

/** One lesson-beat observation for the agent (tutor-svc parseObservation). */
export interface AgentObservationInput {
  beatIndex: number;
  totalBeats: number;
  beatKind: "guided" | "check";
  prompt: string;
  learnerResponse: string;
  secondsOnBeat?: number;
  receipt: AgentObservationReceipt;
}

/** tutor-svc TurnDecision, the wire result of one observation. */
export interface AgentTurnDecision {
  /** C05: `in_progress` (HTTP 202) = another delivery of the same receipt
   *  holds the decision claim; nothing to apply, retry after retryAfterMs. */
  kind: "action" | "deterministic" | "in_progress";
  action: ({ kind: string } & Record<string, unknown>) | null;
  effect: "advance" | "insert_beat" | "non_structural" | "end" | null;
  reason: string | null;
  rung: string;
  seq: number;
  latencyMs: number;
  /**
   * C05: the STABLE id of the durable decision record for this receipt. A
   * lost-response retry or duplicate delivery returns the same id with the
   * same decision; the shell applies a decision at most once per id
   * (lib/lesson-shell/agentDecisionIdempotency). Absent on older servers.
   */
  decisionId?: string;
  /** C05: true when the server replayed a decision made earlier. */
  replayed?: boolean;
  /** C05: present on the `in_progress` state only. */
  retryAfterMs?: number;
}

export function openAgentSession(
  sessionRoute: string,
  input: AgentOpenInput,
): Promise<Result<AgentOpenResult>> {
  const path = agentPath(sessionRoute, "/open");
  if (!path) return Promise.resolve(badRoute<AgentOpenResult>());
  return jsonCall<AgentOpenResult>(path, input);
}

export function sendAgentObservation(
  sessionRoute: string,
  agentSessionId: string,
  input: { learnerId: string; observation: AgentObservationInput },
): Promise<Result<AgentTurnDecision>> {
  const path = agentPath(sessionRoute, `/${encodeURIComponent(agentSessionId)}/turn`);
  if (!path) return Promise.resolve(badRoute<AgentTurnDecision>());
  return jsonCall<AgentTurnDecision>(path, input);
}

export function closeAgentSession(
  sessionRoute: string,
  agentSessionId: string,
  input: {
    reason?: string;
    beatsCompleted?: number;
    checksCorrect?: number;
    checksTotal?: number;
    learnerFirstName?: string;
    locale?: string;
  } = {},
): Promise<Result<{ status: string; sessionId: string; parentNote?: string | null }>> {
  const path = agentPath(sessionRoute, `/${encodeURIComponent(agentSessionId)}/close`);
  if (!path) return Promise.resolve(badRoute<{ status: string; sessionId: string; parentNote?: string | null }>());
  return jsonCall(path, input);
}

// ---- Offline shell-event outbox (design handoff README §3) -----------------
// "offline is NOT a gate": the saved lesson keeps playing, and fire-and-forget
// telemetry (shell events + explainer engagement) queues durably in
// localStorage when the device is offline or the POST dies on the network,
// then flushes on reconnect. Entries are keyed sessionId+clientEventId, the
// same key the server dedupes on, so a flush racing a live retry stores
// exactly one row. Interactive calls whose RESPONSE drives the UI (prepare,
// answer, the hint ladder, complete) are never queued here; they keep their
// honest error/retry paths in useLessonSession.

type QueuedShellOp =
  | { id: string; kind: "event"; sessionId: string; body: ShellEventInput; queuedAt: number; attempts: number }
  | { id: string; kind: "explainer"; sessionId: string; body: ExplainerEventBody; queuedAt: number; attempts: number };

export const SHELL_OUTBOX_KEY = "aivo.lesson-shell.event-outbox.v1";
export function lessonShellOutboxStorageKey(accountId?: string): string {
  return accountId ? `${SHELL_OUTBOX_KEY}.${encodeURIComponent(accountId)}` : SHELL_OUTBOX_KEY;
}
/** Telemetry cap, beyond it the OLDEST events drop (never the lesson). */
const SHELL_OUTBOX_MAX = 200;
/** Non-network rejections retry this many flushes, then drop (poison guard). */
const SHELL_OUTBOX_MAX_ATTEMPTS = 5;

function readShellOutbox(accountId?: string): QueuedShellOp[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(lessonShellOutboxStorageKey(accountId)) ?? "[]");
    return Array.isArray(parsed) ? (parsed as QueuedShellOp[]) : [];
  } catch {
    return []; // corrupt/blocked storage degrades to best-effort, never throws
  }
}

/**
 * Outbox-change listeners (design RT D1 §2/§3 sync chip): the shell renders
 * the HONEST pending state — "syncing" while queued work exists, "synced"
 * only when the queue is genuinely empty — so it must hear about every
 * enqueue, flush and drop. Listeners are notified after each queue write;
 * a listener failure never breaks the outbox.
 */
const shellOutboxListeners = new Set<() => void>();

/** Subscribe to outbox size changes; returns the unsubscribe. */
export function subscribeLessonShellOutbox(listener: () => void): () => void {
  shellOutboxListeners.add(listener);
  return () => {
    shellOutboxListeners.delete(listener);
  };
}

function notifyShellOutboxChanged(): void {
  for (const listener of [...shellOutboxListeners]) {
    try {
      listener();
    } catch {
      // A broken listener never wedges telemetry or other listeners.
    }
  }
}

function writeShellOutbox(queue: QueuedShellOp[], accountId?: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(lessonShellOutboxStorageKey(accountId), JSON.stringify(queue.slice(-SHELL_OUTBOX_MAX)));
  } catch {
    // Quota/blocked, the event stays best-effort; a lesson never crashes on telemetry.
  }
  notifyShellOutboxChanged();
}

function enqueueShellOp(op: Omit<QueuedShellOp, "queuedAt" | "attempts">, accountId?: string): void {
  const queue = readShellOutbox(accountId);
  if (queue.some((existing) => existing.id === op.id)) return; // idempotent enqueue
  writeShellOutbox([...queue, { ...op, queuedAt: Date.now(), attempts: 0 } as QueuedShellOp], accountId);
}

/** Queue one shell event for the next flush (keyed sessionId+clientEventId). */
export function queueLessonShellEvent(sessionId: string, body: ShellEventInput, accountId?: string): void {
  enqueueShellOp({ id: `event:${sessionId}:${body.clientEventId}`, kind: "event", sessionId, body }, accountId);
}

/** Queue one explainer engagement event (ADR 0017) for the next flush. */
export function queueLessonShellExplainerEvent(sessionId: string, body: ExplainerEventBody, accountId?: string): void {
  enqueueShellOp({ id: `explainer:${sessionId}:${body.clientEventId}`, kind: "explainer", sessionId, body }, accountId);
}

/** Pending queued shell/explainer events (all sessions). */
export function pendingLessonShellEventCount(accountId?: string): number {
  return readShellOutbox(accountId).length;
}

const shellOutboxFlushInFlight = new Set<string>();

/**
 * Replay queued events in FIFO order through the normal dual transport. A
 * network failure stops the drain (still offline, order preserved, retried
 * next flush); any other rejection counts an attempt and the op drops after
 * SHELL_OUTBOX_MAX_ATTEMPTS so one poison event can never wedge the queue.
 */
export async function flushLessonShellEventOutbox(accountId?: string): Promise<{ sent: number; kept: number }> {
  const storageKey = lessonShellOutboxStorageKey(accountId);
  if (shellOutboxFlushInFlight.has(storageKey)) return { sent: 0, kept: pendingLessonShellEventCount(accountId) };
  const queue = readShellOutbox(accountId);
  if (queue.length === 0) return { sent: 0, kept: 0 };
  shellOutboxFlushInFlight.add(storageKey);
  try {
    const remaining: QueuedShellOp[] = [];
    let sent = 0;
    let stopped = false;
    for (const op of queue) {
      if (stopped) {
        remaining.push(op);
        continue;
      }
      const result =
        op.kind === "explainer"
          ? await sendLessonShellExplainerEvent(op.sessionId, op.body)
          : await sendLessonShellEvent(op.sessionId, op.body);
      if (result.status === "success") {
        sent += 1;
        continue;
      }
      if (result.error?.code === "NETWORK") {
        remaining.push(op);
        stopped = true;
        continue;
      }
      const attempted = { ...op, attempts: op.attempts + 1 };
      if (attempted.attempts < SHELL_OUTBOX_MAX_ATTEMPTS) remaining.push(attempted);
    }
    // Merge back anything enqueued while the flush was awaiting.
    const flushedIds = new Set(queue.map((op) => op.id));
    const appended = readShellOutbox(accountId).filter((op) => !flushedIds.has(op.id));
    writeShellOutbox([...remaining, ...appended], accountId);
    return { sent, kept: remaining.length + appended.length };
  } finally {
    shellOutboxFlushInFlight.delete(storageKey);
  }
}

/**
 * Fire-and-forget shell telemetry that survives being offline: try the live
 * POST, and hand a network casualty to the durable outbox instead of losing
 * it. The queued result is explicit (`accepted: false, queued: true`), never
 * a fabricated server confirmation. Not for calls whose response drives UI.
 */
export async function sendLessonShellEventDurable(
  sessionId: string,
  input: ShellEventInput,
  accountId?: string,
): Promise<Result<ShellEventResult>> {
  const queued: Result<ShellEventResult> = {
    status: "success",
    data: { accepted: false, support: null, queued: true },
  };
  if (typeof navigator !== "undefined" && navigator.onLine === false) {
    queueLessonShellEvent(sessionId, input, accountId);
    return queued;
  }
  const result = await sendLessonShellEvent(sessionId, input);
  if (result.status === "error" && result.error?.code === "NETWORK") {
    queueLessonShellEvent(sessionId, input, accountId);
    return queued;
  }
  return result;
}

export function pauseLessonShellSession(sessionId: string): Promise<Result<{ accepted: boolean; resumableUntil?: string }>> {
  const id = encodeURIComponent(sessionId);
  return dual(`/api/learning/lesson-shell/${id}/pause`, `/api/lesson-shell/${id}/pause`, {});
}

/** BX04: the server-authoritative award echoed by the complete response. */
export interface LessonRewards {
  xpAwarded: number;
  totalXp?: number;
  level: number;
  xpForNext?: number;
  levelUp: { from: number; to: number } | null;
  newBadges: string[];
  streak?: { current: number; tier: string };
}

export interface CompleteLessonShellResult {
  sessionId: string; status: string; summary: SessionSummary; rewards?: LessonRewards;
  learnerRecognition?: LearnerRecognitionProjection;
  settlement?: "settlement-pending";
}

export async function completeLessonShellSession(
  sessionId: string,
): Promise<Result<CompleteLessonShellResult>> {
  const id = encodeURIComponent(sessionId);
  const result = await dual<CompleteLessonShellResult>(`/api/learning/lesson-shell/${id}/complete`, `/api/lesson-shell/${id}/complete`, {});
  if (result.status !== "success" || !result.data) return result;
  const { learnerRecognition: raw, settlement, ...data } = result.data;
  const parsed = LearnerRecognitionProjectionSchema.safeParse(raw);
  return { ...result, data: { ...data,
    ...(settlement === "settlement-pending" ? { settlement } : {}),
    ...(settlement !== "settlement-pending" && parsed.success && parsed.data.receipt.sessionId === sessionId ? { learnerRecognition: parsed.data } : {}),
  } };
}

export function lessonShellHomeworkIntake(input: {
  learnerId: string;
  subject?: string;
  text?: string;
}): Promise<Result<HomeworkIntakeResult>> {
  return dual<HomeworkIntakeResult>(
    "/api/learning/lesson-shell/homework/intake",
    "/api/lesson-shell/homework/intake",
    input,
  );
}

export function listLessonShellSummaries(
  learnerId: string,
): Promise<Result<Array<{ sessionId: string; tutorSlug: string; subject: string; summary: SessionSummary; createdAt: string }>>> {
  const id = encodeURIComponent(learnerId);
  return dual(`/api/learning/lesson-shell/summaries/${id}`, `/api/lesson-shell/summaries/${id}`);
}

/**
 * One session's summary payload for the per-session review page
 * (Design: AIVO Parent Educator Review spec §1). Same dual transport as the
 * list: GET /api/learning/lesson-shell/:sessionId/summary via the BFF, the
 * in-process mirror /api/lesson-shell/:sessionId/summary on setup-degrade.
 * Both routes return { sessionId, summary, createdAt } and 404 when no
 * summary exists, the caller renders an honest not-found, never a stand-in.
 */
export interface LessonShellSummaryRow {
  sessionId: string;
  summary: SessionSummary;
  createdAt: string;
  skillProgress?: LearnerSkillProgress[];
}

export function getLessonShellSummary(sessionId: string): Promise<Result<LessonShellSummaryRow>> {
  const id = encodeURIComponent(sessionId);
  return dual(`/api/learning/lesson-shell/${id}/summary`, `/api/lesson-shell/${id}/summary`);
}

// ---- Adult-console session ledger (design handoff §7) ----------------------
// The SessionSummary payload flattens the ADAPT/RETEACH branch into a story
// chip and carries no gentle-scoring counts at all. The teacher re-teach
// drill-in and the therapist gentle roll-up need the underlying ledger, so
// they read this projection over the SAME stored sessions + event log
// (server/services/lesson-shell/adultLedger.ts).
//
// First-party route only, there is no learning-svc endpoint to dual against,
// so nothing is attempted through the BFF. In a learning-svc topology the
// web-local session table is empty and this returns no rows; the surfaces
// that consume it then render nothing rather than inventing evidence.

export interface ShellLedgerReteachEntry {
  skillCode: string;
  diagnosis: "hint_dependent" | "concept_gap" | "modality_mismatch" | "misconception";
  at: string;
  /** null = the inserted re-check has not been answered yet. */
  passed: boolean | null;
  /** C03: the re-check's pass was guided practice (the narrated item), never an independent pass. */
  practice?: "guided";
}

export interface ShellLedgerSession {
  sessionId: string;
  tutorSlug: string;
  tutorName: string;
  subject: string;
  mode: string;
  status: string;
  scoringMode: "graded" | "gentle" | "unscored_reflective" | null;
  lessonTitle: string;
  skillCode: string;
  startedAt: string | null;
  completedAt: string | null;
  reteach: ShellLedgerReteachEntry[];
  acceptedAttempts: number;
  voiceFallbacks: number;
  checkins: string[];
  confidence: { start: string | null; end: string | null };
}

export function listLessonShellLedger(
  learnerId: string,
): Promise<Result<{ sessions: ShellLedgerSession[] }>> {
  return jsonCall<{ sessions: ShellLedgerSession[] }>(
    `/api/lesson-shell/ledger/${encodeURIComponent(learnerId)}`,
  );
}
