/**
 * IX04 — the LMS activity event (contract §D), tutor-svc producer side.
 *
 * The web app's homework helper completes sessions through tutor-svc
 * (POST /api/tutors/homework/session/:sessionId/complete). Each completion
 * enqueues ONE `aivo.lms-activity-event/1` row (eventType
 * `homework.session.completed`) into the transactional outbox IN THE SAME
 * TRANSACTION as the session's completion write — audience
 * `integration-svc`, target `/internal/lms/events`, idempotency key
 * `lms:homework.session.completed:<sessionId>` (a replayed completion adds
 * nothing). The tutor-svc outbox drain (src/lib/outbox-drain.ts) delivers
 * it. tutor-svc only EMITS: integration-svc matches the event to a teacher's
 * LMS homework assignment (`homeworkAssignmentId` or `tutor:<tutorSlug>`),
 * and a session done outside an assignment matches nothing and posts
 * nothing.
 *
 * COMPLETION ONLY: homework help never posts a correctness score. This
 * builder has no mastery input at all, so masteryScore / skillMastery /
 * masteryBasis cannot appear; neither can the session's self-reported
 * counts, completion quality, transcript, problem text, subject, or any
 * profile / accommodation / IEP data.
 *
 * Built from an EXPLICIT ALLOWLIST of ids (same contract as homework-svc's
 * src/lib/lms-activity-event.ts and the intake's integration-svc
 * src/passback/event.ts). The forbidden-field scan below uses the intake's
 * normalised matching, so a failure here predicts the intake's 422.
 *
 * No model calls, no network I/O.
 */
import { enqueueAdaptiveEvent } from "@aivo/db";
import { getTutorKeyForTutorSku, isTutorSku } from "@aivo/billing-entitlements";

export const LMS_ACTIVITY_EVENT_SCHEMA = "aivo.lms-activity-event/1" as const;
export const LMS_EVENTS_AUDIENCE = "integration-svc" as const;
export const LMS_EVENTS_TARGET_PATH = "/internal/lms/events" as const;
export const HOMEWORK_COMPLETED_EVENT_TYPE = "homework.session.completed" as const;
export const HOMEWORK_SESSION_AGGREGATE = "homework_session" as const;
/** adaptive_event_outbox.source_service for every row tutor-svc enqueues. */
export const TUTOR_OUTBOX_SOURCE = "tutor-svc" as const;

/** The ONLY top-level keys a homework completion payload carries. */
export const HOMEWORK_LMS_PAYLOAD_KEYS = [
  "schema",
  "eventType",
  "sourceEventId",
  "tenantId",
  "learnerId",
  "occurredAt",
  "activity",
  "completion",
] as const;
/** The ONLY `activity` keys tutor-svc can name for a homework session. */
export const HOMEWORK_LMS_ACTIVITY_KEYS = ["homeworkAssignmentId", "tutorSlug"] as const;

export interface HomeworkLmsActivity {
  /** homework_assignments.id of the completed session. */
  homeworkAssignmentId?: string;
  /** Canonical tutor key (`nova`, `sage`, …) — the `tutor:<slug>` match. */
  tutorSlug?: string;
}

export interface HomeworkCompletedLmsPayload {
  schema: typeof LMS_ACTIVITY_EVENT_SCHEMA;
  eventType: typeof HOMEWORK_COMPLETED_EVENT_TYPE;
  sourceEventId: string;
  tenantId: string;
  learnerId: string;
  occurredAt: string;
  activity: HomeworkLmsActivity;
  completion: "completed";
}

export interface CompletedHomeworkFacts {
  /** homework_sessions.id — the event's sourceEventId. */
  sessionId: string;
  /** learners.tenant_id of the session's learner (never a body field). */
  tenantId: string | null | undefined;
  /** homework_sessions.learner_id (never a body field). */
  learnerId: string;
  homeworkAssignmentId?: string | null;
  tutorSlug?: string | null;
  /** The completion time written to homework_sessions.ended_at. */
  occurredAt: Date;
}

// ---------------------------------------------------------------------------
// Forbidden fields (contract §D) — identical normalised matching to the
// intake (integration-svc src/passback/event.ts).
// ---------------------------------------------------------------------------

function normaliseKey(key: string): string {
  return key.toLowerCase().replace(/[^a-z0-9]/g, "");
}

const FORBIDDEN_EXACT = new Set(
  [
    "accommodations",
    "accommodation",
    "functioningLevel",
    "section504",
    "plan504",
    "disability",
    "disabilities",
    "diagnoses",
    "diagnosis",
    "deliveryBand",
    "deliveryLevel",
    "gradeBand",
    "enrolledGrade",
    "gradeLevel",
    "name",
    "firstName",
    "lastName",
    "displayName",
    "fullName",
    "email",
    "notes",
    "comment",
    "reason",
    "prompt",
    "answer",
    "transcript",
    "independentCorrect",
    "supportedSteps",
    "problemsCorrect",
    "stars",
    "xpEarned",
  ].map(normaliseKey),
);
const FORBIDDEN_PREFIXES = ["iep", "sensory", "accommodation", "disabilit", "section504", "plan504"];

export function isForbiddenLmsKey(key: string): boolean {
  const k = normaliseKey(key);
  return FORBIDDEN_EXACT.has(k) || FORBIDDEN_PREFIXES.some((p) => k.startsWith(p));
}

/** First forbidden field anywhere in `value` (dotted path), or null. */
export function findForbiddenLmsField(value: unknown, path = "", depth = 0): string | null {
  if (depth > 8 || value === null || typeof value !== "object") return null;
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      const hit = findForbiddenLmsField(value[i], `${path}[${i}]`, depth + 1);
      if (hit) return hit;
    }
    return null;
  }
  for (const [key, child] of Object.entries(value as Record<string, unknown>)) {
    const childPath = path ? `${path}.${key}` : key;
    if (isForbiddenLmsKey(key)) return childPath;
    const hit = findForbiddenLmsField(child, childPath, depth + 1);
    if (hit) return hit;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Allowlisted builder
// ---------------------------------------------------------------------------

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** Tutor keys are short lower-case slugs (see @aivo/billing-entitlements). */
const TUTOR_SLUG_RE = /^[a-z0-9-]{1,64}$/;

function uuidOrUndefined(value: unknown): string | undefined {
  return typeof value === "string" && UUID_RE.test(value) ? value : undefined;
}

/**
 * The tutor slug a homework session names: its stored tutor SKU mapped to the
 * canonical tutor key (ADDON_TUTOR_MATH → nova). Null when the session has no
 * subject tutor (R08: unresolvable subjects run without one).
 */
export function tutorSlugForTutorSku(tutorSku: unknown): string | null {
  if (typeof tutorSku !== "string" || !isTutorSku(tutorSku)) return null;
  return getTutorKeyForTutorSku(tutorSku);
}

/**
 * Build the LMS-bound payload from explicit id fields only. Returns null when
 * the identity fields are not well-formed (the caller then skips the enqueue
 * and the completion still commits — an unattributable event is not worth
 * blocking a learner's completion for).
 */
export function buildHomeworkCompletedLmsPayload(
  facts: CompletedHomeworkFacts,
): HomeworkCompletedLmsPayload | null {
  const sourceEventId = uuidOrUndefined(facts.sessionId);
  const tenantId = uuidOrUndefined(facts.tenantId);
  const learnerId = uuidOrUndefined(facts.learnerId);
  if (!sourceEventId || !tenantId || !learnerId) return null;
  if (!(facts.occurredAt instanceof Date) || Number.isNaN(facts.occurredAt.getTime())) return null;

  const activity: HomeworkLmsActivity = {};
  const homeworkAssignmentId = uuidOrUndefined(facts.homeworkAssignmentId);
  if (homeworkAssignmentId) activity.homeworkAssignmentId = homeworkAssignmentId;
  if (typeof facts.tutorSlug === "string" && TUTOR_SLUG_RE.test(facts.tutorSlug)) {
    activity.tutorSlug = facts.tutorSlug;
  }

  return {
    schema: LMS_ACTIVITY_EVENT_SCHEMA,
    eventType: HOMEWORK_COMPLETED_EVENT_TYPE,
    sourceEventId,
    tenantId,
    learnerId,
    occurredAt: facts.occurredAt.toISOString(),
    activity,
    completion: "completed",
  };
}

/** Deterministic outbox key: one LMS event per homework session, ever. */
export function homeworkLmsIdempotencyKey(sessionId: string): string {
  return `lms:${HOMEWORK_COMPLETED_EVENT_TYPE}:${sessionId}`;
}

/** Structural slice of the Drizzle handle (a transaction in practice). */
export interface LmsOutboxDbLike {
  insert: (...args: never[]) => unknown;
  select: (...args: never[]) => unknown;
  update: (...args: never[]) => unknown;
}

/**
 * Enqueue `homework.session.completed` on `tx` (the completion's
 * transaction). `{ enqueued:false, payload:null }` = nothing written (facts
 * not attributable); `{ enqueued:false, payload }` = an earlier completion of
 * the same session already enqueued it (onConflictDoNothing on the key).
 * An insert failure throws, so the caller's transaction rolls back.
 */
export async function emitHomeworkCompletedLmsEvent(
  tx: LmsOutboxDbLike,
  facts: CompletedHomeworkFacts,
  options: { correlationId?: string } = {},
): Promise<{ enqueued: boolean; id?: string; payload: HomeworkCompletedLmsPayload | null }> {
  const payload = buildHomeworkCompletedLmsPayload(facts);
  if (!payload) return { enqueued: false, payload: null };
  const forbidden = findForbiddenLmsField(payload);
  if (forbidden) {
    // Unreachable by construction; refuse rather than ship it.
    throw new Error(`lms_activity_event_forbidden_field:${forbidden}`);
  }
  const result = await enqueueAdaptiveEvent(tx as never, {
    tenantId: payload.tenantId,
    learnerId: payload.learnerId,
    eventType: payload.eventType,
    aggregateType: HOMEWORK_SESSION_AGGREGATE,
    aggregateId: payload.sourceEventId,
    payload: payload as unknown as Record<string, unknown>,
    sourceService: TUTOR_OUTBOX_SOURCE,
    audience: LMS_EVENTS_AUDIENCE,
    targetPath: LMS_EVENTS_TARGET_PATH,
    correlationId: options.correlationId,
    idempotencyKey: homeworkLmsIdempotencyKey(payload.sourceEventId),
  });
  return { ...result, payload };
}
